$ErrorActionPreference = 'Stop'
$root = 'c:\Users\ibrah\Downloads\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6'
foreach ($f in @('services\companyos-api\.env', '.env')) {
  $p = Join-Path $root $f
  if (Test-Path $p) {
    Write-Host "--- $f (names only; empty value = unset) ---"
    Get-Content $p | ForEach-Object {
      if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
        $name = $Matches[1]; $val = $Matches[2]
        $state = if ($val.Trim().Length -gt 0) { '<set>' } else { '<empty>' }
        Write-Host ("  {0}={1}" -f $name, $state)
      }
    }
  } else { Write-Host "--- $f NOT PRESENT ---" }
}
