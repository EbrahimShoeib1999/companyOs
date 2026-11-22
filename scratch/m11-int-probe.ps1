$ErrorActionPreference = 'Stop'
$base = 'http://127.0.0.1:4000/api/v1'
$login = Invoke-RestMethod -Uri "$base/auth/login" -Method Post -ContentType 'application/json' -Body (@{ email='ceo@ofuq.dev'; password='Demo#2026' } | ConvertTo-Json)
$tok = $login.data.token
if (-not $tok) { $tok = $login.token }
$hdr = @{ Authorization = "Bearer $tok" }
$resp = Invoke-RestMethod -Uri "$base/workflows/integrations" -Method Get -Headers $hdr
$json = $resp | ConvertTo-Json -Depth 8
Write-Output '=== INTEGRATIONS PAYLOAD ==='
Write-Output $json
# secret-leak guard: ensure the live gemini key never appears
$key = 'AQ.Ab8RN6LPSD2aZZEHtDeV9iTHIEwz'
if ($json -match [regex]::Escape($key)) { Write-Output 'SECRET_LEAK_DETECTED' } else { Write-Output 'NO_SECRETS_PRESENT' }
