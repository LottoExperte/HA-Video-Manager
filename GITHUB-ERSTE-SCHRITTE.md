# Hoffmann Medien-Manager – GitHub-Update V1.0.6

Die nächste Version nach **V1.0.5** vereint die bisherigen Video-Funktionen und eine neue Musikbibliothek. Es ist ein **vollständiges Repository-Update** für `LottoExperte/HA-Video-Manager`; die bisherige Domain `hoffmann_video_ha` und der Seitenpfad `/hoffmann-video` bleiben bestehen.

## Neu in V1.0.6

- Tabs **🎬 Videos** und **♫ Musik**.
- Musikordner rekursiv über eine zusätzliche Home-Assistant-Samba-Medienfreigabe einlesen.
- Vorhandene **`.music.json`-Zusatzdateien** aus dem PC-Musik-Manager lesen: Interpret, Titel, Album, Jahr, Genre, BPM, Tanzart und 1–5-Sterne-Bewertung.
- Suche und Filter, Musikplayer, Zufallstitel und Wiedergabereihenfolge.
- Gemeinsame Home-Assistant-Playlists mit Erstellen/Umbenennen/Löschen/Hinzufügen/Entfernen/Umsortieren.
- Zusätzlicher **Dashboard-Zurück-Link** für Kiosk-Anzeigen.

Keine Bilddateien, keine neue KI-Anbindung und keine separaten Benutzerkonten. Die vorhandenen Videofunktionen einschließlich Filmbewertungen, NFO, Laufzeitfilter und Zufallsfilm bleiben erhalten.

## Update veröffentlichen

1. **Vor dem Update eine Kopie des bisherigen Repositorys sichern.** ZIP entpacken und **dessen Inhalt** in `C:\Users\Administrator\source\repos\HA-Video-Manager` kopieren (Dateien überschreiben).
2. Im Repository starten:

   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\UPDATE-GITHUB-v1.0.6.ps1"
   ```

3. Auf https://github.com/LottoExperte/HA-Video-Manager/releases/new das Tag **`v1.0.6`** wählen und als normales Release veröffentlichen.
4. Home Assistant → Marketplace: Update installieren. **Home Assistant neu starten**, Browser gegebenenfalls mit Strg+Umschalt+R neu laden.
5. In der Home-Assistant-Konfiguration `music_root` für die **tatsächlich eingebundene** Musikfreigabe ergänzen (siehe README), erneut HA starten und den Musik-Tab öffnen. **„Musik neu einlesen“** übernimmt später neue `.music.json`-Dateien.

**ACHTUNG:** Musikpfad nicht raten. Falls unbekannt, den Musik-Tab zunächst ohne `music_root` installieren; die Videos bleiben funktionsfähig. Auf `/media` bitte den tatsächlichen Mount der HA-Medienfreigabe prüfen.

## Kiosk

Schaltfläche mit `tap_action: {action: navigate, navigation_path: /hoffmann-video}` auf deinem Dashboard einfügen. Für direkten Musikstart: `/hoffmann-video?tab=musik`. Im Panel erscheint ein Zurück-zum-Dashboard-Link.

**Hinweis:** Die bereits existierenden Musik-Manager-Playlists sind nicht automatisch in Home Assistant vorhanden, da sie bislang lokal in IndexedDB liegen. Die neuen Playlists werden zentral gespeichert.
