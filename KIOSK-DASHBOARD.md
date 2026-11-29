# Hoffmann Medien-Manager im Home-Assistant-Kiosk-Modus

Die vorhandene Integrationsadresse bleibt `/hoffmann-video`.

Wenn im Kiosk-Modus die Home-Assistant-Seitenleiste versteckt wird,
öffne den Medien-Manager mit einer Schaltflächenkarte auf dem Dashboard.

## Eine Karte für beide Tabs

```yaml
type: button
name: Medien-Manager
icon: mdi:multimedia
tap_action:
  action: navigate
  navigation_path: /hoffmann-video
```

## Zwei Karten für getrennte Einstiege

**Video:**

```yaml
type: button
name: Videos
icon: mdi:filmstrip
tap_action:
  action: navigate
  navigation_path: /hoffmann-video
```

**Musik:**

```yaml
type: button
name: Musik
icon: mdi:music
tap_action:
  action: navigate
  navigation_path: /hoffmann-video?tab=musik
```

Damit bleiben Video- und Musikverzeichnis über den bestehenden Home-Assistant-
Zugang erreichbar, auch wenn der Zugang extern erfolgt. Aufruf über dieselbe
Origin/URL, nicht über eine separate Assekuranzsoftware-Adresse.

Im neuen Panel gibt es zusätzlich die Schaltfläche „⌂ Dashboard“.
Für einen kiosk-spezifischen alternativen Rückweg eventuell die Dashboard-URL
anpassen. Eine eingebettete Lovelace-Karte ist das NICHT – die Schaltfläche
navigiert zur ganzen Medien-Manager-Seite.
