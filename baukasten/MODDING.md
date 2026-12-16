# Frontlinie 1944 – Mods bauen

Diese Anleitung ist für Menschen **und** für KI-Assistenten (Claude, Antigravity, …) geschrieben.
Alles hier ist verbindlich: Was nicht beschrieben ist, kennt das Spiel nicht.

## 1. Was eine Mod ist

Eine Mod ist eine **ZIP-Datei** mit einer `mod.json` im Hauptordner und beliebigen Unterordnern für Dateien:

```
meine-mod/
  mod.json
  models/wachturm.obj
  models/karabiner.obj
  textures/kiste.png
  maps/insel_hoehe.png
```

Den Ordner als ZIP packen (normales ZIP, „Deflate“ oder „Speichern“). Liegt `mod.json` in einem Unterordner des ZIPs, wird dieser Ordner automatisch als Hauptordner genommen. Maximal 64 MB je ZIP.

Eine Mod kann enthalten:

| Bereich | Was | Wo im Spiel |
|---|---|---|
| `weapons` | neue Waffen auf Basis einer vorhandenen Waffe (eigene Werte, vorhandenes oder eigenes 3D-Modell) | Ausrüstung (Klassen), Bots, Mehrspieler |
| `props` | eigene 3D-Objekte (OBJ) mit Farbe/Textur und Kollision | in Mod-Karten |
| `maps` | Karten: erzeugte Welt + eigene Objekte, optional Höhenbild | „Eigene Karte“ in der Weltauswahl |
| `vehicles` | Fahrzeuge auf Basis eines vorhandenen Bodenfahrzeugs (Werte, Lackierung, Sitze, eigenes Modell) | an den Basen jeder Karte (`spawn`), auf Mod-Karten, per Admin-Panel/Pausenmenü abstellbar |
| `skins` | Uniformfarben je Fraktion, Fahrzeug-Tarnfarben | überall, solange die Mod aktiv ist |

Ohne Dateien geht auch eine einzelne `mod.json` (nur Waffenwerte/Karten ohne eigene Modelle).

## 2. So kommt eine Mod ins Spiel

1. Hauptmenü → **Mods** (oder im Mehrspieler: Admin-Panel → Tab **Mods**).
2. ZIP hineinziehen → Mod anhaken → **Auswahl übernehmen**.
3. **Prüfen** zeigt einen Fehlerbericht. Den Bericht kannst du direkt der KI geben („bitte behebe diese Fehler“).

Mehrspieler: Es gelten **immer die Mods des Hosts**. Mitspieler laden sie beim Beitritt automatisch herunter und steigen erst in die Runde ein, wenn die Mods bei ihnen aktiv sind. Mods lassen sich nur in der Lobby ändern, nicht während einer Runde. Die **Reihenfolge** der aktiven Mods zählt (sie bestimmt die Waffen-Nummern) – der Host gibt sie vor.

**Updates (ab Spielversion 36):** Mods aus der Galerie aktualisieren sich bei jedem Spieler automatisch – beim Start, bei jeder Rückkehr ins Hauptmenü und alle 5 Minuten (nie während einer Runde; ein Host gibt das Update in der Lobby sofort an alle Mitspieler weiter). Dafür in `mod.json` die **`version` erhöhen** (z. B. `"1.0"` → `"1.1"`) und neu packen: Das Spiel lädt die neue ZIP, prüft die Prüfsumme aus `index.json`, hakt sie statt der alten an und löscht die alte. Auf eine ältere Version wird nie zurückgestellt. Die Galerie liest `index.json` aus dem Zweig `main` – ein Update kommt also erst nach dem Merge bei den Spielern an.

## 3. mod.json – Kopf

```json
{
  "format": 2,
  "id": "dominik-panzerpack",
  "name": "Panzerpack",
  "version": "1.0",
  "author": "Dominik",
  "description": "Kurze Beschreibung",
  "weapons": [],
  "vehicles": [],
  "props": [],
  "maps": [],
  "skins": {}
}
```

| Feld | Pflicht | Regel |
|---|---|---|
| `format` | ja | `2` (ab Spielversion 22: Baukasten-Modelle, Fahrzeug-Spawns). Ältere Mods mit `1` laufen weiter. |
| `id` | ja | 2–32 Zeichen, nur `a–z 0–9 _ -`, beginnt mit Buchstabe/Ziffer. **Nicht mehr ändern**, sobald die Mod benutzt wird. |
| `name` | ja | max. 60 Zeichen |
| `version`, `author`, `description` | nein | Text |

Unbekannte Felder werden ignoriert (Hinweis im Prüfbericht).

## 4. Waffen (`weapons`)

Jede Waffe **erbt alles von einer Basiswaffe** (Klasse, Animationen, Sound, Spezialfunktionen wie Zielfernrohr, Ladestreifen, Granaten) und überschreibt nur, was du angibst.

```json
{
  "id": "stg45",
  "base": "stg44",
  "name": "StG 45 (M)",
  "classes": ["assault"],
  "group": "Sturmgewehr",
  "faction": "de",
  "stats": { "dmg": 35, "rpm": 450, "mag": 30, "reserve": 150, "recoilV": 1.2 },
  "info": { "caliber": "7,92 × 33 mm Kurz", "country": "Deutschland", "year": 1945, "desc": "Prototyp." },
  "model": "stg44"
}
```

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `id` | ja | 2–24 Zeichen `a–z 0–9 _`, eindeutig in der Mod |
| `base` | ja | ID einer vorhandenen Hand-Waffe → `referenz/waffen.json` |
| `name` | ja | Anzeigename, max. 40 Zeichen |
| `stats` | nein | Werte überschreiben (siehe Tabelle) |
| `classes` | nein | nur Hauptwaffen (Basis mit `slot` 1): Klassen, die sie wählen dürfen → `referenz/klassen.json`. Standard: wie die Basiswaffe |
| `group` | nein | Waffengruppe in der Auswahl; neue Namen erzeugen eine neue Gruppe. Standard: Gruppe der Basis |
| `faction` | nein | Fraktion (Bots bevorzugen Waffen ihrer Fraktion) → `referenz/modelle.json` → `fraktionen` |
| `sound` | nein | Schuss-Sound einer anderen Waffe → `referenz/modelle.json` → `sounds` |
| `info` | nein | `caliber`, `country`, `year`, `mv` (Mündungsgeschwindigkeit m/s), `desc` – für die Infoansicht |
| `model` | nein | Text = vorhandenes Modell (`referenz/modelle.json`), oder Objekt = eigenes OBJ (Abschnitt 4.2). Standard: Modell der Basis |

Zweitwaffen (Basis mit `slot` 2, z. B. Pistolen, Panzerabwehr) erscheinen automatisch in der Zweitwaffen-Auswahl.

### 4.1 Werte (`stats`)

| Wert | Bereich | Bedeutung |
|---|---|---|
| `dmg` | 1–1000 | Schaden je Treffer (Rumpf, 100 = 1 Treffer tödlich) |
| `head` | 0,5–6 | Faktor bei Kopftreffer |
| `legMul` | 0,1–2 | Faktor bei Beintreffer |
| `r1` / `r2` | 1–1000 / 1–2000 | bis `r1` m voller Schaden, ab `r2` m nur noch `minDmg` |
| `minDmg` | 0–1000 | Schaden auf große Entfernung |
| `rpm` | 10–3000 | Schuss pro Minute |
| `mode` | `semi` `auto` `bolt` `pump` | Feuerart |
| `mag` / `reserve` | 1–999 / 0–5000 | Magazin / Reserve |
| `reload` | 0,1–15 | Nachladen (s) |
| `bolt` / `pump` | 0,1–5 | Repetier- bzw. Pumpzeit (s) bei `mode` bolt/pump |
| `spreadHip` / `spreadAds` | 0–30 | Streuung (Grad) aus der Hüfte / beim Zielen |
| `recoilV` / `recoilH` | 0–30 | Rückstoß hoch / seitlich (Grad) |
| `adsZoom` | 1–16 | Vergrößerung beim Zielen |
| `adsTime` | 0–3 | Zeit bis zum Zielen (s) |
| `move` | 0,2–1,5 | Laufgeschwindigkeit (1 = normal) |
| `pellets` / `pelletSpread` | 1–40 / 0–30 | Schrot: Kugeln je Schuss / Streuung |

