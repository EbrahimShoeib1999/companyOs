# CompanyOS workflow worker — startup script (Windows / PowerShell)
# Builds TypeScript then runs the dedicated scheduler process (no HTTP port).
# Tip: run the API with WORKFLOW_WORKER_ONLY=1 so ONLY this worker advances runs.
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\services\companyos-api"
try {
  pnpm exec tsc -p tsconfig.json
  if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
  node dist/worker.js
} finally {
  Pop-Location
}
