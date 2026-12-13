@echo off
title Remove Zivanta backup schedule
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Remove-ZivantaBackup.ps1"