Gute Ausgangswerte: die Werte der Basiswaffe in `referenz/waffen.json` → `stats`, dann gezielt ändern.

### 4.2 Eigenes Waffenmodell – Baukasten (`kit`, empfohlen)

Mit `kit` baust du das Modell aus **denselben Bauteilen und Materialien wie die Waffen im Spiel**. So sieht die Waffe aus wie die anderen (gleiche Oberflächen, Holzmaserung, Brünierung), Hände, Visier und Mündung sitzen genau.

```json
"model": {
  "kit": [
    ["cyl", "olive", -0.8, 0.8, 0.06, 0, 0.047, 0.047, 20, null, true],
    ["prof", "woodDark", [[-0.01, 0.0], [0.034, 0.0], [0.022, -0.07], [-0.012, -0.07]], 0.028],
    ["trigGuard", 0.04, -0.004, "olive", 0.02],
    ["peepX", 0.12, 0.12, -0.056, 0.0065, "black"]
  ],
  "info": { "sight": { "type": "frame", "y": 0.12, "x": -0.056, "rear": 0.12, "front": 0.6, "eye": 0.3 },
            "grip": [0.01, -0.04], "fore": [0.41, -0.04], "muzzle": 0.83, "my": 0.06, "launcher": true },
  "round": [ ["lathe", "olive", [[0.02, -0.3], [0.044, -0.1], [0.044, 0.15], [0.0005, 0.3]], 0, 0, 16] ]
}
```

**Koordinaten (Meter):** `f` = nach vorne (Laufrichtung), `y` = oben, `x` = rechts. Ursprung = **Abzug**. Gewehrlauf etwa bei y 0,02–0,03, Rohr eines Panzerabwehrwerfers bei y 0,06.

Bauschritte (`["Name", Werte…]`, `null` = Standard für optionale Werte):

| Schritt | Werte | Bedeutung |
|---|---|---|
| `box` | Material, f, y, x, Länge, Höhe, Breite, [Neigung, Teil, Gier, Rollen] | Quader (Winkel in rad) |
| `cyl` | Material, f0, f1, y, x, r0, r1, [Segmente, Teil, offen] | Zylinder/Kegel entlang der Laufachse; `offen: true` = Rohr ohne Deckel |
| `cylX` / `cylY` | Material, f, y, x0, x1, r … / Material, f, y0, y1, x, r … | Zylinder quer / senkrecht |
| `prof` | Material, [[f, y], …], Dicke, [x, Teil, Fase, rund] | Seitenprofil (Schaft, Griff, Gehäuse), quer extrudiert; Holz wird automatisch gerundet |
| `rod` | Material, [f, y, x], [f, y, x], r, [Segmente, Teil] | Stange von A nach B |
| `sph` | Material, f, y, x, r, [Teil, r hoch] | Kugel/Ellipsoid |
| `torus` | Material, f, y, x, R, Rohr, Bogen, [Achse "x"/"y"/"z", Drehung, Teil] | Ring, Bügel, Lochkimme |
| `lathe` | Material, [[r, f], …], y, x, [Segmente, Teil] | Drehkörper entlang der Laufachse (Gefechtskopf, Mündungsbremse) |
| `barrel` | f0, f1, y, r0, r1, [Material] | Lauf mit Mündung |
| `frontPost` | f, y, [Schutz "hood"/"ears"/"none", Material, Spitze] | Korn |
| `rearNotch` | f, y, [Breite, Material] | Kimme |
| `peep` / `peepX` | f, y, [r, Material] / f, y, x, r, Material | Lochkimme (mittig / seitlich) |
| `trigGuard` | f, y, Material, [r] | Abzugsbügel |

- **Materialien:** Waffenmaterialien aus `referenz/modelle.json` → `waffenMaterialien` (`blued`, `parker`, `black`, `steel`, `walnut`, `beech`, `woodDark`, `bakelite`, `olive`, `sand`, `grey`, `brass`, `glass`, `leather`).
- **Teile** (bewegen sich wie bei der Basis): `mag`, `bolt`, `slide`, `cyl`, `hammer`, `lever`, `pump`, `cover`, `drum`, `trigger`, `belt` – und `rg` = **geladenes Geschoss** (Panzerfaust-Kopf, Rakete auf der Schiene): wird beim Nachladen von Hand aufgesetzt und fliegt als Geschoss.
- **`info`:** `sight` (`type` `iron` | `peep` | `frame`, Höhe `y`, seitlich `x`, `rear`/`front` = f von Kimme/Korn, `eye` = Augenabstand hinter der Kimme), `grip` und `fore` = [f, y] der rechten/linken Hand, `muzzle`/`my` = Mündung, `launcher: true` für Panzerabwehr. Ohne `info` gelten die Werte der Basiswaffe.
- **`from`:** optional ein vorhandenes Modell als Grundlage (`"from": "kar98"`), `kit` baut dann nur dazu (Zielfernrohr, Bajonett …).
- **`round`:** optional das Geschoss im Flug (Rakete, Granate) – Bauschritte wie oben, Spitze nach +f. Ohne `round` fliegen die `rg`-Teile bzw. die Standard-Rakete.
- Höchstens 900 Bauschritte. Faustregel: 30–120 Schritte ergeben eine Waffe im Detail der Spielwaffen.

### 4.2a Eigenes Waffenmodell (OBJ)

```json
"model": { "obj": "models/karabiner.obj", "fit": "base", "texture": "textures/karabiner.png" }
```

| Feld | Bedeutung |
|---|---|
| `obj` | Pfad zur OBJ-Datei im ZIP |
| `fit` | `"base"` (Standard): Modell wird auf **Länge und Lage der Basiswaffe** gebracht – Visierung, Hände und Mündung passen dann automatisch. `"none"`: Maße unverändert übernehmen |
| `scale`, `offset` `[x,y,z]`, `rotY` | nur Feinarbeit: Größe (bei `fit` none), Verschiebung in Metern, Drehung um die Hochachse in Grad |
| `texture` | Bild für alle Teile **ohne** passenden `usemtl`-Namen (UV-Koordinaten im OBJ nötig) |

Regeln für Waffen-OBJs:
- **Lauf zeigt nach −Z**, oben ist +Y, Einheit Meter (Gewehr ca. 1,0–1,3 m lang). Bei `fit: "base"` reicht die richtige Richtung.
- Material je Teil über `usemtl`: Waffenmaterialien aus `referenz/modelle.json` → `waffenMaterialien` (z. B. `blued`, `walnut`, `steel`, `black`, `olive`, `brass`) oder eine Farbe `#rrggbb`.
- Teilnamen über `o`/`g`: `mag`, `bolt`, `slide`, `cyl`, `hammer`, `lever`, `pump`, `cover`, `drum`, `trigger` werden wie bei der Basiswaffe bewegt (wenn die Basis das kann). Andere Namen bleiben starr.
- Höchstens 200 000 Ecken. Nur Dreiecke/Vielecke (`f`), Normalen optional.

### 4.3 Raketen und Lenkraketen

Für Waffen mit Geschoss (Basis z. B. `bazooka`, `panzerschreck`, `bazookam9`, `piat`, `panzerfaust`, Granatwerfer):

