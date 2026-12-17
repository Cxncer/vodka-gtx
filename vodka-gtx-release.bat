@echo off
setlocal
set "ROOT=%~dp0"
set "LAUNCHER=%ROOT%launcher"
set "CONF=%LAUNCHER%\src-tauri\tauri.conf.json"
set "EXE=%LAUNCHER%\src-tauri\target\release\vodka-gtx-launcher.exe"
set "STAGE=%ROOT%.release-stage"

for /f "usebackq delims=" %%V in (`powershell.exe -NoProfile -Command "(Get-Content -Raw -LiteralPath '%CONF%' | ConvertFrom-Json).version"`) do set "VERSION=%%V"
if "%VERSION%"=="" (
  echo Could not read the version from %CONF%
  exit /b 1
)

pushd "%LAUNCHER%" || exit /b 1
call npx tsc --noEmit
if errorlevel 1 (
  popd
  echo Typecheck failed.
  exit /b 1
)
call npx vite build
if errorlevel 1 (
  popd
  echo Frontend build failed.
  exit /b 1
)
call npm run tauri build
if errorlevel 1 (
  popd
  echo Tauri build failed.
  exit /b 1
)
popd

if not exist "%EXE%" (
  echo Built executable not found: %EXE%
  exit /b 1
)

if exist "%STAGE%" rmdir /s /q "%STAGE%"
mkdir "%STAGE%\runtimes\D3D12"
mkdir "%STAGE%\runtimes\sdl3"
mkdir "%STAGE%\runtimes\fsr"
mkdir "%STAGE%\cache"
mkdir "%STAGE%\data"
mkdir "%STAGE%\shader-replace"
copy /y "%EXE%" "%STAGE%\vodka-gtx-launcher.exe" >nul
if errorlevel 1 (
  echo Could not copy the executable.
  exit /b 1
)

if not exist "%ROOT%release" mkdir "%ROOT%release"
set "ZIP=%ROOT%release\vodka-gtx-v%VERSION%-win64.zip"
if exist "%ZIP%" del /q "%ZIP%"

powershell.exe -NoProfile -Command "Compress-Archive -Path '%STAGE%\*' -DestinationPath '%ZIP%' -Force"
if errorlevel 1 (
  rmdir /s /q "%STAGE%"
  echo Could not create the release zip.
  exit /b 1
)

rem Compress-Archive skips empty folders. Add directory entries so the placeholders exist in the zip.
powershell.exe -NoProfile -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::Open('%ZIP%','Update'); $names=@($z.Entries | ForEach-Object { $_.FullName.Replace([char]92,[char]47) }); foreach($d in @('runtimes/D3D12/','runtimes/sdl3/','runtimes/fsr/','cache/','data/','shader-replace/')){ if($names -notcontains $d){ [void]$z.CreateEntry($d) } }; $z.Dispose()"

rmdir /s /q "%STAGE%"

for %%F in ("%ZIP%") do set "ZIP_SIZE=%%~zF"
echo.
echo Release zip: %ZIP%
echo Size: %ZIP_SIZE% bytes
endlocal
