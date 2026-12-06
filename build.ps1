# Packs plugins/heliotrop into build/heliotrop-<version>.zip, plugin files at the zip root.
# Takes git-tracked and untracked-but-not-ignored files from the working tree.
# Entries use forward slashes and a fixed timestamp, so unchanged content gives an identical zip.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression

$root = $PSScriptRoot
$pluginDir = 'plugins/heliotrop'
$version = (Get-Content -Raw (Join-Path $root "$pluginDir/.claude-plugin/plugin.json") | ConvertFrom-Json).version
$outDir = Join-Path $root 'build'
$outFile = Join-Path $outDir "heliotrop-$version.zip"

$files = git -C $root ls-files --cached --others --exclude-standard -- $pluginDir | Sort-Object
if ($LASTEXITCODE -ne 0) { throw "git ls-files failed" }
# The index can list files already deleted on disk but not yet staged; skip them.
$files = @($files | Where-Object { Test-Path -LiteralPath (Join-Path $root $_) -PathType Leaf })
if (-not $files) { throw "No files found under $pluginDir" }

New-Item -ItemType Directory -Force $outDir | Out-Null

# Write to a temporary file and move it into place only when complete, so a failure leaves no partial zip.
$tmpFile = "$outFile.partial"
$stamp = [DateTimeOffset]::new(2026, 1, 1, 0, 0, 0, [TimeSpan]::Zero)
try {
    $stream = [IO.File]::Open($tmpFile, [IO.FileMode]::Create)
    try {
        $zip = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Create)
        try {
            foreach ($file in $files) {
                $entry = $zip.CreateEntry($file.Substring($pluginDir.Length + 1), [IO.Compression.CompressionLevel]::Optimal)
                $entry.LastWriteTime = $stamp
                $bytes = [IO.File]::ReadAllBytes((Join-Path $root $file))
                $out = $entry.Open()
                try { $out.Write($bytes, 0, $bytes.Length) } finally { $out.Dispose() }
            }
        } finally {
            $zip.Dispose()
        }
    } finally {
        $stream.Dispose()
    }
    Get-ChildItem $outDir -Filter 'heliotrop-*.zip' | Remove-Item
    Move-Item -LiteralPath $tmpFile -Destination $outFile
} catch {
    Remove-Item -LiteralPath $tmpFile -Force -ErrorAction SilentlyContinue
    throw
}

Write-Host "Built $outFile ($($files.Count) files)"
