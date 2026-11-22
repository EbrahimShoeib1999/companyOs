$ErrorActionPreference = 'Stop'
$base = 'http://127.0.0.1:4000/api/v1'
$secret = 'AQ.Ab8RN6LPSD2aZZEHtDeV9iTHIEwz'
function Login($em, $pw) {
  $l = Invoke-RestMethod -Uri "$base/auth/login" -Method Post -ContentType 'application/json' -Body (@{ email=$em; password=$pw } | ConvertTo-Json)
  $t = $l.data.token; if (-not $t) { $t = $l.token }
  return @{ Authorization = "Bearer $t" }
}
$pass = 0; $fail = 0
function Check($name, $cond) { if ($cond) { Write-Host "PASS: $name"; $script:pass++ } else { Write-Host "FAIL: $name"; $script:fail++ } }

$ceo = Login 'ceo@ofuq.dev' 'Demo#2026'

Write-Host "`n== 1. GET enriched integrations =="
$g = Invoke-RestMethod -Uri "$base/workflows/integrations" -Method Get -Headers $ceo
$items = $g.data.items
Check 'catalog returned 7 items' ($items.Count -eq 7)
$ai = $items | Where-Object { $_.key -eq 'AI_PROVIDER' }
Check 'AI_PROVIDER catalog testMode=live' ($ai.catalog.testMode -eq 'live')
Check 'AI_PROVIDER credentials allPresent' ($ai.credentialStatus.allPresent -eq $true)
$email = $items | Where-Object { $_.key -eq 'EMAIL' }
Check 'EMAIL missingEnv includes SMTP_HOST' ($email.credentialStatus.missing -contains 'SMTP_HOST')
Check 'EMAIL officialSetupUrl present' ([string]$email.catalog.officialSetupUrl -match '^https://')
Check 'EMAIL not marked connected' ($email.status -ne 'CONNECTED')

Write-Host "`n== 2. REAL live test AI_PROVIDER =="
$t1 = Invoke-RestMethod -Uri "$base/workflows/integrations/AI_PROVIDER/test" -Method Post -Headers $ceo
$d1 = $t1.data
Write-Host ("AI_PROVIDER testStatus=$($d1.testStatus) status=$($d1.status) latency=$($d1.latencyMs)ms")
Check 'AI_PROVIDER live probe returned a real verdict' (@('HEALTHY','FAILED','BLOCKED') -contains $d1.testStatus)
Check 'AI_PROVIDER latency measured (>0 only if HEALTHY)' (-not ($d1.testStatus -eq 'HEALTHY') -or $d1.latencyMs -gt 0)
Check 'AI_PROVIDER connected iff healthy' (-not ($d1.testStatus -eq 'HEALTHY') -or $d1.status -eq 'CONNECTED')

Write-Host "`n== 3. Honest test EMAIL (no creds) =="
$t2 = Invoke-RestMethod -Uri "$base/workflows/integrations/EMAIL/test" -Method Post -Headers $ceo
$d2 = $t2.data
Write-Host ("EMAIL testStatus=$($d2.testStatus) status=$($d2.status)")
Check 'EMAIL test honestly UNCONFIGURED' ($d2.testStatus -eq 'UNCONFIGURED')
Check 'EMAIL never faked CONNECTED' ($d2.status -ne 'CONNECTED')
Check 'EMAIL lists missing env' ($d2.missingEnv -contains 'SMTP_PASS')

Write-Host "`n== 4. PATCH non-secret config + reject secret field =="
$body = @{ fromAddress='ops@ofuq.dev'; provider='sendgrid'; apiKey='SHOULD_BE_IGNORED'; notes='test config' } | ConvertTo-Json
$p = Invoke-RestMethod -Uri "$base/workflows/integrations/EMAIL" -Method Patch -ContentType 'application/json' -Headers $ceo -Body $body
$cfg = $p.data.config
Write-Host ("config keys: " + (($cfg.PSObject.Properties.Name) -join ','))
Check 'fromAddress persisted' ($cfg.fromAddress -eq 'ops@ofuq.dev')
Check 'secret-looking apiKey NOT persisted' (-not ($cfg.PSObject.Properties.Name -contains 'apiKey'))
Check 'status unchanged by config save' ($p.data.status -eq 'DISCONNECTED')

Write-Host "`n== 5. Reload persistence (re-GET) =="
$g2 = Invoke-RestMethod -Uri "$base/workflows/integrations" -Method Get -Headers $ceo
$e2 = $g2.data.items | Where-Object { $_.key -eq 'EMAIL' }
Check 'EMAIL config persisted after reload' ($e2.config.fromAddress -eq 'ops@ofuq.dev')
Check 'EMAIL lastTestStatus persisted UNCONFIGURED' ($e2.lastTestStatus -eq 'UNCONFIGURED')
Check 'EMAIL lastCheckedAt set by real test' ([string]$e2.lastCheckedAt -ne '')

Write-Host "`n== 6. Permission: SUPPORT role cannot test =="
$support = Login 'support@ofuq.dev' 'Demo#2026'
$denied = $false
try { Invoke-RestMethod -Uri "$base/workflows/integrations/AI_PROVIDER/test" -Method Post -Headers $support | Out-Null }
catch { if ($_.Exception.Response.StatusCode.value__ -eq 403) { $denied = $true } }
Check 'SUPPORT test request refused 403' $denied

Write-Host "`n== 7. Secret guard across all payloads =="
$all = ($g | ConvertTo-Json -Depth 10) + ($t1 | ConvertTo-Json -Depth 10) + ($t2 | ConvertTo-Json -Depth 10) + ($p | ConvertTo-Json -Depth 10) + ($g2 | ConvertTo-Json -Depth 10)
Check 'no gemini key leaked in any response' (-not ($all -match [regex]::Escape($secret)))
Check 'SHOULD_BE_IGNORED not present' (-not ($all -match 'SHOULD_BE_IGNORED'))

Write-Host "`n==== PASS=$pass FAIL=$fail ===="
if ($fail -gt 0) { exit 1 }
