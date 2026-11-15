$env:JAVA_HOME = "C:\Program Files\Java\jdk-24"
$env:Path = "C:\Program Files\Java\jdk-24\bin;" + $env:Path
Set-Location $PSScriptRoot
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host " Dang khoi dong EzTicket Backend tren Java 24 (Port 8080)..." -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
.\mvnw.cmd spring-boot:run

