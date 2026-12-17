# Start all FutureKart Microservices (requires MySQL on 127.0.0.1:3306)
$root = Split-Path -Parent $PSScriptRoot
$java = "$env:LOCALAPPDATA\Programs\jdk-21\bin\java.exe"
if (-not (Test-Path $java)) { $java = "java" }

Write-Host "Starting Eureka Server (8761)..."
Start-Process $java -ArgumentList "-Xmx256m","-jar","$PSScriptRoot\eureka-server\target\eureka-server-1.0.0.jar","--spring.profiles.active=dev" -WindowStyle Minimized
Start-Sleep -Seconds 6

Write-Host "Starting ML Forecast Microservice (5002)..."
Start-Process "$PSScriptRoot\ml-service\venv\Scripts\python.exe" -ArgumentList "$PSScriptRoot\ml-service\app.py" -WindowStyle Minimized

foreach ($svc in @("auth-service","inventory-service","order-service","analytics-service","api-gateway")) {
    Write-Host "Starting $svc..."
    Start-Process $java -ArgumentList "-Xmx256m","-jar","$PSScriptRoot\$svc\target\$svc-1.0.0.jar","--spring.profiles.active=dev" -WindowStyle Minimized
}

Write-Host "All microservices launched! API Gateway: http://localhost:8081 | Eureka: http://localhost:8761"
