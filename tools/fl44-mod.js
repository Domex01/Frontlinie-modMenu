#!/usr/bin/env node
// Frontlinie 1944 – Mods ausserhalb des Spiels pruefen und packen (gleiche Regeln wie im Spiel, Referenz aus baukasten/referenz)
//   node tools/fl44-mod.js validate mods/<id>/src
//   node tools/fl44-mod.js pack mods/<id>/src [--suggestion 12]   -> mods/<id>/<id>-<version>.zip + Eintrag in index.json
// Erzeugt aus 25_mods.js (Spiel v21). Nach einem Spiel-Update den Baukasten neu herunterladen und dieses Werkzeug neu erzeugen lassen.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), REF = p => JSON.parse(fs.readFileSync(path.join(ROOT, 'baukasten/referenz', p), 'utf8'));
// ---- Spiel-Daten als Ersatz (Shims) ----
const RW = REF('waffen.json'), RM = REF('modelle.json'), RO = REF('objekte.json'), RT = REF('welten.json'), RK = REF('klassen.json'), RF = REF('fahrzeuge.json'), RFR = REF('fraktionen.json');
const WEAPONS = {}; for (const w of RW.waffen) WEAPONS[w.id] = Object.assign({ id: w.id, slot: w.slot, faction: w.faction, sound: w.sound, model: w.model, cls: w.cls, projectile: w.projectile }, w.stats);
const CLASSES = {}; for (const [k, c] of Object.entries(RK)) CLASSES[k] = { primaries: c.primaries };
const OBJ_BUILD = Object.fromEntries(RO.alleTypen.map(t => [t, 1])), POINT_TYPES = Object.fromEntries(RO.punkte.map(t => [t, 1])), ED_PALETTE = {};
const THEMES = Object.fromEntries(RT.welten.map(w => [w.id, { size: w.festeGroesse || 0 }])), MAP_SIZES = RT.groessen, TIMES = RT.zeiten, WEATHERS = RT.wetter;
const VEH_TYPES = {}, VEH_MODELS = {}; for (const v of RF.fahrzeuge) { VEH_TYPES[v.id] = Object.assign({ name: v.name, turret: v.turm ? {} : null, seats: v.sitze.map(s => ({ type: s.typ })) }, v.stats); VEH_MODELS[v.id] = 1; }
const FACTIONS = Object.fromEntries(Object.keys(RFR.fraktionen).map(k => [k, {}])), VEH_PAINT = Object.fromEntries(RFR.fahrzeugLackierungen.map(k => [k, {}]));
const GunMats = Object.fromEntries(RM.waffenMaterialien.map(k => [k, () => 0]));
// ---- aus 25_mods.js ----
const MOD_FORMAT = 1;

const MOD_ID_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;

const MOD_SUB_RE = /^[a-z0-9][a-z0-9_]{1,23}$/;

const MOD_WSTATS = {
  dmg: [1, 1000, 'Grundschaden je Treffer (Rumpf)'], head: [0.5, 6, 'Kopfschuss-Faktor'], legMul: [0.1, 2, 'Bein-Faktor'],
  r1: [1, 1000, 'bis hier voller Schaden (m)'], r2: [1, 2000, 'ab hier minDmg (m)'], minDmg: [0, 1000, 'Schaden auf große Entfernung'],
  rpm: [10, 3000, 'Schuss pro Minute'], mag: [1, 999, 'Magazin'], reserve: [0, 5000, 'Reservemunition'], reload: [0.1, 15, 'Nachladezeit (s)'],
  bolt: [0.1, 5, 'Repetierzeit (s, nur mode bolt)'], pump: [0.1, 5, 'Pumpzeit (s, nur mode pump)'],
  spreadHip: [0, 30, 'Streuung aus der Hüfte (Grad)'], spreadAds: [0, 30, 'Streuung beim Zielen (Grad)'], recoilV: [0, 30, 'Rückstoß hoch (Grad)'], recoilH: [0, 30, 'Rückstoß seitlich (Grad)'],
  adsZoom: [1, 16, 'Zoom beim Zielen'], adsTime: [0, 3, 'Zeit bis Zielen (s)'], move: [0.2, 1.5, 'Laufgeschwindigkeit (1 = normal)'], pellets: [1, 40, 'Schrotkugeln je Schuss'], pelletSpread: [0, 30, 'Schrotstreuung (Grad)']
};

