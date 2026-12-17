$ErrorActionPreference = 'Stop'

$sqlPath = Join-Path $PSScriptRoot '0003_rpc_explain.sql'
$outputPath = Join-Path $PSScriptRoot '0003_rpc_explain_output.txt'

$container = docker ps --filter "name=supabase_db_" --format "{{.Names}}" | Select-Object -First 1
if (-not $container) {
    throw "Local Supabase database container not found. Run: npx supabase start"
}

$sql = Get-Content -Path $sqlPath -Raw
$output = $sql | docker exec -i $container psql -U postgres -d postgres -P pager=off -v ON_ERROR_STOP=1 2>&1
$output | Tee-Object -FilePath $outputPath

if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
