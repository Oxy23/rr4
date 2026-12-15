param([string]$Python = "$PSScriptRoot\.venv\Scripts\python.exe")
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    if (-not (Test-Path -LiteralPath $Python)) { throw 'Create the Python environment as described in README.md.' }
    & $Python desktop/build.py
    if ($LASTEXITCODE -ne 0) { throw 'Desktop build failed.' }
    New-Item -ItemType Directory -Force -Path .probe | Out-Null
    & $Python -m PyInstaller --noconfirm --clean --console --onedir --name Update --paths . --workpath .probe/work --specpath .probe --distpath 'Oxygen Desktop' desktop/collector.py
    if ($LASTEXITCODE -ne 0) { throw 'Update build failed.' }
    $test = Start-Process -FilePath '.\Oxygen Desktop\Oxygen.exe' -ArgumentList '--check' -WindowStyle Hidden -PassThru
    if (-not $test.WaitForExit(30000) -or $test.ExitCode -ne 0) { throw 'Desktop smoke test failed. See %LOCALAPPDATA%\Oxygen Desktop\test.log.' }
    Compress-Archive -LiteralPath 'Oxygen Desktop' -DestinationPath 'Oxygen-Desktop-Windows-x64.zip' -Force
} finally {
    Pop-Location
}
