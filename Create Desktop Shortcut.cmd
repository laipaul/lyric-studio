@echo off
rem Puts a "Lyric Studio" shortcut with the Life Lyrics icon (made from workspace\brand\logo.png) on
rem your desktop. It runs open.pyw: open, newest version, un-stick. Run it again after changing the logo
rem or brand.json "appIcon" ("logo" or "tile"): it updates the icon.
setlocal
cd /d "%~dp0"
set "ICON="
for /f "delims=" %%i in ('pnpm -s app:icons') do set "ICON=%%i"
if not defined ICON (
  echo Could not make the icon; see the message above.
  pause
  exit /b 1
)
copy /y "%ICON%" "Lyric Studio.ico" >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop') + '\Lyric Studio.lnk'); $s.TargetPath = '%~dp0services\audio\.venv\Scripts\pythonw.exe'; $s.Arguments = [char]34 + '%~dp0open.pyw' + [char]34; $s.WorkingDirectory = '%~dp0'; $s.IconLocation = '%~dp0Lyric Studio.ico'; $s.Description = 'Opens Lyric Studio, always the newest version'; $s.Save()"
rem Let Windows show the new icon now (it keeps old icons in a cache).
ie4uinit.exe -show >nul 2>&1
echo The "Lyric Studio" shortcut is on your desktop (icon from workspace\brand\logo.png).
pause
