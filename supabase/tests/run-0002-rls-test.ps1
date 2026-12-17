$ErrorActionPreference = 'Stop'

$sqlPath = Join-Path $PSScriptRoot '0002_rls_test.sql'
$outputPath = Join-Path $PSScriptRoot '0002_rls_test_output.txt'

if (-not (Test-Path $sqlPath)) {
    throw "Test file not found: $sqlPath"
}

$container = docker ps --filter "name=supabase_db_" --format "{{.Names}}" | Select-Object -First 1
if (-not $container) {
    throw "Local Supabase database container not found. Run: npx supabase start"
}

Write-Host "Running RLS test on container: $container"
Write-Host "SQL file: $sqlPath"
Write-Host "Output file: $outputPath"
Write-Host ""

$sql = Get-Content -Path $sqlPath -Raw

$output = $sql | docker exec -i $container psql -U postgres -d postgres -P pager=off -v ON_ERROR_STOP=1 2>&1
$output | Tee-Object -FilePath $outputPath

if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "The test command failed. Read the output above."
    exit $LASTEXITCODE
}

Write-Host ""
Write-Host "Done. Open this file to review the result:"
Write-Host $outputPath
