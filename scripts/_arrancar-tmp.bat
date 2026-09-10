@echo off
cd /d "C:\Users\kytia\Desktop\proyecto stock\backend"
set NODE_ENV=production
"C:\Program Files\nodejs\node.exe" server.js >> "C:\Users\kytia\Desktop\proyecto stock\scripts\servidor.log" 2>&1
