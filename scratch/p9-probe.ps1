# Phase 9 probe: tool/provider status + (optional) E2E command submission
$ErrorActionPreference = 'Stop'
$root = 'c:\Users\ibrah\Downloads\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6'

$login = Invoke-RestMethod -Uri 'http://127.0.0.1:4000/api/v1/auth/login' -Method Post -ContentType 'application/json' -Body (@{ email = 'ceo@ofuq.dev'; password = 'Demo#2026' } | ConvertTo-Json)
$token = $login.data.token
if (-not $token) { $token = $login.data.accessToken }
$token | Out-File -Encoding ascii (Join-Path $root 'scratch\ceo-token.txt')
$h = @{ Authorization = "Bearer $token" }

Write-Host '--- TOOLS ---'
$tools = Invoke-RestMethod -Uri 'http://127.0.0.1:4000/api/v1/workflows/tools' -Headers $h
foreach ($t in $tools.data) {
  Write-Host ("{0,-28} risk={1,-26} configured={2} {3}" -f $t.key, $t.riskCategory, $t.configured, $t.note)
}

if ($args.Count -gt 0 -and $args[0] -eq 'submit') {
  Write-Host '--- SUBMIT CEO COMMAND ---'
  $prompt = 'Prepare a two-week marketing campaign for Code Zone Plus targeting Egypt and the Gulf. Research the audience, develop the strategy, create the content, generate the required creative assets, review everything, and prepare it for my approval.'
  $body = @{ prompt = $prompt } | ConvertTo-Json
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $res = Invoke-RestMethod -Uri 'http://127.0.0.1:4000/api/v1/workflows/plan-and-execute' -Method Post -Headers $h -ContentType 'application/json' -Body $body
  $sw.Stop()
  Write-Host ("submission took {0}s; runId={1} planSource={2} tasks={3}" -f [math]::Round($sw.Elapsed.TotalSeconds,1), $res.data.workflowRun.id, $res.data.plan.source, $res.data.plan.tasks.Count)
  $res.data.workflowRun.id | Out-File -Encoding ascii (Join-Path $root 'scratch\p9-runid.txt')
}
