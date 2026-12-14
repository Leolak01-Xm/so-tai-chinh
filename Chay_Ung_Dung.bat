@echo off
chcp 65001 >nul
title So Tai Chinh - Quan Ly Tai Chinh Ca Nhan
cd /d "%~dp0"
where python >nul 2>nul
if %errorlevel%==0 (
    python server.py 8080
) else (
    where py >nul 2>nul
    if %errorlevel%==0 (
        py server.py 8080
    ) else (
        echo Khong tim thay Python. Vui long cai dat Python 3 tai https://www.python.org/
        pause
    )
)