```json
"projectile": { "speed": 70, "dmg": 180, "radius": 5, "grav": 2 },
"guided": { "turn": 60, "time": 8 }
```

| Feld | Bereich | Bedeutung |
|---|---|---|
| `projectile.speed` | 10–400 | Fluggeschwindigkeit (m/s) |
| `projectile.dmg` | 1–1000 | Explosionsschaden (Panzer bekommen zusätzlich Panzerabwehr-Schaden) |
| `projectile.radius` | 0,5–20 | Explosionsradius (m) |
| `projectile.grav` | 0–40 | Fallbeschleunigung (Flugbahn) |
| `guided.turn` | 5–240 | **Lenkrakete:** dreht sich in die Blickrichtung des Schützen, max. so viele Grad pro Sekunde |
| `guided.time` | 0,5–20 | so lange (s) wird gelenkt (Standard 6) |
| `stats.vdmg` | 0–3000 | Schaden gegen Fahrzeuge (Panzerabwehr). Ohne Angabe: Wert der Basis |

**So fühlt sich eine Lenkrakete an:** Nach dem Schuss fliegt die Kamera hinter der Rakete mit, die **Maus lenkt**, der Schütze bleibt stehen. Ein Treffer beendet den Flug (kurz an der Einschlagstelle, dann zurück zum Schützen). Stirbt der Schütze, wechselt er die Waffe oder steigt ein, reißt der Draht: die Rakete fliegt **gerade** weiter, die Kamera kehrt zurück. Im Mehrspieler meldet der lenkende Spieler den Flug an den Host, alle sehen dieselbe Bahn. Lenkung gibt es nur bei Raketen (nicht bei Granatwerfern/Mörsern); 50–80 m/s lassen sich gut lenken.

### 4.4 Waffen-Skins (umgefärbt)

Eine Waffe mit vorhandenem Modell, aber anderen Farben – als eigene Waffe:

```json
{ "id": "kar98_gold", "base": "kar98", "name": "Kar98k (Gold)", "model": { "base": "kar98", "recolor": { "walnut": "#b8862e", "blued": "#d4af37" } } }
```

`recolor`: Waffenmaterialien des Modells (→ `referenz/modelle.json` → `waffenMaterialien`) auf neue Farben. Nicht genannte Teile bleiben gleich. Ohne `stats` schießt der Skin genau wie die Basiswaffe.

## 5. 3D-Objekte (`props`)

```json
{ "id": "wachturm", "name": "Wachturm", "obj": "models/wachturm.obj", "size": 9, "collide": true, "material": "wood" }
```

| Feld | Bedeutung |
|---|---|
| `id` | 2–24 Zeichen `a–z 0–9 _` |
| `obj` | OBJ-Datei im ZIP (max. 600 000 Ecken) |
| `size` | Standardgröße in Metern = **längste Seite** (0,1–200). Das Modell wird automatisch skaliert, auf den Boden gestellt und mittig ausgerichtet |
| `collide` | `true` (Standard): man kann nicht hindurchlaufen/-schießen (Kollision als Quader um das Objekt) |
| `material` | Treffer-Material für die Kollision: `wood`, `stone`, `metal` |
| `texture` | Bild für Teile ohne Farb-`usemtl` (UV im OBJ nötig) |
| `color` | `#rrggbb` für Teile ohne `usemtl` und ohne Textur |
| `materials` | ab Spielversion 27: eigene Materialien je `usemtl`-Name, z. B. `{ "putz": { "texture": "tex/putz.png", "color": "#f6f3ec", "rough": 0.95 }, "glas": { "color": "#9ab4c4", "opacity": 0.4 } }` (Felder: `texture`, `color`, `rough`, `metal`, `opacity`). Gleiche Materialien aller Objekte einer Mod werden zusammen gezeichnet |

Farben je Teil über `usemtl`: Namen aus `referenz/objekt-materialien.json` (`wood`, `woodDark`, `stone`, `concrete`, `brick`, `metal`, `rust`, `olive`, `roof`, `cloth`, `canvas`, `glass`, `sand`, `white`, `black`, `red`, `green`) oder `#rrggbb`.

Objekte benutzt du in Karten mit `"t": "prop"` (Abschnitt 6.3). Ab Spielversion 24 fasst das Spiel alle Mod-Objekte einer Karte je Farbe zusammen – auch Hunderte Objekte (Obstreihen, Zäune) kosten dann kaum Leistung. Für ältere Versionen: Teile gleicher Farbe im OBJ unter einem Namen (`o`) zusammenfassen.

## 5a. Fahrzeuge (`vehicles`)

```json
{
  "id": "toro",
  "base": "jeep",
  "name": "Toro GT",
  "stats": { "hp": 320, "maxF": 42, "maxR": 8, "acc": 14, "brake": 22, "turn": 1.1, "roll": 1.2, "armor": "light" },
  "seats": [0, 2],
  "paint": "#e8b414",
  "model": { "obj": "models/toro.obj", "wheels": [ { "x": -0.82, "y": 0.34, "f": 1.35, "r": 0.34, "w": 0.26, "steer": true } ] }
}
```

| Feld | Bedeutung |
|---|---|
| `base` | Bodenfahrzeug aus `referenz/fahrzeuge.json` (Fahrverhalten, Sitze, Geräusche, Bordwaffen) |
| `stats` | `hp`, `maxF` (Höchstgeschwindigkeit m/s, 42 ≈ 150 km/h), `maxR` (rückwärts), `acc`, `brake`, `turn`, `roll`, `armor` (`light`, `medium`, `heavy`) |
| `seats` | welche Sitze der Basis bleiben (Nummern aus `referenz/fahrzeuge.json`); der Fahrersitz muss dabei sein. Standard: alle |
| `paint` | Lackfarbe `#rrggbb` (für Teile mit Material `paint`, auch beim Basis-Modell) |
| `model` | optional: Baukasten (`kit`, empfohlen, auch für Panzer) oder eigenes OBJ (nicht für Panzer) |
| `spawn` | `{ "perTeam": 1, "factions": ["de"] }` – so viele stehen **zu Rundenbeginn auf jeder Karte** an jeder Basis (0–4); `factions` optional: nur Teams dieser Fraktionen |
| `seatPos` | je Sitz `[x, y, f]` oder `[x, y, f, Augenhöhe]` (oder `null` = wie Basis) – für eigene Karosserien |
| `driverCam` | `[x, y, f]` Augenpunkt in der Fahrer-Zielansicht (rechte Maustaste) |

**Abstellen während der Runde:** Admin-Panel → Welt → „Fahrzeug abstellen (vor dir)“ (Mehrspieler, alle sehen es), im Einzelspieler im Pausenmenü. Dort stehen alle Bodenfahrzeuge zur Wahl, Mod-Fahrzeuge zuerst.

### 5a.1 Fahrzeug-Baukasten (`kit`)

```json
"model": { "kit": [ ["loft", "paint", [[0.5, [[0.9, 2.0], [0.9, -2.0], [-0.9, -2.0], [-0.9, 2.0]]], [0.9, [[0.7, 1.4], [0.7, -1.8], [-0.7, -1.8], [-0.7, 1.4]]]]],
                    ["wheel", -0.84, 0.35, 1.38, 0.35, 0.28, { "steer": true, "hub": "#c9ccd1" }] ] }
"model": { "from": "base", "kit": [ ["box", "paint", 0, 2.22, -0.25, 0.12, 0.62, 1.55, "turret"] ] }
```

Koordinaten wie beim Fahrzeug-OBJ: `x` rechts, `y` oben (Boden = 0), `f` vorwärts. Mit `"from": "base"` wird das Spielmodell der Basis gebaut und um deine Teile ergänzt (Anbauten, Zusatzpanzerung, Lampen); ohne `from` baust du die ganze Karosserie, Treffer-/Kollisionsbox kommt dann aus dem Modell (oder `"boxes": [[x0, y0, f0, x1, y1, f1]]`).

