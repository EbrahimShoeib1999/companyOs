Set-Location 'c:\Users\ibrah\Downloads\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6'
npx tsc --noEmit -p tsconfig.frontend-check.json
Write-Host ("FRONTEND_TSC_EXIT=" + $LASTEXITCODE)
