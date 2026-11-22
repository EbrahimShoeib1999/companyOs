# Mission 10 — verify GET /workflows/provider-capabilities returns the evidence-backed
# matrix, contains NO key material, and reflects the real free-tier/Flow blockers.
$ErrorActionPreference = 'Stop'
$root = 'c:\Users\ibrah\Downloads\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6'

$login = Invoke-RestMethod -Uri 'http://127.0.0.1:4000/api/v1/auth/login' -Method Post -ContentType 'application/json' -Body (@{ email = 'ceo@ofuq.dev'; password = 'Demo#2026' } | ConvertTo-Json)
$token = $login.data.token; if (-not $token) { $token = $login.data.accessToken }
$h = @{ Authorization = "Bearer $token" }

$res = Invoke-RestMethod -Uri 'http://127.0.0.1:4000/api/v1/workflows/provider-capabilities' -Headers $h
Write-Host ('HTTP ok, capabilities=' + $res.data.Count)
foreach ($c in $res.data) {
  Write-Host ('---')
  Write-Host ('id=' + $c.id + ' kind=' + $c.kind + ' verdict=' + $c.verdict + ' retryable=' + $c.retryable + ' humanInteraction=' + $c.humanInteraction)
  Write-Host ('model=' + $c.model)
  Write-Host ('evidence=' + $c.evidence)
  if ($c.retryAfter) { Write-Host ('retryAfter=' + $c.retryAfter) }
  if ($c.humanAction) { Write-Host ('humanAction.where=' + $c.humanAction.where) }
}

# Secret-leak guard: no Gemini API key shapes anywhere in the serialized response.
$json = ($res | ConvertTo-Json -Depth 10)
if ($json -match 'AIza[0-9A-Za-z_\-]{20,}' -or $json -match 'AQ\.[0-9A-Za-z_\-]{10,}') {
  Write-Host 'SECRET_LEAK_DETECTED'
  exit 1
} else {
  Write-Host 'NO_SECRETS_PRESENT: clean'
}
