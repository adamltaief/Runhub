@echo off
cd /d C:\runhub

echo Freeing port 5000 and 3000...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5000') do taskkill /f /pid %%a 2>nul
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000') do taskkill /f /pid %%a 2>nul

if not exist frontend\dist (
  echo Building frontend...
  cd frontend
  call npm run build
  cd ..
)

echo Starting backend server (serving frontend + API)...
cd backend
start /B node server.js > server.log 2> server.err

echo RunHub started successfully!
echo Access RunHub at: http://localhost:5000
