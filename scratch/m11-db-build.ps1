$ErrorActionPreference = 'Continue'
$env:DATABASE_URL = 'postgresql://postgres:root@127.0.0.1:5432/companyos?schema=public'
Set-Location 'c:\Users\ibrah\Downloads\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6'

Write-Output '=== prisma generate ==='
pnpm exec prisma generate
Write-Output "GENERATE_EXIT=$LASTEXITCODE"

Write-Output '=== prisma db push (nullable columns only, no data loss) ==='
pnpm exec prisma db push
Write-Output "DBPUSH_EXIT=$LASTEXITCODE"

Write-Output '=== tsc build (api) ==='
Set-Location 'c:\Users\ibrah\Downloads\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6\services\companyos-api'
pnpm exec tsc -p tsconfig.json
Write-Output "TSC_EXIT=$LASTEXITCODE"
