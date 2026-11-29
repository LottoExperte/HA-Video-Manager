# Hoffmann Medien-Manager – GitHub-Update V1.0.7

Dieses Update ergänzt die bereits vorhandene Video- und Musikbibliothek aus **V1.0.6** um eine eindeutig getrennte Einzeltitel- und Zufallswiedergabe. Es ist ein **vollständiges Repository-Update** für `LottoExperte/HA-Video-Manager`; die bisherige Domain `hoffmann_video_ha` und der Seitenpfad `/hoffmann-video` bleiben bestehen.

## Neu in V1.0.7

- „Zufallstitel“ spielt **ein einziges Lied** und stoppt danach.
- Neuer Button „Zufallsmix“ spielt die gefilterten Titel zufällig durch.
- Video- und Musikbibliothek, Playlist-Verwaltung und NFO-/Musik-Zusatzdaten bleiben unverändert.

Keine Bilddateien, keine neue KI-Anbindung und keine separaten Benutzerkonten. Die vorhandenen Videofunktionen einschließlich Filmbewertungen, NFO, Laufzeitfilter und Zufallsfilm bleiben erhalten.

## Update veröffentlichen

1. **Vor dem Update eine Kopie des bisherigen Repositorys sichern.** ZIP entpacken und **dessen Inhalt** in `C:\Users\Administrator\source\repos\HA-Video-Manager` kopieren (Dateien überschreiben).
2. Im Repository starten:

   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\UPDATE-GITHUB-v1.0.7.ps1"
   ```

3. Auf https://github.com/LottoExperte/HA-Video-Manager/releases/new das Tag **`v1.0.7`** wählen und als normales Release veröffentlichen.
4. Home Assistant → Marketplace: Update installieren. **Home Assistant neu starten**, Browser gegebenenfalls mit Strg+Umschalt+R neu laden.
5. Im Musik-Tab testen: **„Zufallstitel (1 Lied)“** stoppt nach einem Lied; **„Zufallsmix“** spielt die gefilterte Musikauswahl in zufälliger Reihenfolge. Bestehende Musikpfade und Playlists müssen nicht geändert werden.

**ACHTUNG:** Musikpfad nicht raten. Falls unbekannt, den Musik-Tab zunächst ohne `music_root` installieren; die Videos bleiben funktionsfähig. Auf `/media` bitte den tatsächlichen Mount der HA-Medienfreigabe prüfen.

## Kiosk

Schaltfläche mit `tap_action: {action: navigate, navigation_path: /hoffmann-video}` auf deinem Dashboard einfügen. Für direkten Musikstart: `/hoffmann-video?tab=musik`. Im Panel erscheint ein Zurück-zum-Dashboard-Link.

**Hinweis:** Die bereits existierenden Musik-Manager-Playlists sind nicht automatisch in Home Assistant vorhanden, da sie bislang lokal in IndexedDB liegen. Die neuen Playlists werden zentral gespeichert.