| Schritt | Werte | Bedeutung |
|---|---|---|
| `box` | Material, x, y, f, Breite, Höhe, Länge, [Teil, Neigung, Gier, Rollen] | Quader |
| `cyl` | Material, x, y, f, r, Länge, Achse (`"x"`/`"y"`/`"f"`/[rx, ry, rz]), [Teil, Segmente, r am Ende] | Zylinder |
| `rod` | Material, [x, y, f], [x, y, f], r, [Teil, Segmente] | Stange |
| `prof` | Material, [[f, y], …], Breite, [x, Teil, Fase] | Seitenprofil quer extrudiert (auch mit Radausschnitten) |
| `plan` | Material, [[x, f], …], Höhe, y, [Teil, Fase] | Grundriss nach oben extrudiert |
| `loft` | Material, [[y, [[x, f], …]], …], [Teil] | **Karosserie aus Querschnitten**: je Höhe ein Umriss, alle mit gleich vielen Punkten – ideal für Keilform, Haube, Heck |
| `lathe` | Material, [[r, y], …], x, y, f, [Teil, Segmente, sx, sz] | Drehkörper um die Hochachse (Gusstürme, Lampen) |
| `ell` | Material, x, y, f, Halbachse x, y, f, [Teil, Neigung] | Ellipsoid (Tank, Kotflügel) |
| `wheel` | x, y, f, r, Breite, [{ `steer`, `spin`, `tire`, `hub`, `hubR` }] | drehendes Rad (`spin: false` = Laufrolle) |
| `decal` | `star`/`cross`/`redstar`, x, y, f, Größe, Seite (`left`/`right`/`top`/`rear`/`front`), [Teil] | Hoheitszeichen |

Materialien: `paint` (Lackfarbe), `dark`, `tire`, `steel`, `seat`, `canvas`, `planks`, `lamp`, `glass`, `trackL`/`trackR` (Ketten) oder `#rrggbb`. Teile: `hull` (Standard), `turret` (dreht mit dem Turm), `gun` (hebt sich mit dem Rohr). Höchstens 1800 Bauschritte.

Fahrzeug-OBJ:
- **Vorne = −Z**, oben +Y, Boden bei y = 0, Mitte des Fahrzeugs bei x = 0, z = 0. Meter. `scale` zum Anpassen.
- Materialien über `usemtl`: `paint` (Lackfarbe), `dark`, `tire`, `steel`, `seat`, `canvas`, `planks`, `lamp`, `glass` oder Farben wie bei Props (`#rrggbb`, `black`, …).
- `wheels`: `"base"` (Räder der Basis), `"none"` (Räder sind im Modell, drehen dann aber nicht) oder eine Liste drehender Räder `{ x, y, f, r, w, steer }` – `f` = vorwärts in Metern (also −z), `y` = Radmitte, `r` = Radius, `w` = Breite, `steer` = lenkt mit.
- Treffer-/Kollisionsbox und Fahrzeuglänge werden aus dem Modell berechnet. Sitzpositionen kommen von der Basis – das Modell sollte ungefähr so groß sein wie die Basis.

Auf Karten setzt du Fahrzeuge mit `{ "t": "vehicle", "v": "toro", "team": 0, "x": 10, "z": 5, "r": 1 }` (`v` = ID aus `vehicles` derselben Mod oder ein Fahrzeug aus `referenz/fahrzeuge.json`; `team` 0 = Alliierte, 1 = Achse). Statt `r` (Vierteldrehung) geht auch `yaw` = Richtung im Bogenmaß (0 = Norden, π/2 = Westen, π = Süden), z. B. um Fahrzeuge entlang einer Straße aufzustellen.

## 5b. Skins (`skins`)

```json
"skins": {
  "factions": { "de": { "uniform": "#4a5a3a", "pants": "#3e4a30", "helmet": "#3a4830", "gear": "#2a2a20" } },
  "vehiclePaint": { "sand": "#c2a26a" }
}
```

- `factions`: Uniformfarben je Fraktion (→ `referenz/fraktionen.json`, dort stehen die Originalfarben). Felder: `uniform`, `pants`, `helmet`, `gear`.
- `vehiclePaint`: Tarnfarben der normalen Fahrzeuge (`olive`, `green`, `sand`, `grey`, `white`).
- Gilt für alle Spieler, solange die Mod aktiv ist (im Mehrspieler: die des Hosts). Sind mehrere Skin-Mods aktiv, gewinnt die zuletzt geladene.

## 6. Karten (`maps`)

Eine Mod-Karte startet immer mit einer **erzeugten Welt** (wie „Zufallskarte“ im Spiel) und verändert sie dann.

```json
{
  "id": "dorfwache",
  "name": "Dorfwache",
  "theme": "normandy",
  "size": "medium",
  "seed": 4711,
  "density": 0.5, "vegetation": 0.6, "cover": 0.6,
  "time": "dusk", "weather": "clear",
  "vehicles": true,
  "keepGenerated": true,
  "remove": [ { "x": 0, "z": 0, "r": 14 } ],
  "heightmap": { "image": "maps/hoehe.png", "min": 0, "max": 20, "mode": "replace" },
  "objects": [ { "t": "prop", "model": "wachturm", "x": 0, "z": 0, "ry": 15 } ]
}
```

| Feld | Bedeutung |
|---|---|
| `theme` | Welt (Boden, Häuserstil, Bäume, Fraktionen) → `referenz/welten.json`. Manche Welten haben eine feste Größe |
| `size` | `small` (140 m), `medium` (200 m), `large` (260 m) oder Meter 96–512. Die Karte ist quadratisch, Mitte = 0/0 |
| `seed` | Zufallszahl der Erzeugung (gleiche Zahl = gleiche Karte) |
| `density`, `vegetation`, `cover` | 0–1: Häuser, Pflanzen, Deckung |
| `time`, `weather` | → `referenz/welten.json` (`zeiten`, `wetter`) |
| `vehicles` | `false` = keine Fahrzeuge erzeugen |
| `mode` | ab Spielversion 28: Spielmodus, für den die Karte gebaut ist (z. B. `"ctf"`) – wird beim Auswählen der Karte im Menü vorgewählt |
| `rules` | ab Spielversion 35: eigene Regeln der Karte (Fraktionen, Teamnamen, Waffenliste, Nahkampf, Wurfäpfel) – siehe 6.6; ab Spielversion 36 auch ein Rennen (`rules.race`, 6.7) |
| `intro` | ab Spielversion 28: Startmeldung je Team, z. B. `[["Erobere Kuens!", "Rück über die Straße vor"], ["Verteidige Kuens!", "Der Feind kommt von Osten"]]` (Team 0 = Alliierte, Team 1 = Achse) |
| `keepGenerated` | `false` = alle erzeugten Objekte (Häuser, Bäume, **Spawns**, Flaggen) weglassen – dann musst du Spawns selbst setzen |
| `remove` | Kreise `{x, z, r}`: erzeugte Objekte darin entfernen (Platz für eigene Bauten) |
| `heightmap` | Graustufenbild für das Gelände: weiß = `max`, schwarz = `min` (Meter). Bildoben = Norden (−Z), links = Westen (−X). `mode` `replace` (Standard) ersetzt das Gelände, `add` addiert. Am Kartenrand bleibt ein Wall. Mit Höhenbild am besten `keepGenerated: false` |
| `objects` | eigene Objekte (6.2 und 6.3), ab Spielversion 36 auch begehbare Gebäude mit Stockwerken (`building`, 6.8) |

### 6.1 Koordinaten

