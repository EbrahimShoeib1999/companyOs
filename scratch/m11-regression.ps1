$ErrorActionPreference = 'Continue'
Set-Location 'c:\Users\ibrah\Downloads\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6'
$suites = @(
  'test-engine-invariants.cjs',
  'test-security-and-isolation.cjs',
  'test-approval-freshness.cjs',
  'test-artifact-integrity.cjs',
  'm10-hybrid-provider-tests.cjs'
)
foreach ($s in $suites) {
  Write-Host "`n########## $s ##########"
  $out = node "scratch/$s" 2>&1
  $code = $LASTEXITCODE
  $tail = $out | Select-Object -Last 3
  Write-Host ($tail -join "`n")
  Write-Host "EXIT[$s]=$code"
}
