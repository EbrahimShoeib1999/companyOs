# Resilience proof: submit command, test duplicate submission, test process-restart recovery.
$ErrorActionPreference = 'Stop'
$root = 'c:\Users\ibrah\Downloads\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6'
Start-Sleep -Seconds 8
$login = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:4000/api/v1/auth/login -ContentType 'application/json' -Body (@{ email = 'ceo@ofuq.dev'; password = 'Demo#2026' } | ConvertTo-Json)
$tok = $login.data.token; if (-not $tok) { $tok = $login.data.accessToken }
Set-Content -Path "$root\scratch\ceo-token.txt" -Value $tok -Encoding ascii
$H = @{ Authorization = "Bearer $tok" }
$idk = 'ceo-cmd-proof-001'
$body = @{ prompt = 'Prepare a two-week marketing campaign for Code Zone Plus targeting Egypt and the Gulf. Research the audience, develop the strategy, create the content, generate the required creative assets, review everything, and prepare it for my approval.' } | ConvertTo-Json

Write-Host '=== 1. Submit command (with idempotency key) ==='
$sw = [Diagnostics.Stopwatch]::StartNew()
$res = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:4000/api/v1/workflows/plan-and-execute -Headers ($H + @{ 'X-Idempotency-Key' = $idk }) -ContentType 'application/json' -Body $body
$sw.Stop()
$runId = $res.data.workflowRun.id
Write-Host "run=$runId duplicate=$($res.data.isDuplicate) execution=$($res.data.execution) planner=$($res.data.plan.source) http=$([math]::Round($sw.Elapsed.TotalSeconds,1))s"

Write-Host '=== 2. Duplicate submission (same idempotency key) ==='
$res2 = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:4000/api/v1/workflows/plan-and-execute -Headers ($H + @{ 'X-Idempotency-Key' = $idk }) -ContentType 'application/json' -Body $body
Write-Host "run2=$($res2.data.workflowRun.id) duplicate=$($res2.data.isDuplicate) sameRun=$($res2.data.workflowRun.id -eq $runId)"

Write-Host '=== 3. Wait 15s (tasks start), then KILL API mid-run ==='
Start-Sleep -Seconds 15
Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Write-Host "killing api pid $_"; Stop-Process -Id $_ -Force }
Start-Sleep -Seconds 3

Write-Host '=== 4. Restart API; scheduler must recover leases and continue ==='
Push-Location "$root\services\companyos-api"
Start-Process node -ArgumentList 'dist/main.js' -RedirectStandardOutput "$root\scratch\api-restart.log" -RedirectStandardError "$root\scratch\api-restart.err.log" -NoNewWindow
Pop-Location
Start-Sleep -Seconds 10

Write-Host '=== 5. Poll run until terminal (max 12 min) ==='
$deadline = (Get-Date).AddMinutes(12)
$lastState = ''
while ((Get-Date) -lt $deadline) {
  try {
    $r = Invoke-RestMethod -Uri "http://127.0.0.1:4000/api/v1/workflows/runs/$runId" -Headers @{ Authorization = "Bearer $tok" }
    $d = $r.data
    $state = ($d.tasks | ForEach-Object { "$($_.taskKey)=$($_.status)/r$($_.retryCount)" }) -join ' '
    if ($state -ne $lastState) { Write-Host "[$((Get-Date).ToString('HH:mm:ss'))] RUN=$($d.status) :: $state"; $lastState = $state }
    if ($d.status -notin @('RUNNING', 'PAUSED')) { Write-Host "TERMINAL: $($d.status)"; break }
  } catch { Write-Host "poll error: $($_.Exception.Message)" }
  Start-Sleep -Seconds 10
}
$d | ConvertTo-Json -Depth 6 | Out-File -Encoding utf8 "$root\scratch\proof-run-final.json"
Write-Host "artifacts=$(@($d.artifacts).Count) approvals=$(@($d.approvals).Count)"