- Meter. Kartenmitte = `x 0, z 0`. **+X = Osten, −X = Westen, −Z = Norden, +Z = Süden.**
- Erlaubt: `|x|` und `|z|` kleiner als halbe Kartengröße − 1 (bei `medium` also ±99). Halte 10 m Abstand zum Rand (dort ist der Wall).
- Team A (Alliierte) spawnt standardmäßig im Westen, Team B (Achse) im Osten. Du kannst die Basen auch nach Norden/Süden legen (`spawnA` im Norden, `spawnB` im Süden oder umgekehrt) – ab Spielversion 24 stellt das Spiel die Start-Fahrzeuge (`spawn`) dann vor diese Basen.
- **Fairness:** Beide Basen sollten gleich weit von der Mitte bzw. den Zielen entfernt sein und auf gleicher Höhe liegen (keine Basis auf dem Hügel über der anderen). Bei Hängen die Basen quer zum Hang legen.
- Die Höhe (y) setzt das Spiel selbst auf den Boden. Gebäude (auch `building`, 6.8) ebnen den Boden darunter automatisch ein (`"flat": false` verhindert das).

### 6.2 Spiel-Objekte

Typen und übliche Felder stehen in `referenz/objekte.json` (`editorPalette`, genau wie im Karteneditor). Fehlende Felder werden mit den Editor-Standardwerten gefüllt.

```json
{ "t": "house", "x": 20, "z": 24, "r": 2, "w": 8, "d": 8, "f": 2, "roof": "gable", "s": "stone" }
{ "t": "sandbags", "x": 6, "z": 2, "r": 1, "len": 4, "h": 1 }
{ "t": "tree", "x": -30, "z": 12, "s": 1.2 }
{ "t": "vehicle", "x": -60, "z": 10, "k": "tank", "team": 0 }
```

- `r` = Drehung in Vierteldrehungen (0, 1, 2, 3).
- Spielpunkte: `spawnA`, `spawnB` (je 3–10 Stück, nahe beieinander), `spawnDM` (verteilt, für Deathmatch), `flagA`, `flagB` (Fahnen für Capture the Flag), `hq` (Hauptquartier-Modus), `bombA`, `bombB` (Suchen & Zerstören), `zone` und `defend` (Missionen).

### 6.3 Eigene 3D-Objekte in der Karte

```json
{ "t": "prop", "model": "wachturm", "x": 0, "z": 0, "ry": 15, "size": 9, "collide": true }
```

| Feld | Bedeutung |
|---|---|
| `model` | `id` aus `props` derselben Mod |
| `ry` | Drehung in Grad (frei, nicht nur Vierteldrehungen) |
| `size` | Größe in Metern (längste Seite), Standard = `size` des Props |
| `collide` | überschreibt `collide` des Props |
| `foot` | ab Spielversion 34: genaue Grundfläche für die Kollision, 3–64 Punkte `[dx, dz]` in Metern relativ zu `x`/`z` (Welt-Achsen, nicht gedreht). Ohne `foot` ist die Kollision ein Quader bzw. ein 2-m-Raster um das ganze Modell (inkl. Dachüberstand) – bei Häusern mit schmalen Gassen dazwischen besser `foot` angeben, sonst sind Lücken für Spieler, Bots und Zombies zu |
| `conform` | ab Spielversion 27: `true` = jede Ecke folgt dem Gelände (für Wege, Mauern, Zäune auf Hängen) |
| `dy` | Höhe über dem Boden in Metern (z. B. negativ zum Eingraben) |

Die Karte erscheint nach dem Aktivieren unter **„Eigene Karte“** in der Weltauswahl (auch in der Mehrspieler-Lobby). Eine Mod-Karte enthält Mod-Objekte – Mitspieler brauchen dafür die Mod, das regelt der Abgleich automatisch.

### 6.4 Zombie-Karten (ab Spielversion 25, Türen und Barrikaden ab 26)

Der Modus **Zombies** läuft auf jeder Karte: Ohne eigene Punkte starten die Spieler in der Kartenmitte, rundherum stehen 6 Wandwaffen und eine Zufallskiste, die Zombies kommen vom Rand. Mit diesen Kartenpunkten baust du eine eigene Zombie-Karte:

```json
{ "id": "bunkerdorf_z", "name": "Bunkerdorf (Zombies)", "theme": "normandy", "size": "small", "time": "night",
  "keepGenerated": false, "modes": ["zombie"],
  "objects": [
    { "t": "zPlayer", "x": 0, "z": 0 },
    { "t": "zSpawn", "x": -50, "z": 30 },
    { "t": "zWall", "x": 4, "z": -6, "r": 2, "weapon": "mp40", "price": 1000 },
    { "t": "zBox", "x": -10, "z": -8 }, { "t": "zBox", "x": 22, "z": 14 }
  ] }
```

| Typ (`t`) | Felder | Bedeutung |
|---|---|---|
| `zPlayer` | – | Startpunkt der Spieler (mehrere setzen; die Mitte aller zPlayer ist der Spielerbereich) |
| `zSpawn` | `zone` (0–9) | Hier kommen Zombies heraus. Zurzeit nur Zone 0 (weitere Zonen öffnen später Türen) |
| `zWall` | `weapon`, `price`, `r` | Wandwaffe: `weapon` = Spiel-Waffen-ID (→ `referenz/waffen.json`) oder `id` einer Waffe dieser Mod. `r` = Vierteldrehung, die Vorderseite zeigt nach +Z bei `r` 0. Ohne `price`: Preis nach Waffenart (Pistole/Repetierer 500, MP 1000, Schrotflinte/Sturmgewehr 1500, MG/Flammenwerfer 2500) |
| `zBox` | `r` | möglicher Platz der Zufallskiste; die Kiste zieht nach 4–7 Zügen an einen anderen zBox-Platz |
| `zDoor` | `opens`, `price`, `w`, `r`, `look` | Tür, Tor oder Trümmerhaufen (`look`: `tuer`, `tor`, `truemmer`), sperrt eine Lücke der Breite `w` (Standard 3 m). Für `price` Punkte (Standard 1000) verschwindet sie und öffnet die Zone `opens` (1–9): deren zSpawn-Punkte werden aktiv |
| `zBarricade` | `w`, `boards`, `r` | Fenster/Loch mit `boards` Brettern (1–8, Standard 6). Zombies reißen ein Brett pro Sekunde ab und kommen erst durch, wenn alle weg sind. Spieler bringen sie mit der Benutzen-Taste wieder an (+10 Punkte, höchstens 500 je Welle). Schüsse gehen durch |

- `"modes": ["zombie"]` kennzeichnet die Karte als Zombie-Karte. Dann reicht **ein zPlayer**, spawnA/spawnB sind nicht nötig (fehlen sie, starten auch andere Modi an den zPlayer-Punkten).
- Gibt es zWall- bzw. zBox-Punkte, ersetzen sie die Standard-Kaufstellen. Fehlt `zSpawn`, kommen die Zombies vom Rand.
- Kaufstellen nicht in Häuser oder Wände setzen, mindestens 2 m Platz davor lassen. Zombie-Austritte mindestens 25 m von zPlayer entfernt.
- Türen und Barrikaden sitzen in einer **Lücke einer Mauer** (`wall`, `h` ≥ 2,4), die Vierteldrehung `r` wie die Mauer. Die Lücke mindestens **3 m** breit lassen – schmaler finden die Zombies im 1-m-Wegraster keinen Weg hindurch.
- **Ab Spielversion 34:** `zWall`, `zBox`, `zDoor` und `zBarricade` nehmen statt `r` auch `ry` = freie Drehung in Grad (wie bei Props). So passen Türen und Barrikaden in schräge Lücken zwischen echten Häusern; am Hang folgen Bretter, Riegel und Pfosten dem Gelände. Für die Abgrenzung eignet sich `wallLine` mit `s: "palisade"` (Bretterwand, 2,6 m, siehe 6.5).
- Zone 0 ist immer offen. Jede Zone mit zSpawn braucht eine zDoor, die sie öffnet (sonst warnt das Prüfwerkzeug).
- Fairness: Wandwaffen in der Nähe des Starts günstig (500–1000), starke Waffen weiter weg und teurer.

