# =============================================================================
# InterviewPrep AI - Unified PowerShell 5.1 Launcher
# Usage:
#   .\run-all.ps1                 # Full stack (MySQL80 on 3307 + Backend 8080 + AI 8000 + UI 5173)
#   .\run-all.ps1 -DevH2          # H2 in-memory dev mode (Backend 8081 + AI 8000 + UI 5173)
#   .\run-all.ps1 -ForceRestart   # Stop existing listeners on target ports before starting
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
Write-Host "  InterviewPrep AI - Unified Platform Launcher (PS 5.1)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Configure Java 21
if (-not $env:JAVA_HOME -and (Test-Path "C:\Program Files\Java\jdk-21")) {
    $env:JAVA_HOME = "C:\Program Files\Java\jdk-21"
}
if (-not $env:JAVA_HOME) {
    Write-Host "[ERROR] JAVA_HOME is not set and C:\Program Files\Java\jdk-21 was not found." -ForegroundColor Red
    exit 1
}

# 2. Validate or generate a secure runtime JWT_SECRET (never hardcoded)
if (-not $env:JWT_SECRET -or $env:JWT_SECRET.Trim().Length -lt 32) {
    $bytes = New-Object byte[] 48
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $env:JWT_SECRET = [Convert]::ToBase64String($bytes)
    Write-Host "[SECURITY] Generated ephemeral 384-bit JWT_SECRET for this session." -ForegroundColor DarkGreen
} else {
    Write-Host "[SECURITY] Using existing JWT_SECRET from environment." -ForegroundColor DarkGreen
}

# 3. Resolve working Python interpreter for FastAPI AI Service
$venvPython = Join-Path $scriptDir "ai-service\venv\Scripts\python.exe"
$pythonExe = "python"
if (Test-Path $venvPython) {
    & $venvPython -c "import uvicorn, fastapi" 2>$null
    if ($LASTEXITCODE -eq 0) {
        $pythonExe = $venvPython
    }
}

# 4. Configure Database & Spring Profile (Default: MySQL80 on port 3307)
$backendPort = 8080
if ($DevH2) {
    $backendPort = 8081
    $env:SPRING_PROFILES_ACTIVE = "dev"
    Write-Host "[DB] Running in H2 in-memory 'dev' profile (port 8081)." -ForegroundColor Yellow
} else {
    $env:SPRING_PROFILES_ACTIVE = ""
    if (-not $env:DB_HOST) { $env:DB_HOST = "localhost" }
    if (-not $env:DB_PORT) { $env:DB_PORT = "3307" }
    if (-not $env:DB_NAME) { $env:DB_NAME = "interviewprep_ai" }
    if (-not $env:DB_USER) { $env:DB_USER = "root" }

    # Verify MySQL Windows service is running when targeting local MySQL
    $mysqlSvc = Get-Service -Name "MySQL80" -ErrorAction SilentlyContinue
    if ($mysqlSvc -and $mysqlSvc.Status -ne "Running") {
        Write-Host "[ERROR] Windows service 'MySQL80' is currently '$($mysqlSvc.Status)'. Start MySQL80 or pass -DevH2." -ForegroundColor Red
        exit 1
    }

    # Verify TCP port connectivity before launching Spring Boot
    $tcpCheck = New-Object System.Net.Sockets.TcpClient
    try {
        $connectTask = $tcpCheck.ConnectAsync($env:DB_HOST, [int]$env:DB_PORT)
        if (-not $connectTask.Wait(3000) -or -not $tcpCheck.Connected) {
            throw "Connection timed out"
        }
        Write-Host "[DB] Verified MySQL reachable at $($env:DB_HOST):$($env:DB_PORT) (database: $($env:DB_NAME), user: $($env:DB_USER))." -ForegroundColor Green
    } catch {
        Write-Host "[ERROR] MySQL is not reachable at $($env:DB_HOST):$($env:DB_PORT): $($_.Exception.Message)" -ForegroundColor Red
        exit 1
    } finally {
        $tcpCheck.Dispose()
    }

    if (-not $env:DB_PASSWORD) {
        $secPwd = Read-Host "Enter MySQL password for $($env:DB_USER)@$($env:DB_HOST):$($env:DB_PORT) (hidden)" -AsSecureString
        $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPwd)
        try {
            $env:DB_PASSWORD = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
        } finally {
            [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
        }
    }
    if (-not $env:DB_PASSWORD) {
        Write-Host "[ERROR] DB_PASSWORD cannot be empty for MySQL startup." -ForegroundColor Red
        exit 1
    }
}

