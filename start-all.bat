@echo off
title InterviewPrep AI - Full Stack Launcher
echo ==========================================================
echo   Starting InterviewPrep AI Full-Stack Platform
echo ==========================================================
echo.

if "%JAVA_HOME%"=="" (
    if exist "C:\Program Files\Java\jdk-21" (
        set "JAVA_HOME=C:\Program Files\Java\jdk-21"
    )
)
if "%JWT_SECRET%"=="" (
    echo [ERROR] JWT_SECRET environment variable must be set ^(at least 32 characters^).
    echo Set JWT_SECRET in your terminal before running start-all.bat.
    exit /b 1
)

set "PYTHON_EXE=python"
if exist "%~dp0ai-service\venv\Scripts\python.exe" (
    "%~dp0ai-service\venv\Scripts\python.exe" -c "import uvicorn, fastapi" >nul 2>&1
    if not errorlevel 1 (
        set "PYTHON_EXE=%~dp0ai-service\venv\Scripts\python.exe"
    )
)

set "BACKEND_PORT=8080"
set "BACKEND_ENV="
if "%DB_PASSWORD%"=="" (
    echo DB_PASSWORD is not set; launching Spring Boot with 'dev' ^(H2^) profile on port 8081.
    set "BACKEND_PORT=8081"
    set "BACKEND_ENV=&& set "SPRING_PROFILES_ACTIVE=dev""
)

echo Cleaning up any previous processes on ports 8080, 8081, 8000, 5173...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8080 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8081 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8000 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5173 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1
timeout /t 1 >nul
echo Ports verified and ready.
echo.

echo [1/3] Launching Python FastAPI AI Microservice (Port 8000)...
start "InterviewPrep AI - AI Microservice (8000)" cmd /k "cd /d "%~dp0ai-service" && "%PYTHON_EXE%" -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

echo [2/3] Launching Spring Boot Backend (Port %BACKEND_PORT%)...
start "InterviewPrep AI - Java Backend (%BACKEND_PORT%)" cmd /k "cd /d "%~dp0backend" && set "JAVA_HOME=%JAVA_HOME%" && set "JWT_SECRET=%JWT_SECRET%" %BACKEND_ENV% && mvnw.cmd spring-boot:run"

echo [3/3] Launching React Frontend (Port 5173)...
start "InterviewPrep AI - React Frontend (5173)" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo.
echo ==========================================================
echo   All 3 services are launching in their own windows!
echo   - Frontend:        http://localhost:5173
echo   - Backend API:     http://localhost:%BACKEND_PORT%/api/health
echo   - AI Microservice: http://localhost:8000/docs
echo ==========================================================
echo.
echo Waiting 5 seconds and opening your default browser...
timeout /t 5 >nul
start http://localhost:5173