### 6.5 Nachbauten echter Orte (ab Spielversion 27)

Für Karten nach echten Höhen- und Kartendaten (z. B. Geländemodell der Provinz und OpenStreetMap):

```json
{ "id": "kuens", "name": "Kuens (Nachbau)", "theme": "normandy", "size": 512, "keepGenerated": false,
  "heightmap": { "image": "maps/hoehe.png", "min": 0, "max": 180, "encoding": "rg16" },
  "ground":    { "image": "maps/boden.png", "layers": ["meadow", "forestFloor", "asphalt"] },
  "surround":  { "image": "maps/umgebung.png", "size": 1920, "min": -65, "max": 427 },
  "objects": [
    { "t": "road", "x": 0, "z": 0, "pts": [[0, 0], [40, 12], [80, 10]], "w": 4.5, "s": "asphalt" },
    { "t": "stream", "x": -90, "z": 200, "pts": [[-90, 200], [-60, 215]], "w": 3 },
    { "t": "wallLine", "x": 10, "z": 20, "pts": [[10, 20], [30, 24]], "s": "retaining", "h": 2 },
    { "t": "orchard", "x": 20, "z": 40, "x2": 80, "z2": 46, "sp": 0.95 },
    { "t": "orchard", "x": 20, "z": 60, "x2": 60, "z2": 62, "k": "vine" }
  ] }
```

| Feld / Typ | Bedeutung |
|---|---|
| `heightmap.encoding` | `"rg16"` = 16-Bit-Höhe: Rot = hohes Byte, Grün = tiefes Byte (Wert/65535 zwischen `min` und `max`). Ohne Treppenstufen an Hängen. Standard `"gray"` |
| `ground` | Bodenarten aus einem Bild über die ganze Karte: **Rot** = 2. Bodenart, **Grün** = 3. Bodenart, sonst die 1. `layers` = drei aus `grass`, `meadow` (Wiese), `forestFloor` (Waldboden mit Nadeln), `asphalt`, `dirt`, `mud`, `gravel`, `cobble`, `concrete`, `sand`, `sandRock`, `snow`, `snowMud`, `rubbleGround`, `jungleFloor`. Auf der 2. Bodenart wächst kein Gras |
| `surround` | Gelände **außerhalb** des Spielfelds (nur Optik): quadratisches 16-Bit-Höhenbild (`rg16`), `size` Meter um die Kartenmitte, `min`/`max` mit demselben Nullpunkt wie `heightmap`. Wiesen, Wald an steilen Hängen und Fels färbt das Spiel selbst |
| `road` | Band entlang `pts` ([x, z]-Punkte), folgt dem Gelände. Ab Spielversion 31 auch `[x, z, Höhe]`: festes, glattes Höhenprofil (quer eben); Laufen und Fahren folgen dann der Fahrbahn statt dem Gelände darunter. `w` Breite (Meter), `s`: `asphalt`, `gravel`, `dirt`, `cobble`, `concrete`, `grassTrack` |
| `stream` | Bach mit Kiesbett entlang `pts`, `w` Breite des Wassers |
| `wallLine` | Mauer entlang `pts` mit Kollision: `s` `stone` (frei stehend), `retaining` (Stützmauer, füllt die Stufe im Hang), `wood` (Holzzaun), `concrete`; `h` Höhe |
| `road` + `mark` | ab Spielversion 29: Fahrbahnmarkierung `"e"` (Randlinien), `"c"` (unterbrochene Mittellinie) oder `"ce"`; `s: "forest"` = Feld-/Forstweg (ab v30 mit Grasstreifen in der Mitte) |
| `pave` | ab Spielversion 29: befestigte Fläche als Vieleck `pts` (Parkplatz, Hof), folgt dem Gelände; `s` `asphalt`/`gravel`/`concrete`/`cobble`/`dirt`, `park: true` zeichnet Parkbuchten entlang der längsten Kante |
| `wallLine` + `s: "rail"` | ab Spielversion 29: Leitplanke aus Stahl (Kollision 0,8 m hoch, Kugeln gehen durch) |
| `wallLine` + `s: "palisade"` | ab Spielversion 34: Bretterwand (Notbarrikade) aus senkrechten Brettern, Standardhöhe 2,6 m, mit zwei Riegeln und Streben auf der Seite `side` (1 oder −1, links/rechts der Laufrichtung). Kollision wie eine Mauer – ideal, um Zombie-Zonen auf echten Orten abzugrenzen |
| `scatter` | ab Spielversion 32: Pflanzen streuen. `k` `grass` (hohes Gras), `flowers` (Wiesenblumen), `reed` (Schilf), `thuja` (Thujenhecke), `bush` (Strauch). Linie: entlang `pts` im Band `a`–`b` Meter seitlich (`side` 1/−1 = nur links/rechts, sonst beide), `d` = Stück je Meter. Fläche: `"area": true`, `pts` = Umriss, `d` = Stück je m². `s` Größe 0,3–2. Nie auf Fahrbahnen, in Mauern oder Häusern; höchstens 3000 je Objekt |
| `orchard` | eine Reihe Spindel-Apfelbäume (Südtiroler Anlage) von `x`/`z` bis `x2`/`z2` mit Betonpfählen und Hagelnetz; `k: "vine"` = Reben am Drahtrahmen. `sp` Baumabstand, `pe` Pfahlabstand, `net` 0/1, `s` Größe. Man läuft hindurch, Kugeln auch |

- Punkte (`pts`, `x2`/`z2`) müssen innerhalb der Karte liegen; `x`/`z` = erster Punkt.
- Viele Reihen sind kein Problem: Bäume werden als Instanzen in 64-m-Kacheln gezeichnet (40 000 Bäume ≈ 550 Zeichenaufrufe).
- Häuser nach echten Grundrissen: als `props` (je Haus ein OBJ, gedreht mit `ry`), Kollision folgt ab v27 bei schräg stehenden Objekten der gedrehten Grundfläche (2-m-Raster) statt eines großen Quaders.
- Quellen in `description` nennen, z. B. „Karte: © OpenStreetMap-Mitwirkende (ODbL)“.

### 6.6 Karten-Regeln (ab Spielversion 35)

Eine Karte kann mit `rules` einen eigenen Spielstil festlegen – z. B. den **Apfelkrieg**: Obstbauern statt Soldaten, zwei Apfelsorten als Teams, nur Ernte-Werkzeug als Waffen.

```json
"rules": {
  "factions": ["bauer_r", "bauer_g"],
  "teamNames": [["Gala", "Granny Smith"], ["Braeburn", "Golden Delicious"]],
  "weapons": ["schleuder", "werfer"],
  "melee": { "name": "Astschere", "look": "shears", "dmg": 60, "backstab": 150, "range": 1.9 },
  "grenade": "apple", "grenadeName": "Wurfapfel"
}
```

