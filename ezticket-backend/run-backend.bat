@echo off
setlocal enabledelayedexpansion

REM Kiem tra JAVA_HOME co san khong
if defined JAVA_HOME if exist "%JAVA_HOME%\bin\java.exe" goto :found_java

REM Kiem tra JDK Temurin 21 trong thu muc nguoi dung
if exist "%USERPROFILE%\.jdks\temurin-21.0.12.1\bin\java.exe" (
    set "JAVA_HOME=%USERPROFILE%\.jdks\temurin-21.0.12.1"
    goto :found_java
)

REM Kiem tra cac ban JDK 21 khac
for /d %%D in ("%USERPROFILE%\.jdks\*21*") do (
    if exist "%%D\bin\java.exe" (
        set "JAVA_HOME=%%D"
        goto :found_java
    )
)
for /d %%D in ("%ProgramFiles%\Java\*21*") do (
    if exist "%%D\bin\java.exe" (
        set "JAVA_HOME=%%D"
        goto :found_java
    )
)

:found_java
if defined JAVA_HOME (
    set "PATH=%JAVA_HOME%\bin;%PATH%"
)

cd /d "%~dp0"
echo ========================================================
echo  Dang khoi dong EzTicket Backend (Port 8080)...
echo  JAVA_HOME: %JAVA_HOME%
echo ========================================================
call mvnw.cmd spring-boot:run
pause

