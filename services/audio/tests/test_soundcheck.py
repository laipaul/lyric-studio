"""Sound Check measurements on synthetic signals with known answers (BS.1770 reference values)."""

from __future__ import annotations

import numpy as np

from app.soundcheck import (
    _weighted_power, clipping_events, edge_silence, hints, integrated_loudness, key_from_chroma, loudness_range,
    pick_master, score, spectrum, stereo, title_match, true_peak_db,
)

FS = 48000


def sine(freq: float, db: float, seconds: float, fs: int = FS) -> np.ndarray:
    t = np.arange(int(seconds * fs)) / fs
    return (10 ** (db / 20)) * np.sin(2 * np.pi * freq * t)


def test_integrated_loudness_of_a_stereo_997_hz_sine():
    # BS.1770: a 997 Hz sine at -20 dBFS in both channels reads -20 LUFS (the -0.691 offset makes it so).
    s = sine(997, -20, 10)
    x = np.stack([s, s], axis=1)
    assert abs(integrated_loudness(_weighted_power(x, FS), FS) - (-20.0)) < 0.1


def test_gating_ignores_silence_and_lra_sees_two_levels():
    loud = sine(997, -20, 20)
    quiet = sine(997, -30, 20)
    x = np.stack([np.concatenate([loud, np.zeros(FS * 20), quiet])] * 2, axis=1)
    p = _weighted_power(x, FS)
    i = integrated_loudness(p, FS)
    assert -23.5 < i < -22  # the silence is gated out; -20 and -30 average in power
    lra, _ = loudness_range(p, FS)
    assert 8.5 < lra < 10.5


def test_true_peak_finds_the_peak_between_samples():
    # A sine at a quarter of the sample rate, phase 45°: every sample is at 0.707 of the real peak.
    n = np.arange(4800)
    s = np.sin(2 * np.pi * 0.25 * n + np.pi / 4)
    x = np.stack([s, s], axis=1).astype(np.float32)
    assert abs(float(np.max(np.abs(x))) - 0.7071) < 0.001
    assert abs(true_peak_db(x, FS) - 0.0) < 0.3


def test_clipping_edges_and_stereo():
    s = sine(200, -6, 4)
    s[FS : FS + 10] = 1.0  # a flat top
    x = np.stack([np.concatenate([np.zeros(FS // 2), s, np.zeros(FS)])] * 2, axis=1)
    ev, _ = clipping_events(x)
    assert ev == 1
    lead, trail = edge_silence(x, FS)
    assert abs(lead - 0.5) < 0.02 and abs(trail - 1.0) < 0.02
    st = stereo(x, FS)
    assert st["correlation"] > 0.99 and st["negativeSeconds"] == 0
    inv = stereo(np.stack([s, -s], axis=1), FS)
    assert inv["correlation"] < -0.99 and inv["negativeSeconds"] >= 3


def test_spectrum_top_end_of_band_limited_noise():
    rng = np.random.default_rng(1)
    noise = rng.standard_normal(FS * 5)
    spec = np.fft.rfft(noise)
    spec[np.fft.rfftfreq(len(noise), 1 / FS) > 15000] = 0  # a brick wall, as in a lossy or generated file
    sp = spectrum(np.fft.irfft(spec, len(noise)), FS)
    assert 13000 < sp["topEndHz"] < 16500


def test_key_from_a_c_major_chroma():
    chroma = np.zeros(12)
    chroma[[0, 4, 7]] = 1.0  # C E G
    chroma[[2, 5, 9, 11]] = 0.4
    assert key_from_chroma(chroma)["key"] == "C major"


def test_score_and_hints_follow_the_rules():
    f = {
        "file": {"subtype": "PCM_24"},
        "loudness": {"integratedLufs": -14.0, "rangeLu": 9.7},
        "peaks": {"truePeakDbtp": -1.3, "plrDb": 12.7},
        "clipping": {"events": 0, "at": []},
        "dcOffset": [0.0, 0.0],
        "edges": {"leadingSilenceS": 0.04, "trailingSilenceS": 0.17, "lastSecondLufs": -37, "endsAbruptly": False},
        "spectrum": {"tiltDbPerOctave": -3.1, "topEndHz": 20400, "brickWall": True, "bandsDb": {}},
        "stereo": {"channels": 2, "correlation": 0.76, "wobble": 0.2, "negativeSeconds": 1, "negativeAt": [14], "bassSideToMidDb": -15},
        "dropouts": [],
    }
    hs = hints(f)
    assert hs == []  # Wedding Day's numbers: nothing to flag
    sc = score(f, hs)
    assert sc["technicalMastering"] == 10 and sc["aiArtefacts"] == 5
    f["peaks"]["truePeakDbtp"] = 0.5
    f["file"]["subtype"] = "MPEG_LAYER_III"
    f["spectrum"]["topEndHz"] = 15000
    hs = hints(f)
    assert [h["id"] for h in hs] == ["top-end-cut"]
    sc = score(f, hs)
    assert sc["points"]["truePeak"] == 0 and sc["points"]["edges"] == 0.5 and sc["aiArtefacts"] == 4.0


def test_pick_master_prefers_the_named_master(tmp_path):
    d = tmp_path / "Wedding Day"
    d.mkdir()
    for name, size in [("Wedding Day WAV.wav", 300), ("Wedding Day-Life Lyrics-Master44.1WAV.wav", 200), ("Wedding Day-Vocal Stem.wav", 500), ("Wedding Day-Life Lyrics-Master44.1MP3.mp3", 100)]:
        (d / name).write_bytes(b"0" * size)
    m, why = pick_master(d)
    assert m.name == "Wedding Day-Life Lyrics-Master44.1WAV.wav" and why == "named as the master"
    assert title_match("If Love Is All", "If Love Is All-Life Lyrics-Master44.1") == 1.0
