$ErrorActionPreference = 'Continue'
try {
  $r = Invoke-RestMethod -Uri 'http://127.0.0.1:4000/api/v1/health' -TimeoutSec 5
  Write-Host ('API OK: ' + ($r.data | ConvertTo-Json -Compress))
} catch {
  Write-Host 'API DOWN'
}
try {
  $f = Invoke-WebRequest -Uri 'http://127.0.0.1:3000' -UseBasicParsing -TimeoutSec 15
  Write-Host ('FRONTEND HTTP ' + $f.StatusCode)
} catch {
  Write-Host ('FRONTEND DOWN: ' + $_.Exception.Message)
}
