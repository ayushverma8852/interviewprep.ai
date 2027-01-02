
# =============================================================================
# InterviewPrep AI - Unified PowerShell 5.1 Launcher
#
# Full Stack:
# MySQL 3307 + Spring Boot 8080 + FastAPI 8000 + React 5173
#
# Usage:
#   .\run-all.ps1
#   .\run-all.ps1 -DevH2
#   .\run-all.ps1 -ForceRestart
# =============================================================================

param(
    [switch]$DevH2,
    [switch]$ForceRestart
)

$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$logDir = Join-Path $scriptDir 'logs'

New-Item -ItemType Directory -Path $logDir -Force | Out-Null

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  InterviewPrep AI - Unified Platform Launcher" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# =============================================================================
# 1. JAVA CONFIGURATION
# =============================================================================

if (-not $env:JAVA_HOME -and (Test-Path "C:\Program Files\Java\jdk-21")) {
    $env:JAVA_HOME = "C:\Program Files\Java\jdk-21"
}

if (-not $env:JAVA_HOME -or -not (Test-Path $env:JAVA_HOME)) {
    Write-Host "[ERROR] Java 21 / JAVA_HOME not found." -ForegroundColor Red
    exit 1
}

# =============================================================================
# 2. LOAD PERSISTENT SECURITY SECRETS
# =============================================================================

$storedJwtSecret = [Environment]::GetEnvironmentVariable(
    "JWT_SECRET", "User"
)

$storedAiSecret = [Environment]::GetEnvironmentVariable(
    "AI_SERVICE_SECRET", "User"
)

# Fall back to current process environment when available.
if ([string]::IsNullOrWhiteSpace($storedJwtSecret)) {
    $storedJwtSecret = $env:JWT_SECRET
}

if ([string]::IsNullOrWhiteSpace($storedAiSecret)) {
    $storedAiSecret = $env:AI_SERVICE_SECRET
}

if (
    [string]::IsNullOrWhiteSpace($storedJwtSecret) -or
    $storedJwtSecret.Trim().Length -lt 32
) {
    Write-Host "[ERROR] Persistent JWT_SECRET missing or invalid." -ForegroundColor Red
    Write-Host "Generate and save JWT_SECRET in Windows User environment." -ForegroundColor Yellow
    exit 1
}

if (
    [string]::IsNullOrWhiteSpace($storedAiSecret) -or
    $storedAiSecret.Trim().Length -lt 32
) {
    Write-Host "[ERROR] AI_SERVICE_SECRET missing or invalid." -ForegroundColor Red
    Write-Host "Generate and save AI_SERVICE_SECRET in Windows User environment." -ForegroundColor Yellow
    exit 1
}

$storedJwtSecret = $storedJwtSecret.Trim()
$storedAiSecret = $storedAiSecret.Trim()

if ([string]::Equals(
    $storedJwtSecret,
    $storedAiSecret,
    [System.StringComparison]::Ordinal
)) {
    Write-Host "[ERROR] JWT_SECRET and AI_SERVICE_SECRET must be different." -ForegroundColor Red
    exit 1
}

$env:JWT_SECRET = $storedJwtSecret
$env:AI_SERVICE_SECRET = $storedAiSecret

Write-Host "[SECURITY] Persistent JWT_SECRET loaded." -ForegroundColor Green
Write-Host "[SECURITY] Persistent AI_SERVICE_SECRET loaded." -ForegroundColor Green

# =============================================================================
# 3. PYTHON CONFIGURATION
# =============================================================================

$venvPython = Join-Path $scriptDir "ai-service\venv\Scripts\python.exe"
$pythonExe = "python"

if (Test-Path $venvPython) {
    & $venvPython -c "import uvicorn, fastapi" 2>$null

    if ($LASTEXITCODE -eq 0) {
        $pythonExe = $venvPython
    }
}

& $pythonExe -c "import uvicorn, fastapi" 2>$null

if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Python dependencies missing (uvicorn / fastapi)." -ForegroundColor Red
    exit 1
}

Write-Host "[PYTHON] Python environment verified." -ForegroundColor Green

# =============================================================================
# 4. DATABASE AND SPRING PROFILE CONFIGURATION
# =============================================================================

$backendPort = 8080