# 5. Configure CORS and Frontend Base URL consistently in the same process environment
$corsList = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:3000,http://127.0.0.1:3000"
$env:APP_CORS_ALLOWED_ORIGINS = $corsList
$env:CORS_ALLOWED_ORIGINS = $corsList
$env:PORT = "$backendPort"
$env:AI_SERVICE_URL = "http://127.0.0.1:8000"
$env:VITE_API_BASE_URL = "http://localhost:$backendPort"

function Get-ListeningPid {
    param([int]$Port)
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($conn) { return [int]$conn.OwningProcess }
    return $null
}

function Stop-ProcessTree {
    param([int]$ProcessId)
    if ($ProcessId -le 0) { return }
    Get-CimInstance Win32_Process -Filter "ParentProcessId=$ProcessId" -ErrorAction SilentlyContinue | ForEach-Object {
        Stop-ProcessTree -ProcessId ([int]$_.ProcessId)
    }
    Stop-Process -Id $ProcessId -Force -ErrorAction SilentlyContinue
}

# 6. Port conflict detection & duplicate prevention
$targetPorts = @(8000, $backendPort, 5173)
if ($ForceRestart) {
    Write-Host "`n[PORTS] -ForceRestart set: stopping existing listeners on ports $($targetPorts -join ', ')..." -ForegroundColor DarkYellow
    foreach ($p in $targetPorts) {
        $existingPid = Get-ListeningPid -Port $p
        if ($existingPid) {
            Write-Host "  Stopping PID $existingPid on port $p..." -ForegroundColor DarkYellow
            Stop-ProcessTree -ProcessId $existingPid
        }
    }
    Start-Sleep -Milliseconds 700
}

$startedProcs = @()
$aiLogOut = Join-Path $logDir 'ai-service.out.log'
$aiLogErr = Join-Path $logDir 'ai-service.err.log'
$beLogOut = Join-Path $logDir 'backend.out.log'
$beLogErr = Join-Path $logDir 'backend.err.log'
$feLogOut = Join-Path $logDir 'frontend.out.log'
$feLogErr = Join-Path $logDir 'frontend.err.log'

