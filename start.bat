@echo off
chcp 65001 >nul
echo ==========================================
echo    VoiceMap AI 서버 시작
echo ==========================================
echo.

notepad "%~dp0.env"
echo.
echo .env 파일에 API 키를 입력하고 메모장을 저장/닫으세요.
echo 준비되면 아무 키나 누르세요...
pause >nul

for /f "tokens=1,* delims==" %%a in (.env) do (
  if "%%a"=="GEMINI_API_KEY" set GEMINI_API_KEY=%%b
)

if "%GEMINI_API_KEY%"=="" (
  echo API 키가 입력되지 않았습니다.
  pause
  exit /b 1
)
if "%GEMINI_API_KEY%"=="여기에_API키를_붙여넣으세요" (
  echo API 키를 실제 키로 변경해주세요.
  pause
  exit /b 1
)

echo.
echo 서버를 시작합니다...
echo 브라우저에서 http://localhost:3000/map.html 을 열어주세요.
echo 종료하려면 Ctrl+C 를 누르세요.
echo.

node server.js
pause