const MOD_WMODES = ['semi', 'auto', 'bolt', 'pump'];

const MOD_COLL_MATS = ['wood', 'stone', 'metal'];

const MOD_PSTATS = { speed: [10, 400, 'Fluggeschwindigkeit (m/s)'], dmg: [1, 1000, 'Explosionsschaden'], radius: [0.5, 20, 'Explosionsradius (m)'], grav: [0, 40, 'Fallbeschleunigung'] };

const MOD_VSTATS = { hp: [50, 5000, 'Lebenspunkte'], maxF: [2, 90, 'Höchstgeschwindigkeit vorwärts (m/s)'], maxR: [1, 30, 'rückwärts (m/s)'], acc: [0.5, 40, 'Beschleunigung'], brake: [1, 60, 'Bremsen'], turn: [0.2, 3, 'Lenkung'], roll: [0.2, 10, 'Rollwiderstand'] };

const MOD_VARMOR = ['light', 'medium', 'heavy'];

const MOD_VMATS = ['paint', 'dark', 'tire', 'steel', 'seat', 'canvas', 'planks', 'lamp', 'glass'];

const modGround = () => Object.keys(VEH_TYPES).filter(k => { const D = VEH_TYPES[k]; return D && !D.air && !D.boat && !/boot/.test(k) && VEH_MODELS[k] && !(D.mod); });

function modNormPath(p) { return String(p).replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\/{2,}/g, '/'); }
async function modUnzip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let e = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Keine gültige ZIP-Datei');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  if (n > 4000) throw new Error('Zu viele Dateien im ZIP (max. 4000)');
  const files = new Map(); let total = 0;
  for (let k = 0; k < n; k++) {
    if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP-Verzeichnis beschädigt');
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const name = modNormPath(_td.decode(u8.subarray(p + 46, p + 46 + nl))); p += 46 + nl + xl + cl;
    if (!name || name.endsWith('/') || /(^|\/)(__MACOSX|\.DS_Store)/.test(name)) continue;
    if (name.split('/').includes('..')) throw new Error('Ungültiger Pfad im ZIP: ' + name);
    if (flags & 1) throw new Error('Verschlüsselte ZIP-Dateien werden nicht unterstützt');
    if (csize === 0xffffffff || usize === 0xffffffff) throw new Error('ZIP64 wird nicht unterstützt (Datei zu groß)');
    if (lho + 30 > u8.length || dv.getUint32(lho, true) !== 0x04034b50) throw new Error('ZIP-Eintrag beschädigt: ' + name);
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true), raw = u8.subarray(start, start + csize);
    if (raw.length !== csize) throw new Error('ZIP abgeschnitten: ' + name);
    total += usize; if (total > MOD_MAX_UNZIP) throw new Error('Entpackt zu groß (max. 256 MB)');
    let data;
    if (method === 0) data = raw.slice(); else if (method === 8) data = await modInflate(raw); else throw new Error(`${name}: Packverfahren ${method} nicht unterstützt (normales ZIP mit „Deflate“ verwenden)`);
    if (data.length !== usize) throw new Error('ZIP-Eintrag hat falsche Größe: ' + name);
    files.set(name, data);
  }
  // ZIP eines Ordners: gemeinsamen Oberordner abschneiden, wenn mod.json darin liegt
  if (!files.has('mod.json')) {
    const mj = [...files.keys()].filter(f => /(^|\/)mod\.json$/.test(f)).sort((a, b) => a.length - b.length)[0];
    if (mj) { const pre = mj.slice(0, -8), out = new Map(); for (const [k, v] of files) if (k.startsWith(pre)) out.set(k.slice(pre.length), v); return out; }
  }
  return files;
}

