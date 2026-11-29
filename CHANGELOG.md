# Versionsverlauf

## V1.0.8 – Mix-Fortschritt und nächster Titel (29.11.2026)
- Im Musikplayer ist bei laufender Wiedergabe sichtbar, wie viele Lieder in der Warteschlange sind, welches Lied gerade läuft und wie viele noch folgen.
- Nächsten Titel direkt anzeigen; beim Zufallsmix entspricht die Vorschau der bereits festgelegten zufälligen Reihenfolge.
- Das Ende des Durchlaufs sowie die Einstellungen „Titel wiederholen“ und „Alle wiederholen“ werden korrekt berücksichtigt.
- Keine Änderungen an Dateien, Metadaten, Videos, Katalogen oder Playlists.
- Frontend-Cache-Version und HACS-Manifest auf v1.0.8 aktualisiert.

## V1.0.7 – Einzelner Zufallstitel und Zufallsmix (29.11.2026)
- „Zufallstitel (1 Lied)“ spielt genau einen zufällig ausgewählten Song und stoppt nach dessen Ende.
- Neuer „Zufallsmix“ startet eine zufällig gemischte Titelliste ohne doppelte Einträge innerhalb des Durchlaufs.
- Playlists, manuelle Titelwahl, Filmdaten und zentrale Kataloge bleiben unverändert.
- Warteschlange beim Stopp zuverlässig zurücksetzen; Browser-Cache-Adresse aktualisiert.


## V1.0.6 – Video und Musik (28.11.2026)
- Bestehende Videoansicht unverändert im Tab „Videos“ erhalten.
- Neuer Musik-Tab mit `.music.json`-Metadaten aus dem Hoffmann Musik-Manager.
- Suche/Sortierung, Genre, Interpret, Tanzart, BPM, 1–5-Sterne-Bewertung.
- Musik im Browser mit Play/Pause, Weiter/Zurück, Zufall und Wiederholung.
- Gemeinsame Playlists persistent in Home Assistant, über authentifizierte WebSocket-Verbindung.
- Zusätzlicher optionaler Konfigurationswert `music_root` und eigener Musik-Katalog.
- Dashboard-Rücklink und direkter Musik-Tab für Kiosk-Modus.
- Keine Musikdateien oder Zusatzdateien werden geändert; keine KI integriert.

## V1.0.5 – Laufzeitbereiche
- Videolaufzeiten nach Intervallen wie TVHeadend; Zufallsfilm aus Filtern.

Ältere Versionsdetails stehen weiterhin im GitHub-Verlauf.
