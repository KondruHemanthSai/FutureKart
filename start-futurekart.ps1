# Unified launcher for FutureKart (MySQL + Spring Boot Microservices + ML Service + React Frontend)
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

$java = "$env:LOCALAPPDATA\Programs\jdk-21\bin\java.exe"
if (-not (Test-Path $java)) { $java = "java" }

$mariadb = "$env:LOCALAPPDATA\Programs\mariadb-11.4\bin\mariadbd.exe"
$mariadbData = "$env:LOCALAPPDATA\Programs\mariadb-11.4\data"
if ((Test-Path $mariadb) -and -not (Get-NetTCPConnection -LocalPort 3306 -ErrorAction SilentlyContinue)) {
    Write-Host "Starting local MySQL/MariaDB on port 3306..."
    Start-Process $mariadb -ArgumentList "--datadir=$mariadbData","--port=3306","--bind-address=127.0.0.1","--console" -WindowStyle Hidden
    Start-Sleep -Seconds 3
}

if (-not (Get-NetTCPConnection -LocalPort 8761 -ErrorAction SilentlyContinue)) {
    Write-Host "Starting Eureka Server (8761)..."
    Start-Process $java -ArgumentList "-Xmx256m","-jar","$root\services\eureka-server\target\eureka-server-1.0.0.jar","--spring.profiles.active=dev" -WindowStyle Hidden
    Start-Sleep -Seconds 6
}

if (-not (Get-NetTCPConnection -LocalPort 5002 -ErrorAction SilentlyContinue)) {
    Write-Host "Starting ML Forecast Microservice (5002)..."
    Start-Process "$root\services\ml-service\venv\Scripts\python.exe" -ArgumentList "$root\services\ml-service\app.py" -WindowStyle Hidden
}

$svcPorts = @{
    "auth-service" = 8082
    "inventory-service" = 8083
    "order-service" = 8084
    "analytics-service" = 8085
    "api-gateway" = 8081
}

foreach ($entry in $svcPorts.GetEnumerator()) {
    if (-not (Get-NetTCPConnection -LocalPort $entry.Value -ErrorAction SilentlyContinue)) {
        Write-Host "Starting $($entry.Key) ($($entry.Value))..."
        Start-Process $java -ArgumentList "-Xmx256m","-jar","$root\services\$($entry.Key)\target\$($entry.Key)-1.0.0.jar","--spring.profiles.active=dev" -WindowStyle Hidden
    }
}

if (-not (Get-NetTCPConnection -LocalPort 8080 -ErrorAction SilentlyContinue)) {
    Write-Host "Starting Vite Frontend (8080)..."
    $npm = "$env:LOCALAPPDATA\Programs\nodejs\npm.cmd"
    if (-not (Test-Path $npm)) { $npm = "npm.cmd" }
    Start-Process $npm -ArgumentList "run","dev" -WorkingDirectory $root -WindowStyle Hidden
}

Write-Host "`nFutureKart stack launched!" -ForegroundColor Green
Write-Host "  Frontend:    http://localhost:8080/"
Write-Host "  API Gateway: http://localhost:8081/"
Write-Host "  Eureka:      http://localhost:8761/"
Write-Host "  Demo Login:  demo@futurekart.com / Demo@1234"