function modKnown() {
  const factions = new Set(), sounds = new Set(), models = new Set();
  for (const w of Object.values(WEAPONS)) { if (w.faction) factions.add(w.faction); if (w.sound) sounds.add(w.sound); if (w.model && !w.mod) models.add(w.model); }
  const objTypes = new Set([...Object.keys(OBJ_BUILD), ...Object.keys(POINT_TYPES)]); for (const g of Object.values(ED_PALETTE)) for (const it of g) objTypes.add(it.t);
  objTypes.delete('modprop');
  return { factions, sounds, models, objTypes, themes: Object.keys(THEMES).filter(k => k !== 'training' && !THEMES[k].hidden) };
}

function modValidate(man, files) {
  const E = [], W = [], K = modKnown(), has = f => files.has(modNormPath(f));
  const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
  const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
  if (!man || typeof man !== 'object' || Array.isArray(man)) return { errors: ['mod.json: kein JSON-Objekt'], warnings: [] };
  if (man.format !== MOD_FORMAT) E.push(`format: muss ${MOD_FORMAT} sein`);
  if (!MOD_ID_RE.test(man.id || '')) E.push('id: 2–32 Zeichen, nur a–z, 0–9, _ und - (z. B. "dominik-panzerpack")');
  if (!str(man.name, 60)) E.push('name: Pflichtfeld, max. 60 Zeichen');
  if (man.version != null && !str(String(man.version), 20)) E.push('version: max. 20 Zeichen');
  for (const k of Object.keys(man)) if (!['format', 'id', 'name', 'version', 'author', 'description', 'weapons', 'maps', 'props', 'vehicles', 'skins'].includes(k)) W.push(`${k}: unbekanntes Feld, wird ignoriert`);
  const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  // Fahrzeuge
  const vehicles = Array.isArray(man.vehicles) ? man.vehicles : [], vIds = new Set(), ground = modGround();
  if (man.vehicles != null && !Array.isArray(man.vehicles)) E.push('vehicles: muss eine Liste sein');
  if (vehicles.length > 32) E.push('vehicles: höchstens 32 Fahrzeuge je Paket');
  vehicles.forEach((v, i) => {
    const P = `vehicles[${i}]`;
    if (!v || typeof v !== 'object') { E.push(P + ': kein Objekt'); return; }
    if (!MOD_SUB_RE.test(v.id || '')) E.push(P + '.id: 2–24 Zeichen, a–z, 0–9, _'); else if (vIds.has(v.id)) E.push(P + '.id: doppelt'); else vIds.add(v.id);
    const B = ground.includes(v.base) ? VEH_TYPES[v.base] : null;
    if (!B) E.push(P + `.base: vorhandenes Bodenfahrzeug (siehe referenz/fahrzeuge.json), nicht "${v.base}"`);
    if (!str(v.name, 40)) E.push(P + '.name: Pflichtfeld, max. 40 Zeichen');
    if (v.stats != null) { if (typeof v.stats !== 'object') E.push(P + '.stats: Objekt'); else for (const [k, x] of Object.entries(v.stats)) { if (k === 'armor') { if (!MOD_VARMOR.includes(x)) E.push(P + '.stats.armor: ' + MOD_VARMOR.join(', ')); continue; } const Rg = MOD_VSTATS[k]; if (!Rg) { W.push(P + `.stats.${k}: unbekannter Wert, wird ignoriert`); continue; } if (!num(x, Rg[0], Rg[1])) E.push(P + `.stats.${k}: Zahl von ${Rg[0]} bis ${Rg[1]} (${Rg[2]})`); } }
    if (v.paint != null && !hex(v.paint)) E.push(P + '.paint: Farbe "#rrggbb"');
    if (v.seats != null) { if (!Array.isArray(v.seats) || !v.seats.length || (B && v.seats.some(x => !Number.isInteger(x) || x < 0 || x >= B.seats.length))) E.push(P + '.seats: Liste von Sitz-Nummern der Basis (siehe referenz/fahrzeuge.json)'); else if (B && !v.seats.some(x => B.seats[x].type === 'drive')) E.push(P + '.seats: der Fahrersitz muss dabei sein'); }
    const M = v.model;
    if (M != null) {
      if (typeof M !== 'object') E.push(P + '.model: Objekt mit "obj"');
      else {
        if (!str(M.obj, 200) || !/\.obj$/i.test(M.obj)) E.push(P + '.model.obj: Pfad zu einer .obj-Datei'); else if (!has(M.obj)) E.push(P + '.model.obj: Datei fehlt im Paket: ' + M.obj);
        if (B && B.turret) E.push(P + '.model: Fahrzeuge mit Turm (Panzer) können kein eigenes Modell bekommen – nur Werte und Lackierung');
        if (M.texture != null && !has(M.texture)) E.push(P + '.model.texture: Datei fehlt im Paket: ' + M.texture);
        if (M.scale != null && !num(M.scale, 0.01, 20)) E.push(P + '.model.scale: 0,01–20');
        if (M.wheels != null && M.wheels !== 'base' && M.wheels !== 'none' && !(Array.isArray(M.wheels) && M.wheels.length <= 12 && M.wheels.every(w => w && num(w.x, -5, 5) && num(w.y, 0, 3) && num(w.f, -8, 8) && num(w.r, 0.1, 1.5) && num(w.w != null ? w.w : 0.2, 0.05, 1)))) E.push(P + '.model.wheels: "base", "none" oder Liste aus { x, y, f, r, w, steer }');
      }
    }
  });
  // Skins
  if (man.skins != null) {
    const S = man.skins;
    if (typeof S !== 'object' || Array.isArray(S)) E.push('skins: Objekt mit "factions" und/oder "vehiclePaint"');
    else {
      for (const k of Object.keys(S)) if (!['factions', 'vehiclePaint'].includes(k)) W.push(`skins.${k}: unbekannt, wird ignoriert`);
      if (S.factions != null) for (const [fk, c] of Object.entries(S.factions)) {
        if (!FACTIONS[fk]) { E.push(`skins.factions.${fk}: unbekannte Fraktion (${Object.keys(FACTIONS).join(', ')})`); continue; }
        if (!c || typeof c !== 'object') { E.push(`skins.factions.${fk}: Objekt mit Farben`); continue; }
        for (const [k, x] of Object.entries(c)) { if (!['uniform', 'pants', 'helmet', 'gear'].includes(k)) W.push(`skins.factions.${fk}.${k}: unbekannt (uniform, pants, helmet, gear)`); else if (!hex(x)) E.push(`skins.factions.${fk}.${k}: Farbe "#rrggbb"`); }
      }
      if (S.vehiclePaint != null) for (const [k, x] of Object.entries(S.vehiclePaint)) { if (!VEH_PAINT[k]) E.push(`skins.vehiclePaint.${k}: eine von ${Object.keys(VEH_PAINT).join(', ')}`); else if (!hex(x)) E.push(`skins.vehiclePaint.${k}: Farbe "#rrggbb"`); }
    }
  }
  const props = Array.isArray(man.props) ? man.props : [], propIds = new Set();
  if (man.props != null && !Array.isArray(man.props)) E.push('props: muss eine Liste sein');
  props.forEach((p, i) => {
    const P = `props[${i}]`;
    if (!p || typeof p !== 'object') { E.push(P + ': kein Objekt'); return; }
    if (!MOD_SUB_RE.test(p.id || '')) E.push(P + '.id: 2–24 Zeichen, a–z, 0–9, _'); else if (propIds.has(p.id)) E.push(P + '.id: doppelt'); else propIds.add(p.id);
    if (!str(p.obj, 200) || !/\.obj$/i.test(p.obj)) E.push(P + '.obj: Pfad zu einer .obj-Datei im Paket'); else if (!has(p.obj)) E.push(P + '.obj: Datei fehlt im Paket: ' + p.obj);
    if (p.texture != null && (!str(p.texture, 200) || !has(p.texture))) E.push(P + '.texture: Datei fehlt im Paket: ' + p.texture);
    if (p.color != null && !/^#[0-9a-f]{6}$/i.test(p.color)) E.push(P + '.color: Farbe als "#rrggbb"');
    if (p.size != null && !num(p.size, 0.1, 200)) E.push(P + '.size: 0,1–200 (Meter, längste Seite)');
    if (p.material != null && !MOD_COLL_MATS.includes(p.material)) E.push(P + '.material: ' + MOD_COLL_MATS.join(', '));
  });
  const weapons = Array.isArray(man.weapons) ? man.weapons : [], wIds = new Set();
  if (man.weapons != null && !Array.isArray(man.weapons)) E.push('weapons: muss eine Liste sein');
  if (weapons.length > 64) E.push('weapons: höchstens 64 Waffen je Paket');
  weapons.forEach((w, i) => {
    const P = `weapons[${i}]`;
    if (!w || typeof w !== 'object') { E.push(P + ': kein Objekt'); return; }
    if (!MOD_SUB_RE.test(w.id || '')) E.push(P + '.id: 2–24 Zeichen, a–z, 0–9, _'); else if (wIds.has(w.id)) E.push(P + '.id: doppelt'); else wIds.add(w.id);
    const base = WEAPONS[w.base];
    if (!base || !(base.slot === 1 || base.slot === 2) || base.mod) E.push(P + `.base: muss eine vorhandene Hand-Waffe sein (siehe referenz/waffen.json), nicht "${w.base}"`);
    if (!str(w.name, 40)) E.push(P + '.name: Pflichtfeld, max. 40 Zeichen');
    if (w.stats != null) {
      if (typeof w.stats !== 'object') E.push(P + '.stats: muss ein Objekt sein');
      else for (const [k, v] of Object.entries(w.stats)) {
        if (k === 'mode') { if (!MOD_WMODES.includes(v)) E.push(P + '.stats.mode: ' + MOD_WMODES.join(', ')); continue; }
        const R = MOD_WSTATS[k]; if (!R) { W.push(P + `.stats.${k}: unbekannter Wert, wird ignoriert`); continue; }
        if (!num(v, R[0], R[1])) E.push(P + `.stats.${k}: Zahl von ${R[0]} bis ${R[1]} (${R[2]})`);
      }
      const st = Object.assign({}, base || {}, w.stats || {});
      if (st.r2 < st.r1) W.push(P + '.stats: r2 sollte größer als r1 sein');
      if (st.mode === 'bolt' && !st.bolt) W.push(P + '.stats: mode "bolt" ohne "bolt"-Zeit – Basiswert fehlt, 1 s wird angenommen');
    }
    if (w.faction != null && !K.factions.has(w.faction)) E.push(P + '.faction: eine von ' + [...K.factions].join(', '));
    if (w.sound != null && !K.sounds.has(w.sound)) E.push(P + '.sound: einer von ' + [...K.sounds].join(', '));
    if (base && base.slot === 1) {
      if (w.classes != null && (!Array.isArray(w.classes) || w.classes.some(c => !CLASSES[c]))) E.push(P + '.classes: Liste aus ' + Object.keys(CLASSES).join(', '));
      if (w.group != null && !str(w.group, 40)) E.push(P + '.group: Name der Waffengruppe, max. 40 Zeichen');
    }
    const m = w.model;
    if (m != null) {
      if (typeof m === 'string') { if (!K.models.has(m)) E.push(P + '.model: vorhandenes Modell (siehe referenz/modelle.json) oder ein Objekt mit "obj"'); }
      else if (typeof m === 'object' && m.recolor != null) {
        if (!K.models.has(m.base)) E.push(P + '.model.base: vorhandenes Modell (siehe referenz/modelle.json)');
        if (typeof m.recolor !== 'object' || !Object.keys(m.recolor).length) E.push(P + '.model.recolor: { "Material": "#rrggbb" }');
        else for (const [k, x] of Object.entries(m.recolor)) { if (!GunMats[k] || k[0] === '_' || k.startsWith('mod')) E.push(P + `.model.recolor.${k}: Waffenmaterial (siehe referenz/modelle.json → waffenMaterialien)`); else if (!hex(x)) E.push(P + `.model.recolor.${k}: Farbe "#rrggbb"`); }
        if (m.obj != null) E.push(P + '.model: entweder "obj" oder "base" + "recolor", nicht beides');
      }
      else if (typeof m === 'object') {
        if (!str(m.obj, 200) || !/\.obj$/i.test(m.obj)) E.push(P + '.model.obj: Pfad zu einer .obj-Datei'); else if (!has(m.obj)) E.push(P + '.model.obj: Datei fehlt im Paket: ' + m.obj);
        if (m.texture != null && !has(m.texture)) E.push(P + '.model.texture: Datei fehlt im Paket: ' + m.texture);
        if (m.fit != null && !['base', 'none'].includes(m.fit)) E.push(P + '.model.fit: "base" oder "none"');
        if (m.scale != null && !num(m.scale, 0.001, 100)) E.push(P + '.model.scale: 0,001–100');
        if (m.rotY != null && !num(m.rotY, -360, 360)) E.push(P + '.model.rotY: Grad');
        if (m.offset != null && !(Array.isArray(m.offset) && m.offset.length === 3 && m.offset.every(v => num(v, -5, 5)))) E.push(P + '.model.offset: [x, y, z] in Metern');
      } else E.push(P + '.model: Text oder Objekt');
    }
    if (w.info != null && typeof w.info !== 'object') E.push(P + '.info: Objekt');
    const rk = base && base.projectile && !base.projectile.lob && !base.projectile.shell;
    if (w.projectile != null) {
      if (!base || !base.projectile) E.push(P + '.projectile: nur für Waffen mit Geschoss (Raketenwerfer, Granatwerfer)');
      else if (typeof w.projectile !== 'object') E.push(P + '.projectile: Objekt');
      else for (const [k, x] of Object.entries(w.projectile)) { const Rg = MOD_PSTATS[k]; if (!Rg) W.push(P + `.projectile.${k}: unbekannt, wird ignoriert`); else if (!num(x, Rg[0], Rg[1])) E.push(P + `.projectile.${k}: Zahl von ${Rg[0]} bis ${Rg[1]} (${Rg[2]})`); }
    }
    if (w.guided != null) {
      if (!rk) E.push(P + '.guided: nur für Raketenwerfer (Basis z. B. bazooka, panzerschreck)');
      else if (!w.guided || typeof w.guided !== 'object' || !num(w.guided.turn, 5, 240) || (w.guided.time != null && !num(w.guided.time, 0.5, 20))) E.push(P + '.guided: { "turn": 5–240 Grad/s, "time": 0,5–20 s }');
    }
  });
  const maps = Array.isArray(man.maps) ? man.maps : [], mIds = new Set();
  if (man.maps != null && !Array.isArray(man.maps)) E.push('maps: muss eine Liste sein');
  if (maps.length > 32) E.push('maps: höchstens 32 Karten je Paket');
  maps.forEach((m, i) => {
    const P = `maps[${i}]`;
    if (!m || typeof m !== 'object') { E.push(P + ': kein Objekt'); return; }
    if (!MOD_SUB_RE.test(m.id || '')) E.push(P + '.id: 2–24 Zeichen, a–z, 0–9, _'); else if (mIds.has(m.id)) E.push(P + '.id: doppelt'); else mIds.add(m.id);
    if (!str(m.name, 40)) E.push(P + '.name: Pflichtfeld, max. 40 Zeichen');
    if (!K.themes.includes(m.theme)) E.push(P + '.theme: eines von ' + K.themes.join(', '));
    else if (THEMES[m.theme].size && m.size != null) W.push(P + `.size: die Welt "${m.theme}" hat eine feste Größe (${THEMES[m.theme].size} m), size wird ignoriert`);
    if (m.size != null && !(MAP_SIZES[m.size] || num(m.size, 96, 512))) E.push(P + '.size: "small", "medium", "large" oder Meter (96–512)');
    for (const k of ['density', 'vegetation', 'cover']) if (m[k] != null && !num(m[k], 0, 1)) E.push(P + `.${k}: 0–1`);
    if (m.seed != null && !num(m.seed, 1, 2 ** 31)) E.push(P + '.seed: ganze Zahl ab 1');
    if (m.time != null && !TIMES[m.time]) E.push(P + '.time: ' + Object.keys(TIMES).join(', '));
    if (m.weather != null && !WEATHERS[m.weather]) E.push(P + '.weather: ' + Object.keys(WEATHERS).join(', '));
    const half = (THEMES[m.theme] && THEMES[m.theme].size || (typeof m.size === 'number' ? m.size : MAP_SIZES[m.size] || 200)) / 2;
    if (m.heightmap != null) {
      const H = m.heightmap;
      if (!H || typeof H !== 'object' || !str(H.image, 200) || !has(H.image)) E.push(P + '.heightmap.image: Bilddatei (PNG) im Paket');
      if (H && (!num(H.min, -100, 300) || !num(H.max, -100, 300) || H.max < H.min)) E.push(P + '.heightmap: min und max (Meter, max ≥ min)');
      if (H && H.mode != null && !['replace', 'add'].includes(H.mode)) E.push(P + '.heightmap.mode: "replace" oder "add"');
      if (m.keepGenerated !== false) W.push(P + ': Höhenbild mit erzeugten Objekten – Häuser können schweben oder einsinken. Tipp: "keepGenerated": false');
    }
    if (m.remove != null && (!Array.isArray(m.remove) || m.remove.some(r => !r || !num(r.x, -600, 600) || !num(r.z, -600, 600) || !num(r.r, 0.5, 600)))) E.push(P + '.remove: Liste aus { "x", "z", "r" }');
    const objs = m.objects == null ? [] : m.objects;
    if (!Array.isArray(objs)) E.push(P + '.objects: muss eine Liste sein');
    else {
      if (objs.length > 3000) E.push(P + '.objects: höchstens 3000');
      let spawns = { A: 0, B: 0, DM: 0 };
      objs.forEach((o, j) => {
        const Q = `${P}.objects[${j}]`;
        if (!o || typeof o !== 'object') { E.push(Q + ': kein Objekt'); return; }
        if (o.t === 'prop') { if (!propIds.has(o.model)) E.push(Q + `.model: kein Objekt "${o.model}" unter props`); if (o.size != null && !num(o.size, 0.1, 200)) E.push(Q + '.size: 0,1–200'); if (o.ry != null && !num(o.ry, -720, 720)) E.push(Q + '.ry: Grad'); }
        else if (!K.objTypes.has(o.t)) E.push(Q + `.t: unbekannter Typ "${o.t}" (siehe referenz/objekte.json)`);
        if (o.t === 'vehicle' && o.v != null && !vIds.has(o.v) && !ground.includes(o.v)) E.push(Q + `.v: Fahrzeug "${o.v}" gibt es weder in dieser Mod noch im Spiel (siehe referenz/fahrzeuge.json)`);
        if (!num(o.x, -half + 1, half - 1) || !num(o.z, -half + 1, half - 1)) E.push(Q + `: x und z müssen innerhalb ±${half - 1} liegen`);
        if (o.r != null && !(Number.isInteger(o.r) && o.r >= 0 && o.r <= 3)) E.push(Q + '.r: Vierteldrehung 0–3');
        if (o.t === 'spawnA') spawns.A++; if (o.t === 'spawnB') spawns.B++; if (o.t === 'spawnDM') spawns.DM++;
      });
      if (m.keepGenerated === false && (!spawns.A || !spawns.B)) E.push(P + ': ohne erzeugte Objekte braucht die Karte mindestens je einen spawnA und spawnB (für Deathmatch auch spawnDM)');
      else if (m.keepGenerated === false && !spawns.DM) W.push(P + ': kein spawnDM – Deathmatch nutzt dann die Team-Spawns');
    }
  });
  if (!weapons.length && !maps.length && !props.length && !vehicles.length && man.skins == null) W.push('Das Paket ist leer');
  return { errors: E, warnings: W };
}

// ---- Dateien ----
function readDir(dir) { const out = new Map(); (function walk(d, pre) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; const p = path.join(d, e.name), r = pre + e.name; if (e.isDirectory()) walk(p, r + '/'); else out.set(r, fs.readFileSync(p)); } })(dir, ''); return out; }
function check(dir) {
  const files = readDir(dir); if (!files.has('mod.json')) throw new Error('mod.json fehlt in ' + dir);
  let man; try { man = JSON.parse(files.get('mod.json').toString('utf8').replace(/^﻿/, '')); } catch (e) { throw new Error('mod.json ist kein gültiges JSON: ' + e.message); }
  const r = modValidate(man, files);
  for (const [f, d] of files) if (/\.obj$/i.test(f) && !/^f\s/m.test(d.toString('utf8'))) r.errors.push(f + ': keine Flächen (f-Zeilen)');
  const total = [...files.values()].reduce((s, d) => s + d.length, 0); if (total > 60 * 1024 * 1024) r.errors.push('Zu groß (über 60 MB)');
  return { man, files, r };
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return b => { let c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; })();
function zip(files) { // feste Zeitstempel -> gleiche Eingabe = gleiche ZIP (gleiche Pruefsumme)
  const parts = [], cen = []; let off = 0;
  for (const [name, data] of [...files].sort((a, b) => a[0] < b[0] ? -1 : 1)) {
    const nm = Buffer.from(name), def = zlib.deflateRawSync(data, { level: 9 }), crc = CRC(data), dt = (44 << 25) | (1 << 21) | (1 << 16);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(dt, 10); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(def.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(dt, 12); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(def.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, nm, def); cen.push(ch, nm); off += 30 + nm.length + def.length;
  }
  const c = Buffer.concat(cen), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.size, 8); end.writeUInt16LE(files.size, 10); end.writeUInt32LE(c.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, c, end]);
}
function report(dir, r) {
  console.log(`Prüfe ${dir}`);
  for (const e of r.errors) console.log('  ✗ ' + e); for (const w of r.warnings) console.log('  • ' + w);
  console.log(r.errors.length ? `${r.errors.length} Fehler` : 'OK – keine Fehler');
}
const [cmd, dir, ...rest] = process.argv.slice(2);
if (!cmd || !dir || !['validate', 'pack'].includes(cmd)) { console.log('node tools/fl44-mod.js validate|pack <ordner mit mod.json> [--suggestion N]'); process.exit(2); }
const { man, files, r } = check(dir); report(dir, r);
if (r.errors.length) process.exit(1);
if (cmd === 'pack') {
  const si = rest.indexOf('--suggestion'), sug = si >= 0 ? parseInt(rest[si + 1], 10) || null : null;
  const ver = String(man.version || '1').replace(/[^\w.-]/g, '_'), rel = `mods/${man.id}/${man.id}-${ver}.zip`, buf = zip(files);
  fs.mkdirSync(path.join(ROOT, 'mods', man.id), { recursive: true }); fs.writeFileSync(path.join(ROOT, rel), buf);
  const ip = path.join(ROOT, 'index.json'), idx = fs.existsSync(ip) ? JSON.parse(fs.readFileSync(ip, 'utf8')) : { format: 1, mods: [] };
  const old = idx.mods.find(m => m.id === man.id);
  const entry = { id: man.id, name: man.name, version: String(man.version || ''), author: man.author || '', description: man.description || '', file: rel, size: buf.length,
    sha256: crypto.createHash('sha256').update(buf).digest('hex'), weapons: (man.weapons || []).length, maps: (man.maps || []).length, props: (man.props || []).length,
    suggestion: sug || (old && old.suggestion) || null, created: (old && old.created) || new Date().toISOString(), updated: new Date().toISOString() };
  idx.mods = idx.mods.filter(m => m.id !== man.id); idx.mods.unshift(entry); idx.updated = entry.updated;
  fs.writeFileSync(ip, JSON.stringify(idx, null, 2) + '\n');
  console.log(`Gepackt: ${rel} (${buf.length} Bytes, sha256 ${entry.sha256.slice(0, 12)}…) – index.json aktualisiert`);
}
