# Hoffmann Medien-Manager v1.0.8: Git-Commit, v1.0.8-Tag und regulaeres GitHub-Release.
# Im lokalen Repository ausfuehren (ZIP-Dateien vorher in das Repo entpacken).
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Run-Git([string[]]$gitArgs) {
    & git @gitArgs
    if ($LASTEXITCODE -ne 0) { throw ('Git fehlgeschlagen: git ' + ($gitArgs -join ' ')) }
}

$version = '1.0.8'
$tag = 'v1.0.8'
$repo = 'LottoExperte/HA-Video-Manager'
$manifest = Get-Content -LiteralPath '.\custom_components\hoffmann_video_ha\manifest.json' -Raw | ConvertFrom-Json
if ($manifest.version -ne $version) { throw "manifest.json: erwartet $version, gefunden $($manifest.version)" }
$panel = Get-Content -LiteralPath '.\custom_components\hoffmann_video_ha\frontend\panel.js' -Raw
$backend = Get-Content -LiteralPath '.\custom_components\hoffmann_video_ha\__init__.py' -Raw
if (-not $panel.Contains('Version 1.0.8')) { throw 'Im Frontend fehlt die Versionsanzeige 1.0.8.' }
if (-not $backend.Contains('v=1.0.8-mixstatus')) { throw 'Der Frontend-Cacheparameter passt nicht zur Version 1.0.8.' }
if (-not (Test-Path '.\RELEASE-NOTES-v1.0.8.md')) { throw 'Release-Notes fehlen.' }

$origin = (& git remote get-url origin) -join ''
if ($LASTEXITCODE -ne 0 -or $origin -notmatch 'github\.com[:/]LottoExperte/HA-Video-Manager(?:\.git)?$') {
    throw "Falsches Git-Remote: $origin"
}
$branch = (& git branch --show-current) -join ''
if ($branch -ne 'main') { throw "Bitte zuerst Branch main auswaehlen (aktuell: $branch)." }
$existingTag = @(& git tag --list $tag)
if ($existingTag.Count -gt 0) { throw "Der lokale Tag $tag existiert bereits: nicht erneut erzeugen." }
$remoteTag = @(& git ls-remote --tags origin "refs/tags/$tag")
if ($LASTEXITCODE -ne 0) { throw 'Remote-Tags konnten nicht gelesen werden.' }
if ($remoteTag.Count -gt 0) { throw "Der Tag $tag existiert bereits auf GitHub: nicht ueberschreiben." }

# Vorab erkennen, ob ein normales Release automatisch erstellt werden kann.
$gh = Get-Command gh -ErrorAction SilentlyContinue
$releasePossible = $false
if ($gh) {
    & gh auth status --hostname github.com *> $null
    if ($LASTEXITCODE -eq 0) { $releasePossible = $true }
}
if (-not $releasePossible) {
    Write-Warning 'GitHub CLI (gh) ist nicht installiert oder nicht angemeldet.'
    Write-Warning 'Das Skript erstellt dann Commit und Tag. Das regulaere Release muss anschliessend im Browser veroeffentlicht werden.'
}

foreach ($old in @('.\UPDATE-GITHUB-v1.0.7.ps1','.\UPDATE-V1.0.7-ANLEITUNG.txt','.\GITHUB-ERSTE-SCHRITTE.md')) {
    if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Force }
}
Run-Git -gitArgs @('add','-A')
& git diff --cached --quiet
if ($LASTEXITCODE -eq 0) { throw 'Keine Aenderungen erkannt. Bitte zuerst die Dateien aus dem v1.0.8-ZIP ins Repository kopieren.' }
if ($LASTEXITCODE -ne 1) { throw 'Git konnte die Aenderungen nicht pruefen.' }
Run-Git -gitArgs @('commit','-m','Hoffmann Medien-Manager v1.0.8 - Mixanzeige und naechster Titel')
Run-Git -gitArgs @('tag','-a',$tag,'-m','Hoffmann Medien-Manager v1.0.8')
Run-Git -gitArgs @('push','origin','main')
Run-Git -gitArgs @('push','origin',$tag)

if ($releasePossible) {
    & gh release create $tag --repo $repo --verify-tag --title 'Hoffmann Medien-Manager v1.0.8' --notes-file '.\RELEASE-NOTES-v1.0.8.md' --latest
    if ($LASTEXITCODE -ne 0) { throw "Tag wurde hochgeladen, aber das GitHub-Release fehlt. Bitte auf https://github.com/$repo/releases/new manuell das Tag $tag als normales Release veroeffentlichen." }
    Write-Host "FERTIG: normales GitHub-Release $tag angelegt: https://github.com/$repo/releases/tag/$tag" -ForegroundColor Green
} else {
    Write-Warning "NOCH NICHT FERTIG: bitte auf https://github.com/$repo/releases/new das vorhandene Tag $tag waehlen und als normales Release (kein Draft, kein Pre-release) veroeffentlichen."
}
