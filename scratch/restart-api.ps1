# Restart the Company OS API with the freshly built dist and verify health.
$ErrorActionPreference = 'Continue'
$root = 'c:\Users\ibrah\Downloads\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6'
$apiDir = Join-Path $root 'services\companyos-api'

$conn = Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($conn) {
  Stop-Process -Id $conn.OwningProcess -Force
  Start-Sleep 2
  Write-Host "killed old API pid=$($conn.OwningProcess)"
} else {
  Write-Host 'no listener on 4000'
}

Start-Process -FilePath 'node' -ArgumentList 'dist/main.js' -WorkingDirectory $apiDir `
  -RedirectStandardOutput (Join-Path $root 'scratch\api-dev.log') `
  -RedirectStandardError (Join-Path $root 'scratch\api-dev.err.log') `
  -WindowStyle Hidden

Start-Sleep 7
try {
  $r = Invoke-WebRequest -Uri 'http://127.0.0.1:4000/api/v1/health' -UseBasicParsing -TimeoutSec 10
  Write-Host "HEALTH $($r.StatusCode)"
} catch {
  Write-Host "DOWN: $($_.Exception.Message)"
  Get-Content (Join-Path $root 'scratch\api-dev.err.log') -Tail 20
}
