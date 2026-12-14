@echo off
setlocal
set BASE_DIR=%~dp0
where mvn >nul 2>nul
if %ERRORLEVEL% equ 0 (
  mvn %*
  exit /b %ERRORLEVEL%
)
java -Dmaven.multiModuleProjectDirectory="%BASE_DIR%" -jar "%BASE_DIR%.mvn\wrapper\maven-wrapper.jar" %*
