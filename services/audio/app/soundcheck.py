"""Sound Check (12 Dec 2026): a technical audit of one master, and of the whole catalogue.

The master is only ever READ (soundfile, librosa, ffmpeg for the two pictures); nothing writes into it.
Every number says what it is:
  facts      measured from the file (loudness to ITU-R BS.1770-4 / EBU R128, true peak, LRA, spectrum, stereo, edges)
  estimates  computed guesses (BPM, key, how the song ends)
  hints      provisional "possible AI artefact" flags, each with where to listen; only a listen confirms them
  score      Claude's share of the 100 points (technical mastering /10, AI artefacts /5), from the facts, by the
             formula written next to each point (SCORING below).

  python -m app.soundcheck one <file.wav> --out <dir>                  facts.json + waveform.png + spectrogram.png
  python -m app.soundcheck catalog --root D:\\LifeLyrics\\Master --out <dir> [--only "Wedding Day"] [--jobs 8]
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import subprocess
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf
from scipy import signal

VERSION = 1
WOBBLE = 0.28  # spread of the per-second L/R correlation above which the image "swirls" (set on the catalogue)
SILENCE_DB = -60.0  # below this (sample peak in 10 ms) counts as silence at the edges

# ---- loudness (ITU-R BS.1770-4, EBU R128 / Tech 3342) --------------------------------------------------


def _k_weighting(fs: int) -> list[tuple[np.ndarray, np.ndarray]]:
    """The two K-weighting stages (high shelf, then high pass) for any sample rate. These analog-prototype formulas
    give exactly the BS.1770 coefficients at 48 kHz (b = 1.5351, -2.6917, 1.1984; a = 1, -1.6907, 0.7325)."""
    # Stage 1: the head's high shelf (+4 dB above ~1.7 kHz).
    f0, g, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    k = math.tan(math.pi * f0 / fs)
    vh = 10 ** (g / 20)
    vb = vh**0.4996667741545416
    a0 = 1 + k / q + k * k
    b1 = np.array([(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0])
    a1 = np.array([1.0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0])
    # Stage 2: the RLB high pass (~38 Hz).
    f0, q = 38.13547087602444, 0.5003270373238773
    k = math.tan(math.pi * f0 / fs)
    a0 = 1 + k / q + k * k
    b2 = np.array([1.0, -2.0, 1.0])
    a2 = np.array([1.0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0])
    return [(b1, a1), (b2, a2)]


def _weighted_power(x: np.ndarray, fs: int) -> np.ndarray:
    """K-weighted signal power per sample, summed over the channels (L and R weigh 1.0)."""
    y = x.astype(np.float64)
    for b, a in _k_weighting(fs):
        y = signal.lfilter(b, a, y, axis=0)
    return np.sum(y * y, axis=1)


def _window_means(power: np.ndarray, fs: int, length_s: float, hop_s: float) -> np.ndarray:
    n = int(round(length_s * fs))
    hop = int(round(hop_s * fs))
    if len(power) < n:
        return np.array([power.mean()]) if len(power) else np.array([])
    cs = np.concatenate([[0.0], np.cumsum(power)])
    starts = np.arange(0, len(power) - n + 1, hop)
    return (cs[starts + n] - cs[starts]) / n


def _lufs(ms: np.ndarray | float) -> np.ndarray | float:
    return -0.691 + 10 * np.log10(np.maximum(ms, 1e-20))


def integrated_loudness(power: np.ndarray, fs: int) -> float:
    """Gated integrated loudness in LUFS (400 ms blocks, 75 % overlap, -70 LUFS and -10 LU gates)."""
    blocks = _window_means(power, fs, 0.4, 0.1)
    if not len(blocks):
        return float("-inf")
    loud = _lufs(blocks)
    kept = blocks[loud > -70]
    if not len(kept):
        return float("-inf")
    rel = _lufs(kept.mean()) - 10
    kept = blocks[(loud > -70) & (loud > rel)]
    return float(_lufs(kept.mean())) if len(kept) else float("-inf")


def loudness_range(power: np.ndarray, fs: int) -> tuple[float, np.ndarray]:
    """EBU Tech 3342 loudness range (LU) and the short-term loudness (3 s windows every 0.1 s)."""
    st = _window_means(power, fs, 3.0, 0.1)
    st_lufs = _lufs(st)
    kept = st[st_lufs > -70]
    if len(kept) < 2:
        return 0.0, st_lufs
    rel = _lufs(kept.mean()) - 20
    vals = st_lufs[(st_lufs > -70) & (st_lufs > rel)]
    if len(vals) < 2:
        return 0.0, st_lufs
    lo, hi = np.percentile(vals, [10, 95])
    return float(hi - lo), st_lufs


def true_peak_db(x: np.ndarray, fs: int) -> float:
    """dBTP: the highest peak after 4x oversampling (192 kHz for a 48 kHz file, as BS.1770-4 asks)."""
    factor = 4 if fs < 96000 else 2
    top = 0.0
    chunk, pad = 1 << 18, 64
    for ch in range(x.shape[1]):
        col = x[:, ch].astype(np.float64)
        for start in range(0, len(col), chunk):
            seg = col[max(0, start - pad) : start + chunk + pad]
            up = signal.resample_poly(seg, factor, 1)
            top = max(top, float(np.max(np.abs(up))) if len(up) else 0.0)
    return 20 * math.log10(top) if top > 0 else float("-inf")


# ---- the other facts ---------------------------------------------------------------------------------


def _db(v: float) -> float:
    return 20 * math.log10(v) if v > 0 else float("-inf")


def clipping_events(x: np.ndarray, level: float = 0.999, run: int = 3) -> tuple[int, list[float]]:
    """Runs of at least `run` samples in a row at full scale (a flat top = the waveform was cut off)."""
    hot = np.any(np.abs(x) >= level, axis=1).astype(np.int8)
    if not hot.any():
        return 0, []
    edges = np.diff(np.concatenate([[0], hot, [0]]))
    starts = np.flatnonzero(edges == 1)
    ends = np.flatnonzero(edges == -1)
    long = starts[(ends - starts) >= run]
    return int(len(long)), [float(s) for s in long]


def edge_silence(x: np.ndarray, fs: int) -> tuple[float, float]:
    """Seconds of silence (below -60 dBFS) at the start and at the end."""
    hop = max(1, fs // 100)
    n = len(x) // hop
    if n == 0:
        return 0.0, 0.0
    peaks = np.abs(x[: n * hop]).max(axis=1).reshape(n, hop).max(axis=1)
    loud = np.flatnonzero(peaks > 10 ** (SILENCE_DB / 20))
    if not len(loud):
        return len(x) / fs, 0.0
    return float(loud[0] * hop / fs), float((n - 1 - loud[-1]) * hop / fs + (len(x) - n * hop) / fs)


BANDS = [("sub", 20, 60), ("bass", 60, 250), ("lowMid", 250, 500), ("mid", 500, 2000), ("highMid", 2000, 6000), ("presence", 6000, 12000), ("air", 12000, 20000)]


def spectrum(mono: np.ndarray, fs: int) -> dict[str, Any]:
    """Long-term spectrum: share of energy per band (dB vs the whole), tilt (dB/octave), centroid, top end."""
    f, p = signal.welch(mono, fs=fs, nperseg=8192, noverlap=4096, scaling="spectrum")
    total = p[(f >= 20) & (f <= 20000)].sum() + 1e-30
    bands = {name: round(10 * math.log10(p[(f >= lo) & (f < hi)].sum() / total + 1e-30), 2) for name, lo, hi in BANDS}
    # Tilt: dB per octave of the power per 1/3 octave from 100 Hz to 10 kHz (pink noise is flat = 0).
    centres = 100 * 2 ** (np.arange(0, 20) / 3)
    centres = centres[centres <= 10000]
    lev = []
    for c in centres:
        m = (f >= c / 2 ** (1 / 6)) & (f < c * 2 ** (1 / 6))
        lev.append(10 * math.log10(p[m].sum() + 1e-30))
    tilt = float(np.polyfit(np.log2(centres), lev, 1)[0])
    centroid = float((f * p).sum() / (p.sum() + 1e-30))
    # Top end: where the spectrum falls off a cliff. Reference = the 2-6 kHz level per bin.
    pdb = 10 * np.log10(p + 1e-30)
    smooth = np.convolve(pdb, np.ones(9) / 9, mode="same")
    ref = float(np.median(smooth[(f >= 2000) & (f <= 6000)]))
    above = np.flatnonzero((smooth > ref - 50) & (f <= fs / 2 - 200))
    top = float(f[above[-1]]) if len(above) else 0.0
    # A brick wall: within 1 kHz above the top end, the level drops by more than 30 dB.
    i = int(np.searchsorted(f, top))
    j = int(np.searchsorted(f, min(top + 1000, fs / 2 - 1)))
    wall = bool(j > i and smooth[i] - smooth[j:].min() > 30 and top < fs / 2 - 1500)
    return {"bandsDb": bands, "tiltDbPerOctave": round(tilt, 2), "centroidHz": round(centroid), "topEndHz": round(top), "brickWall": wall}


def stereo(x: np.ndarray, fs: int, loud: np.ndarray | None = None) -> dict[str, Any]:
    """Stereo facts. `loud`: per second, True where the song is within 20 LU of its loudness (quiet reverb
    tails and fades are left out of the out-of-phase count)."""
    if x.shape[1] < 2:
        return {"channels": 1, "correlation": 1.0, "sideToMidDb": None, "negativeSeconds": 0, "wobble": 0.0, "bassSideToMidDb": None}
    l, r = x[:, 0].astype(np.float64), x[:, 1].astype(np.float64)
    corr = float(np.corrcoef(l, r)[0, 1]) if l.std() > 0 and r.std() > 0 else 1.0
    mid, side = (l + r) / 2, (l - r) / 2
    s2m = 10 * math.log10((side**2).mean() / ((mid**2).mean() + 1e-30) + 1e-30)
    # Per second: correlation (for out-of-phase moments and a wobbling image).
    n = len(l) // fs
    per = []
    for k in range(n):
        a, b = l[k * fs : (k + 1) * fs], r[k * fs : (k + 1) * fs]
        per.append(float(np.corrcoef(a, b)[0, 1]) if a.std() > 1e-4 and b.std() > 1e-4 else 1.0)
    ok = [c for k, c in enumerate(per) if loud is None or (k < len(loud) and loud[k])]
    per_a = np.array(ok) if ok else np.array([1.0])
    neg = [k for k, c in enumerate(per) if c < 0 and (loud is None or (k < len(loud) and loud[k]))]
    # Bass below 120 Hz in the side channel (mixes keep the low end in the middle).
    sos = signal.butter(4, 120, "lowpass", fs=fs, output="sos")
    lm, ls = signal.sosfilt(sos, mid), signal.sosfilt(sos, side)
    bass = 10 * math.log10((ls**2).mean() / ((lm**2).mean() + 1e-30) + 1e-30)
    return {
        "channels": 2,
        "correlation": round(corr, 3),
        "sideToMidDb": round(s2m, 2),
        "negativeSeconds": len(neg),
        "negativeAt": neg[:10],
        "wobble": round(float(per_a.std()), 3),
        "bassSideToMidDb": round(bass, 2),
    }


def dropouts(st_100ms_lufs: np.ndarray, duration: float) -> list[float]:
    """Moments mid-song where the loudness falls by 20 LU or more for under a second and comes back."""
    out = []
    v = st_100ms_lufs
    for i in range(10, len(v) - 10):
        before, after = np.median(v[i - 10 : i - 2]), np.median(v[i + 2 : i + 10])
        if v[i] < min(before, after) - 20 and before > -40 and after > -40 and 5 < i * 0.1 < duration - 5:
            if not out or i * 0.1 - out[-1] > 2:
                out.append(round(i * 0.1, 1))
    return out


# ---- estimates -----------------------------------------------------------------------------------

MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
NOTES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]


def key_from_chroma(chroma: np.ndarray) -> dict[str, Any]:
    """Krumhansl-Schmuckler: the key whose profile best matches the average chroma. Confidence = margin."""
    scores = []
    for i in range(12):
        for mode, prof in (("major", MAJOR), ("minor", MINOR)):
            scores.append((float(np.corrcoef(chroma, np.roll(prof, i))[0, 1]), f"{NOTES[i]} {mode}"))
    scores.sort(reverse=True)
    return {"key": scores[0][1], "confidence": round(scores[0][0] - scores[1][0], 3), "runnerUp": scores[1][1]}


def estimates(path: Path) -> dict[str, Any]:
    import librosa

    from app.analysis import analyze_file

    a = analyze_file(path)
    y, sr = librosa.load(str(path), sr=22050, mono=True)
    chroma = librosa.feature.chroma_cqt(y=y, sr=sr, hop_length=4096).mean(axis=1)
    return {"bpm": a["bpm"], "bpmAlternatives": a["bpm_alternatives"], **key_from_chroma(chroma)}


# ---- hints (possible AI artefacts, provisional) and Claude's score ----------------------------------------


def _mmss(t: float) -> str:
    return f"{int(t // 60)}:{int(t % 60):02d}"


def hints(f: dict[str, Any]) -> list[dict[str, Any]]:
    """Possible AI artefacts in plain words, each with its number and where to listen. Provisional."""
    out: list[dict[str, Any]] = []
    sp, st = f["spectrum"], f["stereo"]
    if sp["topEndHz"] < 16500:  # a wall at ~20 kHz is the normal anti-alias filter, not an artefact
        out.append({"id": "top-end-cut", "weight": 1.5 if sp["topEndHz"] < 15000 else 1.0, "value": sp["topEndHz"],
                    "says": f"The highs stop abruptly at about {sp['topEndHz'] / 1000:.1f} kHz. Typical of a generated or MP3-sourced file; can sound dull or 'boxed in'.",
                    "listen": "cymbals and the 's' sounds, anywhere"})
    if st["channels"] == 2 and st["wobble"] > WOBBLE:
        out.append({"id": "stereo-wobble", "weight": 1.0, "value": st["wobble"],
                    "says": "The stereo image moves around more than a mix usually does (a known trait of AI renders: 'swirling' or phasey sound).",
                    "listen": "on headphones, the whole song"})
    # Calibrated on the catalogue (12 Dec 2026, 321 masters): half have 1 such second, a quarter 5 or more.
    if st["channels"] == 2 and st["negativeSeconds"] >= 6:
        out.append({"id": "out-of-phase", "weight": 1.0 if st["negativeSeconds"] >= 15 else 0.5, "value": st["negativeSeconds"],
                    "says": f"{st['negativeSeconds']} second(s) where left and right work against each other; on a phone speaker (mono) these parts get thinner.",
                    "listen": ", ".join(_mmss(t) for t in st["negativeAt"])})
    if st["channels"] == 2 and st["bassSideToMidDb"] is not None and st["bassSideToMidDb"] > -12:
        out.append({"id": "wide-bass", "weight": 0.5, "value": st["bassSideToMidDb"],
                    "says": "Some bass sits at the sides instead of the middle; it can disappear on mono speakers and blur the low end.",
                    "listen": "the bass line, switching to mono"})
    if f["dropouts"]:
        out.append({"id": "dropout", "weight": 0.5, "value": len(f["dropouts"]),
                    "says": "A sudden short gap in the sound mid-song: an intended stop, or a glitch. Only a listen tells.",
                    "listen": ", ".join(_mmss(t) for t in f["dropouts"][:8])})
    if f["clipping"]["events"] > 0:
        out.append({"id": "clipping", "weight": 1.0 if f["clipping"]["events"] > 10 else 0.5, "value": f["clipping"]["events"],
                    "says": "The waveform hits full scale and is cut flat (possible crackle or harshness).",
                    "listen": ", ".join(_mmss(t) for t in f["clipping"]["at"][:8])})
    if f["edges"]["endsAbruptly"]:
        out.append({"id": "abrupt-end", "weight": 0.5, "value": f["edges"]["lastSecondLufs"],
                    "says": "The song stops while still loud (no fade or ring-out); generated songs sometimes end cut off.",
                    "listen": "the last 5 seconds"})
    return out


# Claude's points out of 15, from the facts. Each line: points, the rule, in plain words.
SCORING = {
    "loudness": "3 if -16 to -8 LUFS (streaming services turn songs to about -14 anyway); 2 if -18 to -16 or -8 to -6.5; 1 if -20 to -18 or -6.5 to -5.5; else 0",
    "truePeak": "2 if at or below -1 dBTP; 1 if at or below 0 dBTP; else 0 (above 0 it distorts once made MP3/AAC)",
    "dynamics": "2 if peak-to-loudness ratio >= 8 dB and loudness range >= 4 LU; 1 if PLR >= 6 dB; else 0 (squashed)",
    "clipping": "1 if no flat-topped peaks; 0.5 if 1-10; else 0",
    "balance": "1 if the spectral tilt is between -5.5 and -1.5 dB/octave (neither dull nor harsh); 0.5 within 1.5 more; else 0",
    "edges": "1 if a lossless file (WAV, not MP3), under 1 s of silence at the start, under 3 s at the end, no DC offset and correlation above 0.2; 0.5 if one of these is off; else 0",
    "aiArtefacts": "5 minus the weights of the possible-artefact hints (provisional until a listen confirms)",
}


def score(f: dict[str, Any], hs: list[dict[str, Any]]) -> dict[str, Any]:
    i, tp, lra, plr = f["loudness"]["integratedLufs"], f["peaks"]["truePeakDbtp"], f["loudness"]["rangeLu"], f["peaks"]["plrDb"]
    pts: dict[str, float] = {}
    pts["loudness"] = 3 if -16 <= i <= -8 else 2 if (-18 <= i < -16 or -8 < i <= -6.5) else 1 if (-20 <= i < -18 or -6.5 < i <= -5.5) else 0
    pts["truePeak"] = 2 if tp <= -1.0 else 1 if tp <= 0.0 else 0
    pts["dynamics"] = 2 if (plr >= 8 and lra >= 4) else 1 if plr >= 6 else 0
    ev = f["clipping"]["events"]
    pts["clipping"] = 1 if ev == 0 else 0.5 if ev <= 10 else 0
    t = f["spectrum"]["tiltDbPerOctave"]
    pts["balance"] = 1 if -5.5 <= t <= -1.5 else 0.5 if -7 <= t <= 0 else 0
    e = f["edges"]
    off = sum([not str(f["file"].get("subtype", "")).startswith(("PCM", "FLOAT", "DOUBLE")), e["leadingSilenceS"] >= 1, e["trailingSilenceS"] >= 3, max(abs(d) for d in f["dcOffset"]) > 0.005, f["stereo"]["correlation"] <= 0.2])
    pts["edges"] = 1 if off == 0 else 0.5 if off == 1 else 0
    tech = sum(pts.values())
    ai = max(0.0, 5 - sum(h["weight"] for h in hs))
    return {"technicalMastering": round(tech, 1), "technicalOf": 10, "points": pts, "aiArtefacts": round(ai, 1), "aiArtefactsOf": 5, "aiArtefactsProvisional": True, "rules": SCORING}


# ---- one file ------------------------------------------------------------------------------------


def _read(path: Path) -> tuple[Any, np.ndarray, int]:
    """The audio as float32. A file soundfile cannot open (e.g. AAC named .wav) is decoded by ffmpeg into memory;
    its subtype then says what it really is."""
    try:
        info = sf.info(str(path))
        x, fs = sf.read(str(path), dtype="float32", always_2d=True)
        return info, x, fs
    except Exception:
        probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_name,sample_rate,channels", "-of", "json", str(path)], capture_output=True, text=True, check=True)
        st = json.loads(probe.stdout)["streams"][0]
        fs, ch = int(st["sample_rate"]), int(st["channels"])
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-acodec", "pcm_f32le", "-"], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, dtype=np.float32).reshape(-1, ch).copy()
        info = argparse.Namespace(format=st["codec_name"].upper(), subtype=f"{st['codec_name'].upper()} (named {path.suffix})", channels=ch)
        return info, x, fs


def measure(path: Path) -> dict[str, Any]:
    info, x, fs = _read(path)
    dur = len(x) / fs
    power = _weighted_power(x, fs)
    integ = integrated_loudness(power, fs)
    lra, st = loudness_range(power, fs)
    momentary = _window_means(power, fs, 0.4, 0.1)
    peak = float(np.max(np.abs(x))) if len(x) else 0.0
    rms = float(np.sqrt(np.mean(np.square(x, dtype=np.float64)))) if len(x) else 0.0
    tp = true_peak_db(x, fs)
    ev, at = clipping_events(x)
    lead, trail = edge_silence(x, fs)
    # How it ends: the loudness of the last second with sound, against the song.
    end_idx = max(0, len(x) - int(trail * fs))
    last = power[max(0, end_idx - fs) : end_idx]
    last_lufs = float(_lufs(last.mean())) if len(last) else float("-inf")
    mono = x.mean(axis=1).astype(np.float64)
    facts: dict[str, Any] = {
        "file": {"name": path.name, "bytes": path.stat().st_size, "format": info.format, "subtype": info.subtype,
                  "bitDepth": {"PCM_16": 16, "PCM_24": 24, "PCM_32": 32, "FLOAT": 32, "DOUBLE": 64, "PCM_U8": 8}.get(info.subtype),
                  "sampleRate": fs, "channels": info.channels, "durationS": round(dur, 2)},
        "loudness": {"integratedLufs": round(integ, 2), "rangeLu": round(lra, 2),
                     "maxShortTermLufs": round(float(np.max(st)), 2) if len(st) else None,
                     "maxMomentaryLufs": round(float(np.max(_lufs(momentary)))), },
        "peaks": {"samplePeakDbfs": round(_db(peak), 2), "truePeakDbtp": round(tp, 2), "rmsDbfs": round(_db(rms), 2),
                  "crestFactorDb": round(_db(peak) - _db(rms), 2), "plrDb": round(tp - integ, 2)},
        "clipping": {"events": ev, "at": [round(s / fs, 2) for s in at[:20]]},
        "dcOffset": [round(float(x[:, c].mean()), 5) for c in range(x.shape[1])],
        "edges": {"leadingSilenceS": round(lead, 2), "trailingSilenceS": round(trail, 2), "lastSecondLufs": round(last_lufs, 1),
                  "endsAbruptly": bool(last_lufs > integ - 6 and trail < 0.5)},
        "spectrum": spectrum(mono, fs),
    }
    curve = _lufs(_window_means(power, fs, 1.0, 1.0))
    facts["stereo"] = stereo(x, fs, curve > integ - 20)
    # 1 value per second, for the loudness curve on the page.
    facts["curve"] = [round(float(v), 1) for v in curve]
    facts["dropouts"] = dropouts(_lufs(momentary), dur)
    return facts


def pictures(path: Path, out: Path) -> None:
    """Waveform and spectrogram as PNG (ffmpeg reads the master; the master is not changed)."""
    common = ["ffmpeg", "-v", "error", "-y", "-i", str(path), "-frames:v", "1"]
    subprocess.run(common + ["-filter_complex", "aformat=channel_layouts=mono,showwavespic=s=1600x240:colors=0xd8b46a:scale=sqrt", str(out / "waveform.png")], check=False)
    subprocess.run(common + ["-lavfi", "showspectrumpic=s=1600x480:legend=1:scale=log:fscale=log:color=magma", str(out / "spectrogram.png")], check=False)


def analyse_one(path: Path, out: Path, with_pictures: bool = True) -> dict[str, Any]:
    out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    facts = measure(path)
    try:
        est = estimates(path)
    except Exception as error:  # a broken or very short file still gets its facts
        est = {"error": str(error)}
    est["ending"] = "fade-out" if facts["edges"]["lastSecondLufs"] < facts["loudness"]["integratedLufs"] - 15 else "ring-out" if not facts["edges"]["endsAbruptly"] else "hard stop"
    hs = hints(facts)
    result = {
        "version": VERSION,
        "measuredAt": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "source": str(path),
        "sourceModified": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(path.stat().st_mtime)),
        "facts": facts,
        "estimates": est,
        "hints": hs,
        "claude": score(facts, hs),
        "seconds": 0.0,
    }
    if with_pictures:
        pictures(path, out)
    result["seconds"] = round(time.time() - t0, 1)
    (out / "facts.json").write_text(json.dumps(result, indent=1), encoding="utf-8")
    return result


# ---- production history found on disk (read only) ------------------------------------------------------

PLATFORM = [("Suno", re.compile(r"suno", re.I)), ("Riffusion", re.compile(r"riffusion", re.I)), ("Udio", re.compile(r"\budio\b", re.I))]
MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec"
DATE_IN_NAME = re.compile(rf"(\d{{1,2}})[ _.-]?(?:({MONTHS})[a-z]*|(\d{{2}}))[ _.-]?(\d{{4}})?", re.I)


def _when(p: Path) -> str:
    return time.strftime("%Y-%m-%d", time.localtime(p.stat().st_mtime))


def studio_one(p: Path) -> dict[str, Any]:
    """What a Studio One project says: version, when it was saved, which take it used, tempo, effects on channels."""
    import zipfile
    from xml.etree import ElementTree

    out: dict[str, Any] = {"file": p.name, "folder": p.parent.name}
    try:
        with zipfile.ZipFile(p) as z:
            names = z.namelist()
            meta = ElementTree.fromstring(z.read("metainfo.xml").decode("utf-8-sig"))
            attrs = {a.get("id"): a.get("value") for a in meta.iter("Attribute")}
            out["studioOne"] = (attrs.get("Document:Generator") or "").replace("Studio One/", "") or None
            out["tempo"] = round(float(attrs["Media:Tempo"]), 1) if attrs.get("Media:Tempo") else None
            out["lengthS"] = int(float(attrs["Media:Length"])) if attrs.get("Media:Length") else None
            info = z.getinfo("metainfo.xml")
            out["saved"] = "%04d-%02d-%02d" % info.date_time[:3]
            pool = z.read("Song/mediapool.xml").decode("utf-8", "ignore") if "Song/mediapool.xml" in names else ""
            media = [re.sub(r"^.*/", "", u) for u in re.findall(r'url="file:///([^"]+)"', pool) if not u.lower().endswith(".song")]
            out["media"] = [m.replace("%20", " ") for m in media][:12]
            # Plug-in states are stored as extra entries (presets per device); a bare project has none.
            plugins = sorted({re.sub(r"\.(preset|fxp|vstpreset|xml)$", "", n.split("/")[-1]) for n in names if n.startswith(("Presets/", "Devices/Presets", "Plugins/")) or n.endswith((".vstpreset", ".fxp"))})
            mixer = z.read("Devices/audiomixer.xml").decode("utf-8", "ignore") if "Devices/audiomixer.xml" in names else ""
            named = sorted(set(re.findall(r'<Attributes x:id="[^"]*" name="([^"]+)"[^>]*classID', mixer)))
            out["effects"] = [x for x in plugins + named if x not in ("Combinator", "default")][:20]
    except Exception as error:
        out["error"] = str(error)[:200]
    return out


def history(folder: Path, master: Path | None) -> dict[str, Any]:
    """Production history from the song folder: takes and their platform, dates in names, Studio One projects,
    style prompts in the .txt files, remaster/remix names. Only facts read from disk; every field says its source."""
    files = [p for p in folder.rglob("*") if p.is_file() and len(p.relative_to(folder).parts) <= 3]
    audio = [p for p in files if p.suffix.lower() in AUDIO]
    takes = []
    for p in sorted(audio, key=lambda q: q.stat().st_mtime):
        if STEM.search(p.stem):
            continue
        plat = next((n for n, rx in PLATFORM if rx.search(p.name)), None)
        ver = re.search(r"\bv\s?(\d(?:\.\d)?)\b", p.stem, re.I)
        takes.append({
            "file": str(p.relative_to(folder)), "platform": plat, "modified": _when(p),
            "versionTag": f"V{ver.group(1)}" if ver else None,
            "remaster": bool(re.search(r"remaster", p.stem, re.I)), "remix": bool(re.search(r"remix", p.stem, re.I)),
            "isMaster": master is not None and p == master,
        })
    styles, personas = [], []
    for t in [p for p in files if p.suffix.lower() == ".txt"][:20]:
        try:
            text = t.read_text(encoding="utf-8", errors="ignore")[:20000]
        except OSError:
            continue
        for m in re.finditer(r"^\s*(?:style|genre|style of music|prompt)\s*[:\-]\s*(.+)$", text, re.I | re.M):
            s = m.group(1).strip()
            if s and s not in [x["text"] for x in styles]:
                styles.append({"text": s[:300], "from": t.name})
        for m in re.finditer(r"\b(female|male)\s+vocals?\b", text, re.I):
            personas.append({"text": m.group(0).lower(), "from": t.name})
    projects = [studio_one(p) for p in files if p.suffix.lower() == ".song"]
    platforms = sorted({t["platform"] for t in takes if t["platform"]})
    used = {m for pr in projects for m in pr.get("media", [])}
    used_platform = sorted({n for n, rx in PLATFORM for m in used if rx.search(m)})
    master_info = None
    if master:
        master_info = {"file": master.name, "modified": _when(master), "named44": bool(re.search(r"master44", master.name, re.I))}
    return {
        "folder": folder.name,
        "master": master_info,
        "takes": takes,
        "platforms": platforms,
        "platformOfMaster": used_platform or None,  # from the take the Studio One project used
        "studioOne": projects,
        "styles": styles[:5],
        "vocalsInPrompt": sorted({p["text"] for p in personas}),
        "firstFileDate": takes[0]["modified"] if takes else None,
    }


# ---- the catalogue: which file is each song's master ----------------------------------------------------

STEM = re.compile(r"vocal|stem|instrumental|acapella|a capella|karaoke|trim|de-?reverb|bgv|backing|compare|before|after", re.I)
AUDIO = {".wav", ".mp3", ".flac", ".aif", ".aiff"}


def _words(s: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9']+", s.lower()) if len(w) > 1}


def title_match(title: str, name: str) -> float:
    t = _words(title)
    return len(t & _words(name)) / len(t) if t else 0.0


def pick_master(folder: Path) -> tuple[Path | None, str]:
    """The song's master: a WAV named "Master"/"Final" first; else the best-named WAV; else an MP3. Says why."""
    files = [p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in AUDIO and not STEM.search(p.stem)]
    if not files:
        return None, "no audio file in the folder"
    title = folder.name

    def rank(p: Path) -> tuple:
        n = p.stem.lower()
        return (
            bool(re.search(r"master|final", n)),
            p.suffix.lower() == ".wav",
            title_match(title, p.stem) >= 0.5,
            "master44" in n,
            not re.search(r"riffusion|suno|udio", n),
            p.stat().st_size,
        )

    best = max(files, key=rank)
    n = best.stem.lower()
    if re.search(r"master|final", n):
        why = "named as the master"
    elif best.suffix.lower() == ".wav":
        why = "no file named Master: the best-named WAV"
    else:
        why = "no WAV: the MP3"
    if title_match(title, best.stem) < 0.5:
        why += " (named after another title: check)"
    return best, why


