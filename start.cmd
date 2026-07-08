@echo off
cd /d "C:\apps\threebody"
if not exist logs mkdir logs
set PORT=80
set NODE_ENV=production
npx tsx server/index.ts >> C:\apps\threebody\logs\server.log 2>&1