if ($DevH2) {
    $backendPort = 8081
    $env:SPRING_PROFILES_ACTIVE = "dev"

    Write-Host "[DB] Using H2 development profile." -ForegroundColor Yellow
}
else {
    Remove-Item Env:SPRING_PROFILES_ACTIVE -ErrorAction SilentlyContinue

    if (-not $env:DB_HOST) {
        $env:DB_HOST = "localhost"
    }

    if (-not $env:DB_PORT) {
        $env:DB_PORT = "3307"
    }

    if (-not $env:DB_NAME) {
        $env:DB_NAME = "interviewprep_ai"
    }

    if (-not $env:DB_USER) {
        $env:DB_USER = "root"
    }

    # Check MySQL Windows service.
    $mysqlSvc = Get-Service -Name "MySQL80" -ErrorAction SilentlyContinue

    if ($mysqlSvc -and $mysqlSvc.Status -ne "Running") {
        Write-Host "[ERROR] MySQL80 is not running." -ForegroundColor Red
        exit 1
    }

    # Check database TCP connectivity.
    $tcpCheck = New-Object System.Net.Sockets.TcpClient

    try {
        $connectTask = $tcpCheck.ConnectAsync(
            $env:DB_HOST,
            [int]$env:DB_PORT
        )

        if (-not $connectTask.Wait(3000) -or -not $tcpCheck.Connected) {
            throw "Database connection timed out."
        }

        Write-Host "[DB] MySQL reachable at $($env:DB_HOST):$($env:DB_PORT)." -ForegroundColor Green
    }
    catch {
        Write-Host "[ERROR] MySQL connection failed: $($_.Exception.Message)" -ForegroundColor Red
        exit 1
    }
    finally {
        $tcpCheck.Dispose()
    }

    # Securely request database password.
    if (-not $env:DB_PASSWORD) {
        $secPwd = Read-Host "Enter MySQL password (hidden)" -AsSecureString

        $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPwd)

        try {
            $env:DB_PASSWORD = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
        }
        finally {
            [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
        }
    }

    if ([string]::IsNullOrWhiteSpace($env:DB_PASSWORD)) {
        Write-Host "[ERROR] Database password cannot be empty." -ForegroundColor Red
        exit 1
    }
}

# =============================================================================
# 5. SERVICE ENVIRONMENT CONFIGURATION
# =============================================================================

$corsList = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:3000,http://127.0.0.1:3000"

$env:APP_CORS_ALLOWED_ORIGINS = $corsList
$env:CORS_ALLOWED_ORIGINS = $corsList

$env:PORT = "$backendPort"
$env:AI_SERVICE_URL = "http://127.0.0.1:8000"
$env:VITE_API_BASE_URL = "http://localhost:$backendPort"

# Ensure child processes inherit the same secrets.
$env:JWT_SECRET = $storedJwtSecret
$env:AI_SERVICE_SECRET = $storedAiSecret

# =============================================================================
# 6. PROCESS AND PORT MANAGEMENT
# =============================================================================

