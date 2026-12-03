param([string]$OutputDirectory = (Join-Path $PSScriptRoot '..\.local\backups'))
$ErrorActionPreference = 'Stop'
$backupDestination = [System.IO.Path]::GetFullPath($OutputDirectory)
New-Item -ItemType Directory -Path $backupDestination -Force | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$schemaPath = Join-Path $backupDestination "$stamp-schema.sql"
$dataPath = Join-Path $backupDestination "$stamp-data.sql"
supabase db dump --linked --file $schemaPath
if ($LASTEXITCODE -ne 0) { throw 'Falha ao exportar o esquema.' }
supabase db dump --linked --data-only --use-copy --file $dataPath
if ($LASTEXITCODE -ne 0) { throw 'Falha ao exportar os dados.' }
Write-Output "Backup do banco criado em: $backupDestination"
Write-Output 'Copie também os objetos do bucket privado. O dump não inclui arquivos do Storage.'
