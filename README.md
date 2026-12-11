# Frontlinie 1944 – Mods & Vorschläge

Hier liegen die Community-Mods für **Frontlinie 1944** und die Vorschläge der Spieler.

Die Mods brauchen **Frontlinie 1944 ab v22** (Mod-Format 2: Baukasten-Modelle, Fahrzeug-Spawns, Lenkraketen mit Kamera). Für die Karte **Kuens** (Basen im Norden/Süden) und viele Mod-Objekte auf einer Karte am besten **ab v24** – dort stehen die Start-Fahrzeuge an den richtigen Basen und Mod-Objekte werden zusammengefasst (läuft auch auf schwächeren Rechnern flüssig). Zombie-Karten (`"modes": ["zombie"]`) brauchen **ab v25** – dort gibt es den Zombiemodus; Türen und Barrikaden (`zDoor`, `zBarricade`) **ab v26**.

## Im Spiel

**Hauptmenü → Mods**
- **Galerie:** alle freigegebenen Mods – „Installieren“, dann unter „Meine Mods“ anhaken.
- **Vorschläge:** alle Vorschläge mit Status (neu, in Arbeit, Entwurf, gebaut, abgelehnt) und ein Formular für neue Vorschläge.

Im Mehrspieler gelten die Mods des Hosts; Mitspieler laden sie automatisch.

## Vorschlag machen

Im Spiel unter **Mods → Vorschläge** oder hier über **Issues → New issue → Mod-Vorschlag** (kostenloser GitHub-Account nötig).

## Ablauf

1. Spieler reicht einen Vorschlag ein (Issue mit Label `vorschlag`).
2. Claude liest neue Vorschläge regelmäßig, baut die Mod nach `baukasten/MODDING.md`, prüft sie mit `tools/fl44-mod.js` und öffnet einen **Pull Request** (Label am Vorschlag: `entwurf`).
3. Der Besitzer testet und **merged** den Pull Request → die Mod steht in `index.json` und damit in der Galerie (Label: `gebaut`).
4. Geht etwas nicht, gibt es eine Rückfrage (`rueckfrage`) oder eine Begründung (`abgelehnt`).

## Aufbau

| Pfad | Inhalt |
|---|---|
| `index.json` | Galerie: Liste der freigegebenen Mods (liest das Spiel) |
| `mods/<id>/src/` | Quelldateien einer Mod (`mod.json`, Modelle, Bilder) |
| `mods/<id>/<id>-<version>.zip` | gepackte Mod (lädt das Spiel, Prüfsumme in `index.json`) |
| `baukasten/` | Anleitung, Schema, Referenzlisten aus dem Spiel, Beispiel-Mod |
| `tools/fl44-mod.js` | prüfen und packen: `node tools/fl44-mod.js validate mods/<id>/src` bzw. `pack … --suggestion <nr>` |
| `CLAUDE.md` | Arbeitsanweisung für Claude |

## Labels

`vorschlag` · `in-arbeit` · `entwurf` · `gebaut` · `rueckfrage` · `abgelehnt`
