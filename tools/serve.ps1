param(
    [ValidateRange(1,65535)][int]$Port=8080,
    [string]$PythonPath
)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (!$PythonPath) {
    $blenderFolder=Join-Path $env:ProgramFiles 'Blender Foundation'
    if (Test-Path -LiteralPath $blenderFolder) {
        $PythonPath=Get-ChildItem -LiteralPath $blenderFolder -Recurse -File -Filter python.exe |
            Where-Object { $_.Directory.Name -eq 'bin' } |
            Sort-Object FullName -Descending |
            Select-Object -First 1 -ExpandProperty FullName
    }
}
if (!$PythonPath) {
    $PythonPath=(Get-Command python -ErrorAction SilentlyContinue).Source
}
if (!$PythonPath) {
    throw 'Pass -PythonPath with the path to Python or serve the project with your existing static server.'
}
Write-Host "Steel Fists VR is running at http://127.0.0.1:$Port"
& $PythonPath -m http.server $Port --bind 127.0.0.1 --directory $root

