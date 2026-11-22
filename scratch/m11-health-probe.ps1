$ErrorActionPreference = 'Stop'
$base = 'http://127.0.0.1:4000/api/v1'
$login = Invoke-RestMethod -Uri "$base/auth/login" -Method Post -ContentType 'application/json' -Body (@{ email='ceo@ofuq.dev'; password='Demo#2026' } | ConvertTo-Json)
$tok = $login.data.token; if (-not $tok) { $tok = $login.token }
$hdr = @{ Authorization = "Bearer $tok" }
Write-Output '=== LIVE HEALTH PROBE (ai-team/health) ==='
try {
  $h = Invoke-RestMethod -Uri "$base/ai-team/health" -Method Get -Headers $hdr
  Write-Output ($h | ConvertTo-Json -Depth 6)
} catch {
  Write-Output ("HEALTH_ERROR " + $_.Exception.Message)
}
