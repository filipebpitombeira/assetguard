param(
    [int]$BackendPort = 8000,
    [int]$FrontendPort = 3000
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$BackendPath = Join-Path $ProjectRoot "backend"
$FrontendPath = Join-Path $ProjectRoot "frontend"
$VenvPath = Join-Path $BackendPath ".venv"
$Python = (Get-Command py -ErrorAction SilentlyContinue).Source
$Npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source

if (-not $Python) {
    throw "Python Launcher (py) nao encontrado. Instale Python 3.12 ou superior."
}

if (-not $Npm) {
    throw "npm nao encontrado. Instale Node.js 18 ou superior."
}

if (-not (Test-Path (Join-Path $BackendPath ".env"))) {
    throw "Arquivo backend\.env nao encontrado. Crie-o usando backend\.env.example antes de continuar."
}

Write-Host "Preparando ambiente Python..."
if (-not (Test-Path $VenvPath)) {
    & $Python -3 -m venv $VenvPath
}

$VenvPython = Join-Path $VenvPath "Scripts\python.exe"
& $VenvPython -m pip install --upgrade pip
& $VenvPython -m pip install -r (Join-Path $BackendPath "requirements.txt")

Write-Host "Instalando dependencias do frontend..."
Push-Location $FrontendPath
try {
    & $Npm ci
}
finally {
    Pop-Location
}

Write-Host "Iniciando API em http://127.0.0.1:$BackendPort ..."
$BackendLog = Join-Path $ProjectRoot "backend-local.log"
$BackendErrorLog = Join-Path $ProjectRoot "backend-local-error.log"
Start-Process -FilePath $VenvPython `
    -ArgumentList "-m uvicorn server:app --host 127.0.0.1 --port $BackendPort" `
    -WorkingDirectory $BackendPath `
    -RedirectStandardOutput $BackendLog `
    -RedirectStandardError $BackendErrorLog

Write-Host "Iniciando frontend em http://localhost:$FrontendPort ..."
$FrontendLog = Join-Path $ProjectRoot "frontend-local.log"
$FrontendErrorLog = Join-Path $ProjectRoot "frontend-local-error.log"
$env:PORT = "$FrontendPort"
Start-Process -FilePath $Npm `
    -ArgumentList "start" `
    -WorkingDirectory $FrontendPath `
    -RedirectStandardOutput $FrontendLog `
    -RedirectStandardError $FrontendErrorLog

Write-Host "Deploy local iniciado. Consulte os arquivos *-local.log em caso de erro."