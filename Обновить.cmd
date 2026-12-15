@echo off
cd /d "%~dp0"
py -X utf8 oxygen.py --open
if errorlevel 1 pause
