@echo off
set "JAVA_HOME=C:\Program Files\Java\jdk-24"
set "PATH=C:\Program Files\Java\jdk-24\bin;%PATH%"
cd /d "%~dp0"
echo ========================================================
echo  Dang khoi dong EzTicket Backend tren Java 24 (Port 8080)...
echo ========================================================
call mvnw.cmd spring-boot:run
pause

