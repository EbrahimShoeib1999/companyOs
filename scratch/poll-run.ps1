# Poll a workflow run's status + tasks (Company OS)
param([string]$RunId = 'cmvscbgwl0007vy247m11b8wb')
$root = 'c:\Users\ibrah\Downloads\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6'
$tok = Get-Content "$root\scratch\ceo-token.txt"
$run = Invoke-RestMethod -Uri "http://127.0.0.1:4000/api/v1/workflows/runs/$RunId" -Headers @{ Authorization = "Bearer $tok" }
$d = $run.data
"RUN=$($d.status) planVersion=$($d.planVersion) source=$($d.plannerSource)"
"artifacts=$($d.artifacts.Count) approvals=$($d.approvals.Count)"
foreach ($t in $d.tasks) {
  $err = if ($t.error) { ($t.error -replace '\s+', ' ').Substring(0, [Math]::Min(100, ($t.error -replace '\s+', ' ').Length)) } else { '' }
  "{0,-20} tool={1,-22} status={2,-18} retry={3} lat={4}ms art={5} err={6}" -f $t.taskKey, $t.toolKey, $t.status, $t.retryCount, $t.latencyMs, @($t.artifacts).Count, $err
}
$last = $d.steps | Select-Object -Last 8
"--- last events:"
foreach ($s in $last) { "{0} [{1}] {2}: {3}" -f $s.at, $s.status, $s.step, $s.detail }
