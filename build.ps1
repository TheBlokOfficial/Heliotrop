# Stage both exports together, then publish the verified pair and local marketplace.
param([string]$OutputDir = (Join-Path $PSScriptRoot 'build'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression

function Write-VerifiedArchive([string]$source, [string]$destination) {
    $paths = [string[]][IO.Directory]::GetFiles($source, '*', 'AllDirectories')
    [Array]::Sort($paths, [StringComparer]::Ordinal)
    if (!$paths.Count) { throw "No files in $source" }
    $stamp = [DateTimeOffset]::new(2026, 1, 1, 0, 0, 0, [TimeSpan]::Zero)
    $stream = [IO.File]::Open($destination, 'CreateNew', 'ReadWrite', 'None')
    try {
        $zip = [IO.Compression.ZipArchive]::new($stream, 'Create', $true)
        try {
            foreach ($path in $paths) {
                $name = $path.Substring($source.Length + 1).Replace('\', '/')
                $entry = $zip.CreateEntry($name, [IO.Compression.CompressionLevel]::Optimal)
                $entry.LastWriteTime = $stamp
                $out = $entry.Open()
                try {
                    $bytes = [IO.File]::ReadAllBytes($path)
                    $out.Write($bytes, 0, $bytes.Length)
                }
                finally { $out.Dispose() }
            }
        } finally { $zip.Dispose() }

        $stream.Position = 0
        $zip = [IO.Compression.ZipArchive]::new($stream, 'Read', $true)
        $sha = [Security.Cryptography.SHA256]::Create()
        try {
            if ($zip.Entries.Count -ne $paths.Count) { throw "Incomplete ZIP: $destination" }
            foreach ($path in $paths) {
                $name = $path.Substring($source.Length + 1).Replace('\', '/')
                $reader = $zip.GetEntry($name).Open()
                try { $hash = [Convert]::ToBase64String($sha.ComputeHash($reader)) }
                finally { $reader.Dispose() }
                $expected = [Convert]::ToBase64String($sha.ComputeHash([IO.File]::ReadAllBytes($path)))
                if ($hash -cne $expected) { throw "ZIP mismatch: $name" }
            }
        } finally {
            $sha.Dispose()
            $zip.Dispose()
        }
    } finally { $stream.Dispose() }
}

# Keep staging on the target volume. Only directories created by this invocation may be cleaned up.
$target = [IO.Directory]::CreateDirectory($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDir)).FullName
$stage = Join-Path $target ('.heliotrop-' + [IO.Path]::GetRandomFileName())
$lock = [IO.FileStream]::new((Join-Path $target '.heliotrop.lock'), [IO.FileMode]::CreateNew,
    [IO.FileAccess]::Write, [IO.FileShare]::None, 1, [IO.FileOptions]::DeleteOnClose)
$cleanup = $false
try {
    $null = New-Item -ItemType Directory -Path $stage
    $cleanup = $true
    & node (Join-Path $PSScriptRoot 'scripts/stage.js') $stage
    if ($LASTEXITCODE -ne 0) { throw "Failed to stage exports" }
    $version = (Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $stage 'claude/.claude-plugin/plugin.json') | ConvertFrom-Json).version
    $claude = "heliotrop-Claude-$version.zip"
    $codex = "heliotrop-ChatGPT-$version.zip"
    Write-VerifiedArchive (Join-Path $stage 'claude') (Join-Path $stage $claude)
    Write-VerifiedArchive (Join-Path $stage 'codex') (Join-Path $stage $codex)

    # Move only these exact outputs, preserving all other releases. Reverse every completed
    # move on failure, including when a destination is locked by another application.
    $moves = [Collections.Stack]::new()
    try {
        foreach ($name in @($claude, $codex, 'codex')) {
            $dest = Join-Path $target $name
            $new = Join-Path $stage $name
            $old = Join-Path $stage "old-$name"
            $kind = if ($name -eq 'codex') { [IO.Directory] } else { [IO.File] }
            if ($kind::Exists($dest)) {
                $kind::Move($dest, $old)
                $moves.Push(@($kind, $old, $dest))
            }
            $kind::Move($new, $dest)
            $moves.Push(@($kind, $dest, $new))
        }
    } catch {
        foreach ($move in $moves) {
            $kind, $from, $to = $move
            try { $kind::Move($from, $to) }
            catch {
                $cleanup = $false
                Write-Warning "Rollback failed for $from -> $to. Saved backups in $stage. $_"
            }
        }
        throw
    }
    Write-Host "Built $claude, $codex and codex/ in $target"
} finally {
    try {
        if ($cleanup -and [IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($stage)) -eq $target.TrimEnd('\','/')) {
            Remove-Item -LiteralPath $stage -Recurse -Force
        }
    } finally { $lock.Dispose() }
}
