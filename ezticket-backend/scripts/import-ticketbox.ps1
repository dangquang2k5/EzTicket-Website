param(
    [string]$DataFile = (Join-Path $PSScriptRoot '..\..\importDataTicketBox\ticketbox_merged.json'),
    [string]$JavaHome = $env:JAVA_HOME,
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$backendPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$datasetPath = (Resolve-Path -LiteralPath $DataFile).Path
if ($JavaHome) {
    $env:JAVA_HOME = $JavaHome
    $env:Path = "$JavaHome\bin;$env:Path"
}
Push-Location -LiteralPath $backendPath
try {
    if (-not $SkipBuild) {
        & .\mvnw.cmd -B -ntp -DskipTests package
        if ($LASTEXITCODE -ne 0) { throw 'Maven build failed; no data imported.' }
    }
    $jarPath = Join-Path $backendPath 'target\ezticket-backend-0.0.1-SNAPSHOT.jar'
    if (-not (Test-Path -LiteralPath $jarPath)) { throw 'Backend JAR is missing. Run without -SkipBuild.' }
    # application.yaml loads the backend .env; never print or copy its credentials.
    & java -jar $jarPath --server.port=0 --app.seed.enabled=false --spring.jpa.show-sql=false `
        "--app.import.ticketbox-file=$datasetPath"
    if ($LASTEXITCODE -ne 0) { throw 'Import failed. The data transaction has been rolled back; inspect the log.' }
} finally {
    Pop-Location
}
