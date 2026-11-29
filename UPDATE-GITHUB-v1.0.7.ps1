$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Run-Git([string[]]$gitArgs) {
    & git @gitArgs
    if ($LASTEXITCODE -ne 0) { throw ("Git fehlgeschlagen: git " + ($gitArgs -join ' ')) }
}

$expected = 'https://github.com/LottoExperte/HA-Video-Manager.git'
$origins = @(& git remote get-url origin)
if ($LASTEXITCODE -ne 0 -or $origins.Count -eq 0 -or $origins[0] -ne $expected) {
    throw 'GitHub-Remote origin ist nicht korrekt eingerichtet. Erwartet: https://github.com/LottoExperte/HA-Video-Manager.git'
}
$branches = @(& git branch --show-current)
if ($LASTEXITCODE -ne 0 -or $branches.Count -eq 0 -or $branches[0] -ne 'main') {
    throw 'Bitte zuerst den Git-Branch main auswaehlen.'
}
$manifest = Get-Content -LiteralPath '.\custom_components\hoffmann_video_ha\manifest.json' -Raw | ConvertFrom-Json
if ($manifest.version -ne '1.0.7') { throw "Falsche Versionsnummer: $($manifest.version); erwartet 1.0.7" }
$existingTags = @(& git tag --list 'v1.0.7')
if ($LASTEXITCODE -ne 0) { throw 'Git-Tags nicht lesbar.' }
if ($existingTags -contains 'v1.0.7') { throw 'Das Git-Tag v1.0.7 existiert bereits. Kein weiteres Update gestartet.' }

# Alte Version des Update-Skripts aus dem Repository entfernen;
# andere Benutzerdateien bleiben unberuehrt.
foreach ($old in @('.\UPDATE-GITHUB-v1.0.6.ps1', '.\UPDATE-V1.0.6-ANLEITUNG.txt')) {
    if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Force }
}
Run-Git -gitArgs @('add', '.')
& git diff --cached --quiet
$diffStatus = $LASTEXITCODE
if ($diffStatus -eq 0) { throw 'Keine neuen Dateien erkannt. Bitte ZIP-Inhalt ins Repository entpacken.' }
if ($diffStatus -ne 1) { throw 'Git-Status konnte nicht geprueft werden.' }
Run-Git -gitArgs @('commit', '-m', 'HA Medien-Manager v1.0.7 - Zufallstitel und Zufallsmix')
Run-Git -gitArgs @('push', 'origin', 'main')
Run-Git -gitArgs @('tag', 'v1.0.7')
Run-Git -gitArgs @('push', 'origin', 'v1.0.7')
Write-Host 'v1.0.7 auf GitHub hochgeladen. Bitte auf GitHub ein normales Release v1.0.7 veroeffentlichen.' -ForegroundColor Green