def slug(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s or "song"


def catalog(root: Path, out: Path, only: list[str], jobs: int, redo: bool, history_only: bool = False) -> None:
    folders = sorted(p for p in root.iterdir() if p.is_dir() and not p.name.lower().startswith(("album no", "_")))
    if only:
        wanted = {o.lower() for o in only}
        folders = [p for p in folders if p.name.lower() in wanted]
    rows: list[dict[str, Any]] = []
    todo: list[tuple[Path, Path]] = []
    for folder in folders:
        master, why = pick_master(folder)
        key = slug(folder.name)
        row = {"key": key, "folder": folder.name, "file": str(master) if master else None, "why": why, "status": "no audio" if not master else "queued"}
        rows.append(row)
        hdir = out / "songs" / key
        hdir.mkdir(parents=True, exist_ok=True)
        try:
            (hdir / "history.json").write_text(json.dumps(history(folder, master), indent=1), encoding="utf-8")
        except Exception as error:
            row["historyError"] = str(error)[:200]
        if master and not history_only:
            dest = out / "songs" / key
            done = dest / "facts.json"
            if not redo and done.exists():
                try:
                    if json.loads(done.read_text(encoding="utf-8")).get("source") == str(master) and json.loads(done.read_text(encoding="utf-8")).get("version") == VERSION:
                        row["status"] = "measured"
                        continue
                except Exception:
                    pass
            todo.append((master, dest))
    out.mkdir(parents=True, exist_ok=True)
    index = out / "catalog.json"
    if history_only:
        print(json.dumps({"event": "end", "history": len(rows)}), flush=True)
        return

    def save() -> None:
        # Songs not in this run (--only) keep their row.
        known: dict[str, Any] = {}
        if index.exists():
            try:
                known = {r["key"]: r for r in json.loads(index.read_text(encoding="utf-8")).get("songs", [])}
            except Exception:
                known = {}
        if not only:
            known = {}
        known.update({r["key"]: r for r in rows})
        songs = sorted(known.values(), key=lambda r: r["folder"].lower())
        index.write_text(json.dumps({"root": str(root), "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%S"), "songs": songs}, indent=1), encoding="utf-8")

    save()
    by_file = {r["file"]: r for r in rows if r["file"]}
    print(json.dumps({"event": "start", "folders": len(rows), "toMeasure": len(todo)}), flush=True)
    done_n = 0
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        futures = {pool.submit(analyse_one, m, d): m for m, d in todo}
        for fut in as_completed(futures):
            m = futures[fut]
            row = by_file[str(m)]
            try:
                fut.result()
                row["status"] = "measured"
            except Exception as error:
                row["status"] = "failed"
                row["error"] = str(error)[:300]
            done_n += 1
            print(json.dumps({"event": "song", "done": done_n, "of": len(todo), "folder": row["folder"], "status": row["status"]}), flush=True)
            if done_n % 5 == 0:
                save()
    save()
    print(json.dumps({"event": "end", "measured": sum(r["status"] == "measured" for r in rows), "failed": sum(r["status"] == "failed" for r in rows)}), flush=True)


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(prog="soundcheck")
    sub = ap.add_subparsers(dest="cmd", required=True)
    one = sub.add_parser("one")
    one.add_argument("file")
    one.add_argument("--out", required=True)
    cat = sub.add_parser("catalog")
    cat.add_argument("--root", default=r"D:\LifeLyrics\Master")
    cat.add_argument("--out", required=True)
    cat.add_argument("--only", action="append", default=[])
    cat.add_argument("--jobs", type=int, default=max(1, min(8, (os.cpu_count() or 2) // 2)))
    cat.add_argument("--redo", action="store_true")
    cat.add_argument("--history-only", action="store_true", help="only the production history (no measuring)")
    rs = sub.add_parser("rescore", help="re-apply the hints and Claude's points to every facts.json (no re-measuring)")
    rs.add_argument("--out", required=True)
    a = ap.parse_args(argv)
    if a.cmd == "rescore":
        for p in sorted(Path(a.out).glob("songs/*/facts.json")):
            r = json.loads(p.read_text(encoding="utf-8"))
            r["hints"] = hints(r["facts"])
            r["claude"] = score(r["facts"], r["hints"])
            p.write_text(json.dumps(r, indent=1), encoding="utf-8")
        return None
    if a.cmd == "one":
        r = analyse_one(Path(a.file), Path(a.out))
        print(json.dumps({k: r[k] for k in ("facts", "estimates", "claude")} | {"hints": [h["id"] for h in r["hints"]]})[:4000])
    else:
        catalog(Path(a.root), Path(a.out), a.only, a.jobs, a.redo, a.history_only)


if __name__ == "__main__":
    sys.exit(main())
