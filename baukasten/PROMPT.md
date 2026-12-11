# Prompt-Vorlage für Claude oder Antigravity

Lade den ganzen Ordner `fl44-mod-baukasten` mit hoch (oder öffne ihn in Antigravity als Arbeitsordner) und schreib dann zum Beispiel:

---

Du baust eine Mod für mein Browser-Spiel „Frontlinie 1944“.
Halte dich **genau** an `MODDING.md`. Benutze nur Werte, Typen und IDs aus den Dateien in `referenz/` und prüfe die `mod.json` gegen `mod.schema.json`. `beispiel-mod/` zeigt eine funktionierende Mod.

Meine Mod:
- id: `<meine-mod-id>`, Name: `<Name>`
- Waffen: <z. B. „eine schwere Variante der MP 40 mit 40-Schuss-Magazin, langsamer, mehr Schaden, für Sturm-Klasse“ – Modell mit dem Waffen-Baukasten (`kit`), realistisch und im Detail der Spielwaffen>
- Fahrzeuge: <z. B. „Opel Blitz mit Flak-Aufbau, Basis blitz, mit `from: base` und Anbauten; 1 pro Team zu Rundenbeginn (`spawn`)“>
- Objekte: <z. B. „ein Holz-Wachturm, eine Funkstation mit Antenne“ – als OBJ, Lauf/Ausrichtung laut MODDING.md, Farben per usemtl>
- Karten: <z. B. „Theme africa, Größe 200, Oase in der Mitte (remove-Kreis), meine Objekte darum, Spawns im Westen/Osten“>

Liefere:
1. die komplette `mod.json`,
2. alle OBJ-Dateien (und ggf. Bilder) mit den Pfaden aus der `mod.json`,
3. eine kurze Liste, was ich im Spiel testen soll.

Wenn ich dir einen Prüfbericht aus dem Spiel gebe („Prüfen“-Knopf), behebe genau diese Fehler.

---

Tipps:
- Antigravity kann die Dateien direkt in einen Ordner schreiben – den Ordner dann als ZIP packen und ins Spiel ziehen.
- Bei Claude: Dateien herunterladen, in einen Ordner legen (`mod.json` oben, Modelle in `models/`), als ZIP packen.
- Waffen und Fahrzeuge am besten mit dem Baukasten (`kit`) bauen lassen – dann passen Materialien, Hände und Visier.
- Für Waffen-OBJs zuerst mit `"fit": "base"` testen. Sitzt etwas schief, nur `offset` anpassen lassen.
