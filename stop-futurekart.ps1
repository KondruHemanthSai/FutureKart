# Stop all locally running FutureKart services by port
$ports = @(8080, 8081, 8082, 8083, 8084, 8085, 8761, 5002, 3306)
foreach ($port in $ports) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        if ($c.OwningProcess -gt 0) {
            Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
            Write-Host "Stopped PID $($c.OwningProcess) on port $port"
        }
    }
}
Write-Host "All FutureKart services stopped." -ForegroundColor Yellow