try {
    # 7. Start FastAPI AI Service (Port 8000)
    $aiPid = Get-ListeningPid -Port 8000
    if ($aiPid) {
        Write-Host "[1/3] FastAPI AI Service already listening on port 8000 (PID $aiPid) - skipping duplicate launch." -ForegroundColor Yellow
    } else {
        Write-Host "[1/3] Starting FastAPI AI Service on http://127.0.0.1:8000..." -ForegroundColor Yellow
        $aiProc = Start-Process -FilePath $pythonExe `
            -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
            -WorkingDirectory (Join-Path $scriptDir "ai-service") `
            -PassThru -NoNewWindow `
            -RedirectStandardOutput $aiLogOut -RedirectStandardError $aiLogErr
        $startedProcs += @{ Name = "ai-service"; Proc = $aiProc; Out = $aiLogOut; Err = $aiLogErr }

        $aiUp = $false
        for ($i = 0; $i -lt 30; $i++) {
            Start-Sleep -Milliseconds 500
            if ($aiProc.HasExited) { break }
            try {
                $res = Invoke-RestMethod -Uri "http://127.0.0.1:8000/health" -TimeoutSec 2
                if ($res.status -eq "UP") { $aiUp = $true; break }
            } catch {}
        }
        if (-not $aiUp) {
            Write-Host "[ERROR] FastAPI AI Service failed to start on port 8000." -ForegroundColor Red
            Get-Content $aiLogErr -Tail 25 -ErrorAction SilentlyContinue
            throw "AI Service startup failed"
        }
        Write-Host "      -> FastAPI AI Service UP (PID $($aiProc.Id))." -ForegroundColor Green
    }

    # 8. Start Spring Boot Backend
    $bePid = Get-ListeningPid -Port $backendPort
    if ($bePid) {
        Write-Host "[2/3] Spring Boot Backend already listening on port $backendPort (PID $bePid) - skipping duplicate launch." -ForegroundColor Green
    } else {
        Write-Host "[2/3] Starting Spring Boot Backend on http://localhost:$backendPort..." -ForegroundColor Green
        $mvnwPath = Join-Path $scriptDir "backend\mvnw.cmd"
        $beProc = Start-Process -FilePath "cmd.exe" `
            -ArgumentList "/c", "`"$mvnwPath`" spring-boot:run" `
            -WorkingDirectory (Join-Path $scriptDir "backend") `
            -PassThru -NoNewWindow `
            -RedirectStandardOutput $beLogOut -RedirectStandardError $beLogErr
        $startedProcs += @{ Name = "backend"; Proc = $beProc; Out = $beLogOut; Err = $beLogErr }

        $beUp = $false
        for ($i = 0; $i -lt 90; $i++) {
            Start-Sleep -Seconds 1
            if ($beProc.HasExited) { break }
            try {
                $bh = Invoke-RestMethod -Uri "http://localhost:$backendPort/api/health" -TimeoutSec 2
                if ($bh.status -eq "UP") { $beUp = $true; break }
            } catch {}
        }
        if (-not $beUp) {
            Write-Host "[ERROR] Spring Boot Backend failed to start on port $backendPort." -ForegroundColor Red
            Get-Content $beLogOut -Tail 35 -ErrorAction SilentlyContinue
            Get-Content $beLogErr -Tail 25 -ErrorAction SilentlyContinue
            throw "Spring Boot startup failed"
        }
        Write-Host "      -> Spring Boot Backend UP at http://localhost:$backendPort/api/health (PID $($beProc.Id))." -ForegroundColor Green
    }

    # 9. Start React / Vite Frontend
    $fePort = 5173
    $fePid5173 = Get-ListeningPid -Port 5173
    $fePid5174 = Get-ListeningPid -Port 5174
    if ($fePid5173) {
        Write-Host "[3/3] React Frontend already listening on port 5173 (PID $fePid5173) - skipping duplicate launch." -ForegroundColor Magenta
    } elseif ($fePid5174) {
        $fePort = 5174
        Write-Host "[3/3] React Frontend already listening on port 5174 (PID $fePid5174) - skipping duplicate launch." -ForegroundColor Magenta
    } else {
        Write-Host "[3/3] Starting React Frontend on http://localhost:5173 (API: $env:VITE_API_BASE_URL)..." -ForegroundColor Magenta
        $feProc = Start-Process -FilePath "cmd.exe" `
            -ArgumentList "/c", "npm run dev -- --port 5173" `
            -WorkingDirectory (Join-Path $scriptDir "frontend") `
            -PassThru -NoNewWindow `
            -RedirectStandardOutput $feLogOut -RedirectStandardError $feLogErr
        $startedProcs += @{ Name = "frontend"; Proc = $feProc; Out = $feLogOut; Err = $feLogErr }

        $feUp = $false
        for ($i = 0; $i -lt 30; $i++) {
            Start-Sleep -Milliseconds 500
            if ($feProc.HasExited) { break }
            if ((Get-ListeningPid -Port 5173)) { $fePort = 5173; $feUp = $true; break }
            if ((Get-ListeningPid -Port 5174)) { $fePort = 5174; $feUp = $true; break }
        }
        if (-not $feUp) {
            Write-Host "[ERROR] Frontend Vite server failed to start." -ForegroundColor Red
            Get-Content $feLogOut -Tail 20 -ErrorAction SilentlyContinue
            Get-Content $feLogErr -Tail 20 -ErrorAction SilentlyContinue
            throw "Frontend startup failed"
        }
        Write-Host "      -> React Frontend UP at http://localhost:$fePort (PID $($feProc.Id))." -ForegroundColor Green
    }

    Write-Host "`n==========================================================" -ForegroundColor Cyan
    Write-Host "  All InterviewPrep AI services are running!" -ForegroundColor Green
    Write-Host "  * Frontend UI:     http://localhost:$fePort" -ForegroundColor White
    Write-Host "  * Backend Health:  http://localhost:$backendPort/api/health" -ForegroundColor White
    Write-Host "  * AI Microservice: http://127.0.0.1:8000/docs" -ForegroundColor White
    Write-Host "  * Log Files:       $logDir" -ForegroundColor DarkGray
    Write-Host "==========================================================" -ForegroundColor Cyan

    if ($startedProcs.Count -gt 0) {
        Write-Host "Streaming service logs (press Ctrl+C to stop launched services)..." -ForegroundColor DarkGray
        $offsets = @{}
        foreach ($entry in $startedProcs) {
            $offsets[$entry.Out] = 0
            $offsets[$entry.Err] = 0
        }
        while ($true) {
            foreach ($entry in $startedProcs) {
                if ($entry.Proc.HasExited) {
                    Write-Host "[$($entry.Name)] Process exited unexpectedly with code $($entry.Proc.ExitCode)." -ForegroundColor Red
                    Get-Content $entry.Err -Tail 20 -ErrorAction SilentlyContinue
                    throw "$($entry.Name) exited unexpectedly"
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
} finally {
    if ($startedProcs.Count -gt 0) {
        Write-Host "`nShutting down services launched by run-all.ps1..." -ForegroundColor DarkYellow
        foreach ($entry in $startedProcs) {
            if ($entry.Proc -and -not $entry.Proc.HasExited) {
                Stop-ProcessTree -ProcessId $entry.Proc.Id
            }
        }
    }
}
