# Packs the plugin as committed in HEAD; uncommitted changes are not included.
param([string]$OutputDir = (Join-Path $PSScriptRoot 'build'))
$ErrorActionPreference = 'Stop'

$plugin = 'HEAD:plugins/heliotrop'
$version = (git -C $PSScriptRoot show "$plugin/.claude-plugin/plugin.json" | Out-String | ConvertFrom-Json).version
if (!$version) { throw 'Cannot read the plugin version' }

$dir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDir)
$null = New-Item -ItemType Directory -Force -Path $dir
$zip = Join-Path $dir "heliotrop-Claude-$version.zip"
git -C $PSScriptRoot archive --format=zip -o $zip $plugin
if ($LASTEXITCODE -ne 0) { throw 'git archive failed' }
Write-Host "Built $zip"
