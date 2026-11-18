$ErrorActionPreference = "Stop"

if (-not $env:JAVA_HOME -or -not (Test-Path "$env:JAVA_HOME\bin\java.exe")) {
    $candidates = @(
        "$HOME\.jdks\temurin-21.0.12.1",
        (Get-ChildItem "$HOME\.jdks" -Directory -Filter "*21*" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName),
        (Get-ChildItem "C:\Program Files\Java" -Directory -Filter "*21*" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName)
    )
    foreach ($cand in $candidates) {
        if ($cand -and (Test-Path "$cand\bin\java.exe")) {
            $env:JAVA_HOME = $cand
            break
        }
    }
}

if ($env:JAVA_HOME) {
    $env:Path = "$env:JAVA_HOME\bin;" + $env:Path
}

Set-Location $PSScriptRoot
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host " Dang khoi dong EzTicket Backend (Port 8080)..." -ForegroundColor Cyan
Write-Host " JAVA_HOME: $env:JAVA_HOME" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
.\mvnw.cmd spring-boot:run

