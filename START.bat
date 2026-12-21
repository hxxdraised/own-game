@echo off
title Svoya Igra - Launcher
cd /d "%~dp0"

rem ===== Node.js: portable runtime\node.exe first, then system node =====
set "NODE_EXE="
if exist "runtime\node.exe" (
    set "NODE_EXE=runtime\node.exe"
) else (
    where node >nul 2>nul && set "NODE_EXE=node"
)

if not defined NODE_EXE (
    echo [ERROR] Node.js not found: no runtime\node.exe and node is not installed.
    echo Fix: copy the runtime\ folder from the developer PC ^(
    echo       run scripts\copy-node-runtime.ps1^) or install Node.js from https://nodejs.org
    pause
    exit /b 1
)

if not exist "server-dist\index.cjs" (
    echo [ERROR] Server build not found: server-dist\index.cjs
    echo Run on the developer PC: npm run build
    pause
    exit /b 1
)

if not exist "dist\index.html" (
    echo [ERROR] Client build not found: dist\index.html
    echo Run on the developer PC: npm run build
    pause
    exit /b 1
)

rem Server console: separate window, UTF-8 codepage for Russian output.
rem chcp lives in the in-memory command (not in this file) - the cmd
rem batch parser bug with mid-file chcp cannot trigger here.
start "Svoya Igra - Server" cmd /k "chcp 65001 >nul && %NODE_EXE% server-dist\index.cjs --open"
