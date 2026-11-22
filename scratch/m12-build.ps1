# Mission 12 build: release engine lock -> regenerate client -> db push (non-destructive) -> tsc
$ErrorActionPreference = 'Continue'
$root = 'c:\Users\ibrah\Downloads\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6'
$apiDir = Join-Path $root 'services\companyos-api'

# 1) stop API so it releases query_engine-windows.dll (avoids EPERM on generate)
$conn = Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($conn) { Stop-Process -Id $conn.OwningProcess -Force; Start-Sleep 2; Write-Host "killed API pid=$($conn.OwningProcess)" }
else { Write-Host 'no listener on 4000' }

Set-Location $root
Write-Host '=== prisma generate ==='
pnpm exec prisma generate
Write-Host ("GEN_EXIT=" + $LASTEXITCODE)

Write-Host '=== prisma db push (non-destructive) ==='
pnpm exec prisma db push --skip-generate
Write-Host ("PUSH_EXIT=" + $LASTEXITCODE)

Set-Location $apiDir
Write-Host '=== tsc build (api) ==='
pnpm exec tsc -p tsconfig.json
Write-Host ("TSC_EXIT=" + $LASTEXITCODE)