| Feld | Bedeutung |
|---|---|
| `factions` | zwei Fraktionen (Team 0, Team 1) → `referenz/fraktionen.json`. `bauer_r` / `bauer_g` = Obstbauern mit rotem bzw. grünem Hemd, blauem Schurz, Kappe und Arbeitshandschuhen |
| `teamNames` | Paare von Teamnamen; jede Runde wird eines ausgelost und als „Team …“ angezeigt. In `intro` stehen `{A}` (eigenes Team) und `{B}` (Gegner) für die ausgelosten Namen |
| `weapons` | nur diese Waffen dürfen gewählt werden (Spieler und Bots). IDs der eigenen Mod ohne Vorsilbe oder Spielwaffen → `referenz/waffen.json` |
| `melee` | ersetzt das Kampfmesser: `name`, `look` (`knife` oder `shears` = Astschere), `dmg` 10–200, `backstab` 10–300, `range` 1–3 m, `interval` 0,3–2 s |
| `grenade` | `apple` = Wurfäpfel statt Splittergranaten (platzen beim Aufprall, kleiner Radius, kein Feuer), `grenadeName` = Name in der Abschussliste |

Ab Spielversion 36 zeigt das Spiel auf Karten mit `"grenade": "apple"` am Rundenende eine **Ernte-Statistik**: Ernte je Team (Summe der Treffer) und Spaßtitel – 🍎 Erntekönig (meiste Treffer), 🥧 Apfelmus-Magnet (am öftesten getroffen, ab 3), 🛡 Unverwüstlich (bestes Verhältnis, ab 3 Treffern). Bei Gleichstand gibt es den Titel nicht. Die Titel sind nur Anzeige und bringen keine Vorteile; alle Mitspieler sehen dieselben.

Zusätzliche Waffenfelder (Abschnitt 4): `"mapOnly": true` = Waffe nur auf Karten wählbar, deren `rules.weapons` sie nennen; `"splat": true` (nur Waffen mit Geschoss) = Apfelmus-Spritzer statt Explosion – kein Feuer, kein Krater, keine Glas- und Wandschäden. Neue Baukasten-Materialien für Waffen: `apfelRot`, `apfelGruen`, `apfelGelb`, `pvc` (orangefarbenes Kunststoffrohr), `griffRot`, `gummi`.

### 6.7 Rennen (ab Spielversion 36)

Eine Karte mit `rules.race` ist immer ein **Rennen** – egal, welcher Modus im Menü gewählt ist. Ablauf: Fahrzeug wählen und tunen (25 s), Startaufstellung, Startampel (3 rote Lichter, dann grün), Checkpoints, Zeit am Bildschirm, Ergebnisliste im Ziel. Nur Spieler fahren (keine Bots), Fahrzeuge der Karte (`vehicle`) bleiben im Rennen weg.

```json
"rules": {
  "race": {
    "start":  { "x": 0, "z": 206, "w": 10, "yaw": 0 },
    "finish": { "x": -59.5, "z": -198.5, "w": 10 },
    "checkpoints": "auto",
    "vehicles": ["dreirad", "roller", "kompakt", "grosstraktor"],
    "noExit": true, "bots": false, "laps": 1,
    "tuning": { "engine": [0, 3], "brakes": [0, 3], "tires": [0, 3], "weight": [0, 2] },
    "bonus": { "n": 8, "look": "apple" },
    "limit": 10, "resetPenalty": 3
  }
}
```

| Feld | Bedeutung |
|---|---|
| `start` | **Pflicht.** Startlinie: Mitte `x`/`z`, Breite `w` (2–60 m, Standard 10), `yaw` = Fahrtrichtung in Grad wie `ry` bei Props (0 = Norden/−Z, 90 = Westen/−X, 180 = Süden/+Z, −90 = Osten/+X). Die Startaufstellung steht dahinter: je Reihe 2 Fahrzeuge, 7 m Abstand |
| `finish` | **Pflicht.** Ziel: `x`, `z`, `w` (Ziel zählt im Umkreis `w`/2 + 1,5 m) |
| `checkpoints` | `"auto"` (Standard) = das Spiel setzt Checkpoints in jede Kehre der Strecke und füllt lange Geraden auf (höchstens 300 m Abstand); `false` = keine; oder eine Liste mit bis zu 40 `{ "x", "z", "w" }` in Fahrreihenfolge |
| `road` | welche Straße die Strecke ist: Nummer des `road`-Objekts (0 = erstes). Ohne Angabe nimmt das Spiel die Straße, die am nächsten am Start liegt (höchstens 40 m entfernt); ihre Richtung dreht es selbst passend |
| `vehicles` | 1–8 Fahrzeuge zur Wahl: `id` aus `vehicles` dieser Mod (ohne Vorsilbe) oder Bodenfahrzeuge des Spiels (→ `referenz/fahrzeuge.json`). Jeder Fahrer bekommt sein eigenes Fahrzeug |
| `noExit` | `true` (Standard) = Aussteigen ist gesperrt, solange das Rennen läuft |
| `bots` | nur `false` – Bots fahren (noch) keine Rennen |
| `laps` | Runden 1–10 (Standard 1). Bei mehreren Runden Start und Ziel an dieselbe Stelle legen |
| `tuning` | höchste Stufe je Teil, `[0, n]` mit n 0–5: `engine` (+5 % Spitze und Beschleunigung je Stufe), `brakes` (+8 % Bremskraft), `tires` (+5 % Lenkung, weniger Rutschen bei Nässe), `weight` (+4 % Beschleunigung). `false` oder fehlend = kein Tuning |
| `handicap` | `true` = Vorgabe-Start: schnellere Fahrzeuge starten später (geschätzt aus Länge der Strecke, Spitze und Beschleunigung), gewertet wird die Ankunft |
| `bonus` | `{ "n": 0–30, "look": "apple" oder "edelweiss" }`: Bonus-Äpfel bzw. Edelweiß am Straßenrand, je +1 Tuning-Punkt |
| `limit` | Zeitlimit 2–30 Minuten (Standard 10); danach endet das Rennen mit allen, die im Ziel sind |
| `resetPenalty` | Strafsekunden für das Zurücksetzen mit der Nachladen-Taste (0–15, Standard 3) |
| `collide` | `true` = Fahrzeuge stoßen zusammen. Standard `false`: sie fahren durcheinander hindurch (kein Abdrängen, kein Stau am Start) |

**So läuft ein Rennen**
- **Checkpoints:** Fahnen-Tore, das nächste leuchtet. Wer einen auslässt, wird an den ersten ausgelassenen zurückgesetzt. Mit der **Nachladen-Taste** (R, am Handy Tippen auf die Zeit) setzt man sich zurück auf die Straße zwischen dem letzten und dem nächsten Checkpoint (+`resetPenalty` Sekunden, höchstens alle 2,5 s).
- **Keine Schäden** an Fahrzeugen im Rennen, Unfälle beenden kein Rennen.
- **Tuning-Punkte** liegen im Browser jedes Spielers (Start mit 2). Eine Stufe *n* kostet *n* Punkte. Punkte gibt es fürs Ankommen (+2), Platz 1–3 ab zwei Fahrern im Ziel (+3/+2/+1), Klassensieg (+1, ab zwei Fahrern desselben Fahrzeugs), neue Bestzeit (+1), sauber gefahren ohne Zurücksetzen (+1) und je Bonus (+1).
- **Gedeckelt:** Tuning macht ein Fahrzeug nie schneller als das schnellste Fahrzeug der Liste ohne Tuning (der Traktor bleibt hinter dem Kompaktwagen). Bei Regen und Schnee greifen Bremsen und Lenkung schlechter.
- **Bestzeiten und Geist:** Das Spiel merkt sich die Bestzeit je Karte und Fahrzeug und zeigt sie in der Fahrzeugwahl; dort lässt sich auch ein durchsichtiger **Geist** der eigenen Bestfahrt einschalten.
- **Ergebnis:** Platz, Fahrzeug (mit Tuning), Zeit inkl. Strafe, Titel 👑 Kehrenkönig (Sieger), Klassensieg, Sauber gefahren, Nachzügler; bei mehreren Fahrzeugklassen eine Klassenwertung.
- **Mehrspieler:** Es gelten die Regeln der Karte des Gastgebers; er rechnet Checkpoints, Zeiten und Strafen. Wer später kommt, steigt in der Startaufstellung ein (Start 3 s nach der Wahl). Beim Verlassen der Karte gelten wieder die normalen Regeln.
- Fürs Rennen braucht die Karte eine Straße (`road`, am besten mit Höhenprofil `[x, z, Höhe]`, 6.5) vom Start zum Ziel. Start nicht in eine Kurve legen, 15 m hinter dem Start frei lassen (Startaufstellung).

