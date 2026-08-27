@echo off
REM Logic Studio (思图) - Windows 一键部署脚本
REM 用法: deploy.bat [dev^|prod]

set ENV=%1
if "%ENV%"=="" set ENV=prod

REM 检查 .env
if not exist ".env" (
    echo [WARN] .env not found, copying from .env.example...
    copy backend\.env.example .env
)

echo === Logic Studio Deployment (%ENV%) ===

if "%ENV%"=="dev" (
    echo Starting in development mode...
    docker compose -f docker-compose.yml up -d
    echo Done. Backend: http://localhost:3000
    echo         Frontend: http://localhost:80
) else (
    echo Starting in production mode...
    docker compose -f docker-compose.yml up -d --build
    echo Done.
    echo.
    echo Post-deployment checklist:
    echo   1. Verify health: docker compose ps
    echo   2. Check backend logs: docker compose logs -f backend
    echo   3. Access frontend at http://YOUR_SERVER_IP
)
