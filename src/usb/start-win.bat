@echo off
title AiUsb
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0aiusb\launch.ps1"