### 6.8 Gebäude mit Stockwerken (ab Spielversion 36)

`building` baut ein begehbares Gebäude aus Daten: Böden und Decken mit Kollision, Außen- und Innenwände mit Türen und Fenstern, Treppen (tragen Spieler und Bots), Podeste und Deckenöffnungen. Gedacht für Schulen, Ämter, Hallen und Ähnliches, wenn ein OBJ-Prop (6.3) nicht reicht, weil man hinein und nach oben soll.

```json
{ "t": "building", "x": 0, "z": 0, "r": 0, "w": 30, "d": 14, "floors": [3.6, 3.4, 3.4],
  "outer": { "th": 0.35, "s": "plasterWhite", "win": 3.2, "entrances": [["s", 8, 2.4]] },
  "walls": [ { "f": "all", "a": [0, -7], "b": [0, 7], "th": 0.15, "doors": [[7, 1.2]] } ],
  "stairs": [ { "x": 12, "z": 2, "w": 1.6, "l": 6, "dir": "n", "from": 0, "to": 1 },
              { "x": 10, "z": 2, "w": 1.6, "l": 6, "dir": "s", "from": 1, "to": 2 } ] }
```

| Feld | Bedeutung |
|---|---|
| `x`, `z`, `r` | Mitte des Gebäudes und Vierteldrehung 0–3. **Alle Maße darunter sind lokal**: Mitte = 0/0, bei `r` 0 ist lokal −z = Norden. Das Gelände darunter wird eingeebnet (`"flat": false` verhindert das) |
| `w`, `d` | Außenmaße in x bzw. z (2–200 m) |
| `floors` | Geschosshöhen von unten (Fußboden bis Fußboden), 1–12 Einträge, je 2,2–8 m. Geschoss 0 = Erdgeschoss |
| `y` | Höhe des Erdgeschoss-Fußbodens (Meter, wie das Gelände). Ohne Angabe: höchster Geländepunkt unter dem Gebäude + 0,15 m |
| `outer` | Außenwände: `th` Stärke (0,1–1,5, Standard 0,35), `s` Material (Standard `plasterWhite`), `win` Fensterabstand 1,5–20 m (0 = keine Fenster, Standard 3), `entrances` = Eingänge im Erdgeschoss `["n"/"s"/"e"/"w", Lage, Breite]` – Lage = Mitte in Metern von der Ecke bei −x (Seiten n/s) bzw. −z (Seiten e/w), Breite 0,8–8 m. `false` = keine Außenwände |
| `walls` | Innenwände (bis 400): `a`, `b` = Endpunkte `[x, z]`, **nur parallel zu den Gebäudeseiten**; `f` = Geschoss, `[von, bis]` oder `"all"` (Standard: alle); `th` Stärke (Standard 0,15); `s` Material (Standard `plaster`); `doors` und `win` = Liste `[Mitte ab a in Metern, Breite]` (Tür 2,15 m hoch, Fenster ab 0,9 m Brüstung, 1,45 m hoch) |
| `stairs` | Treppenläufe (bis 40): `x`, `z` = Mitte des Laufs, `w` Breite 0,6–6 m, `l` Lauflänge 0,8–30 m, `dir` = Richtung **nach oben** (`n` −z, `s` +z, `e` +x, `w` −x), `from`/`to` = von Geschoss bis Geschoss (`to` = Anzahl Geschosse = aufs Dach) oder `y0`/`y1` = Höhe über dem Erdgeschoss-Fußboden (für halbe Läufe mit Podest). Über jedem Lauf ist die Decke automatisch offen |
| `landings` | Podeste `{ "x", "z", "w", "d", "y" }` (y wie bei `y0`) – Decke darüber ebenfalls automatisch offen |
| `holes` | zusätzliche Deckenöffnungen `{ "f", "x", "z", "w", "d" }` (Lufträume, Galerien): `f` = Decke unter Geschoss f (1 … Anzahl Geschosse) |
| `roof` | `"flat"` (Standard, begehbares Flachdach mit Brüstung) oder `"none"` |
| `floor` | Bodenbelag `concrete` (Standard), `planks`, `stone` |
| `name` | frei, nur für dich (wird nicht angezeigt) |

Materialien (`s`): `plasterWhite`, `plaster`, `plasterGrey`, `plasterSand`, `brick`, `concrete`, `stone`, `planks`. Fenster sind verglast: man läuft nicht hindurch, Kugeln und Blicke gehen durch.

- **Treppen bequem halten:** Steigung (Höhe ÷ Lauflänge) 50–65 %, z. B. 3,4 m Geschoss → 6 m Lauf. Über 100 % warnt das Prüfwerkzeug. Breite mindestens 1,2 m, damit Bots aneinander vorbeikommen.
- **Bots** finden im Erdgeschoss ihren Weg und werden von Treppen getragen, planen ihre Wege aber (noch) nur auf Bodenhöhe: obere Geschosse erreichen sie nur zufällig. Für Spielziele (Fahnen, Bomben) daher das Erdgeschoss nehmen.
- Wände nicht schräg, keine Rundungen; für ein schräg stehendes Haus das ganze Gebäude mit `r` drehen. Mehrere Gebäude nebeneinander sind kein Problem.
- Echte Gebäude (z. B. eine Schule) nur mit Grundrissen und Höhen, die der Vorschlag mitbringt – fehlen sie: `rueckfrage`. **Keine Namen von echten Personen** (Lehrer, Schüler, Angestellte) an Türen, Schildern oder in Texten.

## 7. Grenzen & Sicherheit

- Mods enthalten **nur Daten** (JSON, OBJ, Bilder) – kein Programmcode. Das hält Mitspieler sicher.
- Max. 64 Waffen und 32 Karten je Mod, 16 aktive Mods, 6000 Objekte je Karte (bis Spielversion 26: 3000), 64 MB je ZIP.
- Flugzeuge, Boote, eigene Spielmodi, Soundeffekte oder Skripte gehen (noch) nicht. Ab Spielversion 36 gibt es Rennen über `rules.race` (6.7) – das ist kein eigener Modus, sondern eine Karten-Regel. Fahrzeuge nur auf Basis vorhandener Bodenfahrzeuge (Fahrverhalten, Sitze, Bordwaffen kommen von der Basis).

## 8. Fehlersuche

- **Prüfen** in der Mod-Liste zeigt alle Fehler mit Pfad, z. B. `weapons[1].stats.rpm: Zahl von 10 bis 3000`.
- „Datei fehlt im Paket“: Pfad in `mod.json` muss genau zum Pfad im ZIP passen (Groß-/Kleinschreibung!).
- Visier nicht in der Bildmitte: `info.sight` muss genau auf Kimme (`rear`, `x`, `y`) und Korn (`front`) zeigen.
- Waffe sitzt schief in der Hand (OBJ): `"fit": "base"` verwenden und das OBJ mit Lauf nach −Z exportieren (Blender: Export „Forward −Z, Up Y“).
- Karte ohne Spawns: bei `keepGenerated: false` mindestens je einen `spawnA` und `spawnB` setzen.
- Änderst du eine installierte Mod, installiere die neue ZIP und hake sie statt der alten an (gleiche `id` darf nur einmal aktiv sein).