function Get-ListeningPid {
    param([int]$Port)

    $conn = Get-NetTCPConnection `
        -LocalPort $Port `
        -State Listen `
        -ErrorAction SilentlyContinue |
        Select-Object -First 1

    if ($conn) {
        return [int]$conn.OwningProcess
    }

    return $null
}

function Stop-ProcessTree {
    param([int]$ProcessId)

    if ($ProcessId -le 0) {
        return
    }

    Get-CimInstance Win32_Process `
        -Filter "ParentProcessId=$ProcessId" `
        -ErrorAction SilentlyContinue |
        ForEach-Object {
            Stop-ProcessTree -ProcessId ([int]$_.ProcessId)
        }

    Stop-Process -Id $ProcessId -Force -ErrorAction SilentlyContinue
}

# Include both possible Vite ports.
$targetPorts = @(8000, $backendPort, 5173, 5174)

if ($ForceRestart) {

    Write-Host "[PORTS] ForceRestart enabled." -ForegroundColor Yellow

    foreach ($p in $targetPorts) {
        $existingPid = Get-ListeningPid -Port $p

        if ($existingPid) {
            Write-Host "Stopping PID $existingPid on port $p..." -ForegroundColor Yellow
            Stop-ProcessTree -ProcessId $existingPid
        }
    }

    Start-Sleep -Seconds 2
}

# Do not silently reuse processes with potentially stale secrets.
foreach ($p in $targetPorts) {
    $existingPid = Get-ListeningPid -Port $p

    if ($existingPid) {
        Write-Host "[ERROR] Port $p is already occupied by PID $existingPid." -ForegroundColor Red
        Write-Host "Run .\run-all.ps1 -ForceRestart to restart services safely." -ForegroundColor Yellow
        exit 1
    }
}

# =============================================================================
# 7. LOG CONFIGURATION
# =============================================================================

$startedProcs = @()

$aiLogOut = Join-Path $logDir 'ai-service.out.log'
$aiLogErr = Join-Path $logDir 'ai-service.err.log'

$beLogOut = Join-Path $logDir 'backend.out.log'
$beLogErr = Join-Path $logDir 'backend.err.log'

$feLogOut = Join-Path $logDir 'frontend.out.log'
$feLogErr = Join-Path $logDir 'frontend.err.log'

# =============================================================================
# 8. START SERVICES
# =============================================================================

try {

    # -------------------------------------------------------------------------
    # FASTAPI AI SERVICE
    # -------------------------------------------------------------------------

    Write-Host "[1/3] Starting FastAPI AI Service..." -ForegroundColor Yellow

    $aiProc = Start-Process -FilePath $pythonExe `
        -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
        -WorkingDirectory (Join-Path $scriptDir "ai-service") `
        -PassThru -NoNewWindow `
        -RedirectStandardOutput $aiLogOut `
        -RedirectStandardError $aiLogErr

    $startedProcs += @{
        Name = "ai-service"
        Proc = $aiProc
        Out = $aiLogOut
        Err = $aiLogErr
    }

    $aiUp = $false

    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 500

        if ($aiProc.HasExited) {
            break
        }

        try {
            $res = Invoke-RestMethod `
                -Uri "http://127.0.0.1:8000/health" `
                -TimeoutSec 2

            if ($res.status -eq "UP") {
                $aiUp = $true
                break
            }
        }
        catch {}
    }

    if (-not $aiUp) {
        Write-Host "[ERROR] FastAPI failed to start." -ForegroundColor Red
        Get-Content $aiLogOut -Tail 25 -ErrorAction SilentlyContinue
        Get-Content $aiLogErr -Tail 25 -ErrorAction SilentlyContinue
        throw "AI Service startup failed."
    }

    Write-Host "[SUCCESS] FastAPI running on port 8000." -ForegroundColor Green

    # -------------------------------------------------------------------------
    # SPRING BOOT BACKEND
    # -------------------------------------------------------------------------

    Write-Host "[2/3] Starting Spring Boot Backend..." -ForegroundColor Yellow

    $mvnwPath = Join-Path $scriptDir "backend\mvnw.cmd"

    if (-not (Test-Path $mvnwPath)) {
        throw "Maven wrapper not found at $mvnwPath"
    }

    $beProc = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c", "`"$mvnwPath`" spring-boot:run" `
        -WorkingDirectory (Join-Path $scriptDir "backend") `
        -PassThru -NoNewWindow `
        -RedirectStandardOutput $beLogOut `
        -RedirectStandardError $beLogErr

    $startedProcs += @{
        Name = "backend"
        Proc = $beProc
        Out = $beLogOut
        Err = $beLogErr
    }

    $beUp = $false

    for ($i = 0; $i -lt 90; $i++) {
        Start-Sleep -Seconds 1

        if ($beProc.HasExited) {
            break
        }

        try {
            $bh = Invoke-RestMethod `
                -Uri "http://localhost:$backendPort/api/health" `
                -TimeoutSec 2

            if ($bh.status -eq "UP") {
                $beUp = $true
                break
            }
        }
        catch {}
    }

    if (-not $beUp) {
        Write-Host "[ERROR] Spring Boot failed to start." -ForegroundColor Red
        Get-Content $beLogOut -Tail 40 -ErrorAction SilentlyContinue
        Get-Content $beLogErr -Tail 30 -ErrorAction SilentlyContinue
        throw "Spring Boot startup failed."
    }

    Write-Host "[SUCCESS] Spring Boot running on port $backendPort." -ForegroundColor Green

    # -------------------------------------------------------------------------
    # REACT FRONTEND
    # -------------------------------------------------------------------------

    Write-Host "[3/3] Starting React Frontend..." -ForegroundColor Yellow

    $npmCommand = Get-Command npm -ErrorAction SilentlyContinue

    if (-not $npmCommand) {
        throw "npm not found. Install Node.js or configure PATH."
    }

    $feProc = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c", "npm run dev -- --port 5173" `
        -WorkingDirectory (Join-Path $scriptDir "frontend") `
        -PassThru -NoNewWindow `
        -RedirectStandardOutput $feLogOut `
        -RedirectStandardError $feLogErr

    $startedProcs += @{
        Name = "frontend"
        Proc = $feProc
        Out = $feLogOut
        Err = $feLogErr
    }

    $feUp = $false
    $fePort = 5173

    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 500

        if ($feProc.HasExited) {
            break
        }

        if (Get-ListeningPid -Port 5173) {
            $fePort = 5173
            $feUp = $true
            break
        }

        if (Get-ListeningPid -Port 5174) {
            $fePort = 5174
            $feUp = $true
            break
        }
    }

    if (-not $feUp) {
        Write-Host "[ERROR] React Frontend failed to start." -ForegroundColor Red
        Get-Content $feLogOut -Tail 25 -ErrorAction SilentlyContinue
        Get-Content $feLogErr -Tail 25 -ErrorAction SilentlyContinue
        throw "Frontend startup failed."
    }

    Write-Host "[SUCCESS] React Frontend running on port $fePort." -ForegroundColor Green

    # =============================================================================
    # 9. SUCCESS SUMMARY
    # =============================================================================

    Write-Host ""
    Write-Host "==========================================================" -ForegroundColor Cyan
    Write-Host "  ALL INTERVIEWPREP AI SERVICES ARE RUNNING!" -ForegroundColor Green
    Write-Host "==========================================================" -ForegroundColor Cyan

    Write-Host "Frontend UI:       http://localhost:$fePort" -ForegroundColor White
    Write-Host "Backend Health:    http://localhost:$backendPort/api/health" -ForegroundColor White
    Write-Host "AI Health:         http://127.0.0.1:8000/health" -ForegroundColor White
    Write-Host "AI Documentation:  http://127.0.0.1:8000/docs" -ForegroundColor White
    Write-Host "Log Directory:     $logDir" -ForegroundColor White

    Write-Host "JWT Secret:        Persistent" -ForegroundColor Green
    Write-Host "AI Service Auth:   Configured" -ForegroundColor Green

    Write-Host "==========================================================" -ForegroundColor Cyan

    # =============================================================================
    # 10. STREAM SERVICE LOGS
    # =============================================================================

    Write-Host "Streaming logs. Press Ctrl+C to stop launched services." -ForegroundColor DarkGray

    $offsets = @{}

    foreach ($entry in $startedProcs) {
        $offsets[$entry.Out] = 0
        $offsets[$entry.Err] = 0
    }

    while ($true) {

        foreach ($entry in $startedProcs) {

            if ($entry.Proc.HasExited) {
                Write-Host "[$($entry.Name)] Unexpected process exit: $($entry.Proc.ExitCode)" -ForegroundColor Red
                Get-Content $entry.Err -Tail 20 -ErrorAction SilentlyContinue
                throw "$($entry.Name) exited unexpectedly."
            }

            foreach ($file in @($entry.Out, $entry.Err)) {

                if (Test-Path $file) {

                    $lines = Get-Content $file -ErrorAction SilentlyContinue

                    if ($lines -and $lines.Count -gt $offsets[$file]) {

                        for ($idx = $offsets[$file]; $idx -lt $lines.Count; $idx++) {
                            Write-Host "[$($entry.Name)] $($lines[$idx])"
                        }

                        $offsets[$file] = $lines.Count
                    }
                }
            }
        }

        Start-Sleep -Seconds 1
    }
}
finally {

    if ($startedProcs.Count -gt 0) {

        Write-Host ""
        Write-Host "[SHUTDOWN] Stopping services launched by run-all.ps1..." -ForegroundColor Yellow

        foreach ($entry in $startedProcs) {

            if ($entry.Proc -and -not $entry.Proc.HasExited) {
                Stop-ProcessTree -ProcessId $entry.Proc.Id
            }
        }

        Write-Host "[SHUTDOWN] Complete." -ForegroundColor Green
    }
}
