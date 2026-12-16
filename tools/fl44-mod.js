#!/usr/bin/env node
// Frontlinie 1944 – Mods ausserhalb des Spiels pruefen und packen (gleiche Regeln wie im Spiel, Referenz aus baukasten/referenz)
//   node tools/fl44-mod.js validate mods/<id>/src
//   node tools/fl44-mod.js pack mods/<id>/src [--suggestion 12]   -> mods/<id>/<id>-<version>.zip + Eintrag in index.json
// Erzeugt aus 25_mods.js (Spiel v21), ergaenzt bis Spielversion 36 (rules.race, Kartenobjekt building). Nach einem Spiel-Update den Baukasten neu herunterladen und dieses Werkzeug neu erzeugen lassen.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), REF = p => JSON.parse(fs.readFileSync(path.join(ROOT, 'baukasten/referenz', p), 'utf8'));
// ---- Spiel-Daten als Ersatz (Shims) ----
const RW = REF('waffen.json'), RM = REF('modelle.json'), RO = REF('objekte.json'), RT = REF('welten.json'), RK = REF('klassen.json'), RF = REF('fahrzeuge.json'), RFR = REF('fraktionen.json');
const WEAPONS = {}; for (const w of RW.waffen) WEAPONS[w.id] = Object.assign({ id: w.id, slot: w.slot, faction: w.faction, sound: w.sound, model: w.model, cls: w.cls, projectile: w.projectile }, w.stats);
const CLASSES = {}; for (const [k, c] of Object.entries(RK)) CLASSES[k] = { primaries: c.primaries };
const OBJ_BUILD = Object.fromEntries(RO.alleTypen.concat(['building']).map(t => [t, 1])), POINT_TYPES = Object.fromEntries(RO.punkte.map(t => [t, 1])), ED_PALETTE = {};
const THEMES = Object.fromEntries(RT.welten.map(w => [w.id, { size: w.festeGroesse || 0 }])), MAP_SIZES = RT.groessen, TIMES = RT.zeiten, WEATHERS = RT.wetter;
const VEH_TYPES = {}, VEH_MODELS = {}; for (const v of RF.fahrzeuge) { VEH_TYPES[v.id] = Object.assign({ name: v.name, turret: v.turm ? {} : null, seats: v.sitze.map(s => ({ type: s.typ })) }, v.stats); VEH_MODELS[v.id] = 1; }
const FACTIONS = Object.fromEntries(Object.keys(RFR.fraktionen).map(k => [k, {}])), VEH_PAINT = Object.fromEntries(RFR.fahrzeugLackierungen.map(k => [k, {}]));
const GunMats = Object.fromEntries(RM.waffenMaterialien.map(k => [k, () => 0]));
// ---- aus 25_mods.js ----
const MODES = Object.fromEntries(['dm', 'tdm', 'ctf', 'hq', 'sd', 'mission', 'waves', 'zombie', 'race'].map(k => [k, {}])); // Spielmodi (nur Namen, fuer die Pruefung von map.mode)
const GROUND_TEX_OK = ['grass', 'meadow', 'dirt', 'mud', 'gravel', 'cobble', 'concrete', 'asphalt', 'forestFloor', 'sand', 'sandRock', 'snow', 'snowMud', 'rubbleGround', 'jungleFloor'];

const MOD_FORMAT = 2; // 2: Baukasten-Modelle (kit), Fahrzeug-Spawns; Format-1-Pakete laufen weiter
const MOD_FORMATS = [1, 2];

const MOD_ID_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;

const MOD_SUB_RE = /^[a-z0-9][a-z0-9_]{1,23}$/;

const MOD_WSTATS = {
  dmg: [1, 1000, 'Grundschaden je Treffer (Rumpf)'], head: [0.5, 6, 'Kopfschuss-Faktor'], legMul: [0.1, 2, 'Bein-Faktor'],
  r1: [1, 1000, 'bis hier voller Schaden (m)'], r2: [1, 2000, 'ab hier minDmg (m)'], minDmg: [0, 1000, 'Schaden auf große Entfernung'],
  rpm: [10, 3000, 'Schuss pro Minute'], mag: [1, 999, 'Magazin'], reserve: [0, 5000, 'Reservemunition'], reload: [0.1, 15, 'Nachladezeit (s)'],
  bolt: [0.1, 5, 'Repetierzeit (s, nur mode bolt)'], pump: [0.1, 5, 'Pumpzeit (s, nur mode pump)'],
  spreadHip: [0, 30, 'Streuung aus der Hüfte (Grad)'], spreadAds: [0, 30, 'Streuung beim Zielen (Grad)'], recoilV: [0, 30, 'Rückstoß hoch (Grad)'], recoilH: [0, 30, 'Rückstoß seitlich (Grad)'],
  adsZoom: [1, 16, 'Zoom beim Zielen'], adsTime: [0, 3, 'Zeit bis Zielen (s)'], move: [0.2, 1.5, 'Laufgeschwindigkeit (1 = normal)'], pellets: [1, 40, 'Schrotkugeln je Schuss'], pelletSpread: [0, 30, 'Schrotstreuung (Grad)'],
  vdmg: [0, 3000, 'Schaden gegen Fahrzeuge (Panzerabwehr; sonst 2 × Explosionsschaden)']
};

const MOD_WMODES = ['semi', 'auto', 'bolt', 'pump'];

const MOD_COLL_MATS = ['wood', 'stone', 'metal'];

const MOD_PSTATS = { speed: [10, 400, 'Fluggeschwindigkeit (m/s)'], dmg: [1, 1000, 'Explosionsschaden'], radius: [0.5, 20, 'Explosionsradius (m)'], grav: [0, 40, 'Fallbeschleunigung'] };

const MOD_VSTATS = { hp: [50, 5000, 'Lebenspunkte'], maxF: [2, 90, 'Höchstgeschwindigkeit vorwärts (m/s)'], maxR: [1, 30, 'rückwärts (m/s)'], acc: [0.5, 40, 'Beschleunigung'], brake: [1, 60, 'Bremsen'], turn: [0.2, 3, 'Lenkung'], roll: [0.2, 10, 'Rollwiderstand'] };

const MOD_VARMOR = ['light', 'medium', 'heavy'];

const MOD_VMATS = ['paint', 'dark', 'tire', 'steel', 'seat', 'canvas', 'planks', 'lamp', 'glass'];

const modGround = () => Object.keys(VEH_TYPES).filter(k => { const D = VEH_TYPES[k]; return D && !D.air && !D.boat && !/boot/.test(k) && VEH_MODELS[k] && !(D.mod); });

const MOD_GK_OPS = {
  box: ['m', 'c', 'c', 'c', 'd', 'd', 'd', '?a', '?name', '?a', '?a'],              // f, y, x, Laenge, Hoehe, Breite, Neigung, Teil, Gier, Rollen
  cyl: ['m', 'c', 'c', 'c', 'c', 'r', 'r', '?seg', '?name', '?b'],                  // f0, f1, y, x, r0, r1, Segmente, Teil, offen
  cylX: ['m', 'c', 'c', 'c', 'c', 'r', '?seg', '?name', '?r'],                      // f, y, x0, x1, r
  cylY: ['m', 'c', 'c', 'c', 'c', 'r', '?seg', '?name', '?r'],                      // f, y0, y1, x, r
  prof: ['m', 'pts', 'd', '?c', '?name', '?d', '?b'],                               // Seitenprofil [[f,y],...], Dicke, x, Teil, Fase, rund
  rod: ['m', 'p3', 'p3', 'r', '?seg', '?name'],                                     // von [f,y,x] nach [f,y,x]
  sph: ['m', 'c', 'c', 'c', 'r', '?name', '?r'],                                    // f, y, x, r, Teil, r hoch
  torus: ['m', 'c', 'c', 'c', 'r', 'r', 'a', '?ax', '?a', '?name'],                 // f, y, x, R, Rohr, Bogen, Achse, Drehung
  lathe: ['m', 'pts', 'c', 'c', '?seg', '?name'],                                   // Drehkoerper [[r,f],...] entlang der Laufachse, y, x
  barrel: ['c', 'c', 'c', 'r', 'r', '?m'],                                          // Lauf: f0, f1, y, r0, r1
  frontPost: ['c', 'c', '?hood', '?m', '?c'],                                       // Korn: f, y, Schutz, Material, Spitze
  rearNotch: ['c', 'c', '?d', '?m'],                                                // Kimme: f, y, Breite
  peep: ['c', 'c', '?r', '?m'],                                                     // Lochkimme mittig
  peepX: ['c', 'c', 'c', 'r', 'm'],                                                 // Lochkimme seitlich
  trigGuard: ['c', 'c', 'm', '?r']                                                  // Abzugsbuegel
};

const MOD_GK_PARTS = ['rg', 'mag', 'bolt', 'slide', 'cyl', 'hammer', 'lever', 'pump', 'cover', 'drum', 'trigger', 'belt'];

const MOD_GK_SIGHTS = ['iron', 'peep', 'frame'];

const MOD_VK_OPS = {
  box: ['m', 'c', 'c', 'c', 'd', 'd', 'd', '?part', '?a', '?a', '?a'],             // x, y, f, Breite, Hoehe, Laenge, Teil, Neigung (x), Gier (y), Rollen (z)
  cyl: ['m', 'c', 'c', 'c', 'r', 'd', 'ax', '?part', '?seg', '?r'],                 // x, y, f, r, Laenge, Achse "x"|"y"|"f"|[rx,ry,rz], Teil, Segmente, r am Ende
  rod: ['m', 'p3', 'p3', 'r', '?part', '?seg'],                                     // von [x,y,f] nach [x,y,f]
  prof: ['m', 'pts', 'd', '?c', '?part', '?d'],                                     // Seitenprofil [[f,y],...] ueber die Breite, Mitte x
  plan: ['m', 'pts', 'd', 'c', '?part', '?d'],                                      // Grundriss [[x,f],...] von y bis y+Hoehe
  lathe: ['m', 'pts', 'c', 'c', 'c', '?part', '?seg', '?d', '?d'],                  // Drehkoerper [[r,y],...] um die Hochachse
  loft: ['m', 'rings', '?part'],                                                   // Querschnitte uebereinander [[y, [[x,f],...]], ...] (gleich viele Punkte je Ring)
  ell: ['m', 'c', 'c', 'c', 'd', 'd', 'd', '?part', '?a'],                         // Ellipsoid: x, y, f, Halbachsen x/y/f, Teil, Neigung
  wheel: ['c', 'c', 'c', 'r', 'd', '?wo'],                                          // x, y, f, r, Breite, { steer, spin, tire, hub, hubR }
  decal: ['dk', 'c', 'c', 'c', 'd', 'face', '?part']                               // Abzeichen
};

const MOD_VK_PARTS = ['hull', 'turret', 'gun'];

const MOD_DECALS = ['star', 'cross', 'redstar'];

const MOD_VMATS_X = ['trackL', 'trackR'];

function modKitCheck(ops, kind, P, E) {
  const G = kind === 'gun', spec = G ? MOD_GK_OPS : MOD_VK_OPS, C = G ? 2.5 : 14, D = G ? 3 : 24, R = G ? 0.6 : 4, max = G ? 900 : 1800;
  const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
  const pt2 = (q, lo) => Array.isArray(q) && q.length === 2 && num(q[0], lo, C) && num(q[1], -C, C);
  const matOk = v => G ? (typeof v === 'string' && typeof GunMats[v] === 'function' && v[0] !== '_' && !v.startsWith('mod')) : (MOD_VMATS.includes(v) || MOD_VMATS_X.includes(v) || /^#[0-9a-f]{6}$/i.test(v || ''));
  const T = {
    m: matOk, c: v => num(v, -C, C), d: v => num(v, 0, D), r: v => num(v, 0, R), a: v => num(v, -7, 7), seg: v => Number.isInteger(v) && v >= 3 && v <= 48,
    pts: v => Array.isArray(v) && v.length >= 2 && v.length <= 96 && v.every(q => pt2(q, -C)), p3: v => Array.isArray(v) && v.length === 3 && v.every(x => num(x, -C, C)),
    name: v => MOD_GK_PARTS.includes(v), part: v => MOD_VK_PARTS.includes(v), b: v => typeof v === 'boolean', hood: v => v === 'hood' || v === 'ears' || v === 'none',
    ax: v => G ? ['x', 'y', 'z'].includes(v) : (['x', 'y', 'f'].includes(v) || (Array.isArray(v) && v.length === 3 && v.every(x => num(x, -7, 7)))),
    wo: v => v && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([k, x]) => k === 'steer' || k === 'spin' ? typeof x === 'boolean' : k === 'tire' || k === 'hub' ? matOk(x) : k === 'hubR' ? num(x, 0.1, 1) : false),
    dk: v => MOD_DECALS.includes(v), face: v => ['left', 'right', 'top', 'rear', 'front'].includes(v),
    rings: v => Array.isArray(v) && v.length >= 2 && v.length <= 24 && v.every(r => Array.isArray(r) && r.length === 2 && num(r[0], -C, C) && Array.isArray(r[1]) && r[1].length >= 3 && r[1].length <= 48 && r[1].length === v[0][1].length && r[1].every(q => pt2(q, -C)))
  };
  const L = { m: G ? 'Waffenmaterial (referenz/modelle.json → waffenMaterialien)' : 'Material (' + MOD_VMATS.concat(MOD_VMATS_X).join(', ') + ' oder "#rrggbb")', c: `Zahl ±${C}`, d: `Zahl 0–${D}`, r: `Radius 0–${R}`, a: 'Winkel in rad (±7)', seg: 'ganze Zahl 3–48', pts: 'Liste aus [a, b]-Punkten (2–96)', p3: '[a, b, c]', name: 'Teilname: ' + MOD_GK_PARTS.join(', '), part: 'Teil: ' + MOD_VK_PARTS.join(', '), b: 'true/false', hood: '"hood", "ears" oder "none"', ax: G ? '"x", "y" oder "z"' : '"x", "y", "f" oder [rx, ry, rz]', wo: '{ steer, spin, tire, hub, hubR }', dk: MOD_DECALS.join(', '), face: 'left, right, top, rear, front', rings: '[[y, [[x, f], …]], …] – 2–24 Ringe, je 3–48 Punkte, alle gleich viele' };
  if (!Array.isArray(ops) || !ops.length) { E.push(P + ': Liste aus Bauschritten, z. B. ["box", ...]'); return; }
  if (ops.length > max) { E.push(P + `: höchstens ${max} Bauschritte`); return; }
  let bad = 0;
  ops.forEach((op, i) => {
    if (bad > 12) return;
    const Q = `${P}[${i}]`;
    if (!Array.isArray(op) || typeof op[0] !== 'string' || !spec[op[0]]) { E.push(Q + ': ["' + Object.keys(spec).join('" | "') + '", …]'); bad++; return; }
    const sg = spec[op[0]], args = op.slice(1);
    const need = sg.filter(t => t[0] !== '?').length;
    if (args.length < need || args.length > sg.length) { E.push(`${Q} (${op[0]}): ${need}–${sg.length} Werte erwartet, ${args.length} bekommen`); bad++; return; }
    args.forEach((v, j) => {
      const t = sg[j], opt = t[0] === '?', k = opt ? t.slice(1) : t;
      if (opt && v == null) return;
      if (!T[k](v)) { E.push(`${Q} (${op[0]}), Wert ${j + 1}: ${L[k]}`); bad++; }
    });
  });
}

function modGkInfoCheck(inf, P, E) {
  if (inf == null) return;
  const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
  if (typeof inf !== 'object') { E.push(P + ': Objekt'); return; }
  const S = inf.sight;
  if (S != null && !(S && MOD_GK_SIGHTS.includes(S.type) && num(S.y, -0.5, 0.6) && num(S.rear, -2, 2) && num(S.front, -2, 2) && num(S.eye, 0, 1) && (S.x == null || num(S.x, -0.5, 0.5)))) E.push(P + '.sight: { "type": "' + MOD_GK_SIGHTS.join('" | "') + '", "y", "rear", "front", "eye", "x"? }');
  for (const k of ['grip', 'fore']) if (inf[k] != null && !(Array.isArray(inf[k]) && inf[k].length === 2 && inf[k].every(v => num(v, -2, 2)))) E.push(P + `.${k}: [f, y]`);
  if (inf.muzzle != null && !num(inf.muzzle, -1, 3)) E.push(P + '.muzzle: f der Mündung (−1…3)');
  if (inf.my != null && !num(inf.my, -0.5, 0.5)) E.push(P + '.my: Höhe der Mündung (±0,5)');
  if (inf.launcher != null && typeof inf.launcher !== 'boolean') E.push(P + '.launcher: true/false');
}

function modNormPath(p) { return String(p).replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\/{2,}/g, '/'); }
async function modUnzip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let e = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Keine gültige ZIP-Datei');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  if (n > 4000) throw new Error('Zu viele Dateien im ZIP (max. 4000)');
  const files = new Map(), jobs = []; let total = 0;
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
    if (method !== 0 && method !== 8) throw new Error(`${name}: Packverfahren ${method} nicht unterstützt (normales ZIP mit „Deflate“ verwenden)`);
    // v33: alle Einträge gleichzeitig entpacken (vorher nacheinander – bei Karten mit vielen Dateien dauerte das bis zu einer Minute)
    jobs.push((method === 0 ? Promise.resolve(raw.slice()) : modInflate(raw)).then(data => { if (data.length !== usize) throw new Error('ZIP-Eintrag hat falsche Größe: ' + name); return [name, data]; }));
  }
  for (const [name, data] of await Promise.all(jobs)) files.set(name, data);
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

// ---- v36: Rennen (rules.race) und Gebaeude (building) – gleicher Text wie im Spiel (31_rennen.js, 32_gebaeude.js) ----
const RACE_KEYS = ['start', 'finish', 'checkpoints', 'road', 'vehicles', 'noExit', 'bots', 'laps', 'tuning', 'handicap', 'bonus', 'limit', 'resetPenalty', 'collide'];

// ---- Pruefung (gleicher Text in tools/fl44-mod.js) ----
function raceValidate(R, RP, E, W, half, vehOk, roads) {
  const isN = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b;
  if (!R || typeof R !== 'object' || Array.isArray(R)) { E.push(RP + ': Objekt'); return; }
  for (const k of Object.keys(R)) if (!RACE_KEYS.includes(k)) W.push(RP + `.${k}: unbekannt, wird ignoriert`);
  const pt = (p, q, need) => {
    if (p == null) { if (need) E.push(q + ': Pflicht – { "x", "z", "w" }'); return; }
    if (typeof p !== 'object' || !isN(p.x, -half + 1, half - 1) || !isN(p.z, -half + 1, half - 1)) E.push(q + `: x und z innerhalb ±${half - 1}`);
    if (p && p.w != null && !isN(p.w, 2, 60)) E.push(q + '.w: Breite 2–60 m');
  };
  pt(R.start, RP + '.start', true); pt(R.finish, RP + '.finish', true);
  if (R.start && R.start.yaw != null && !isN(R.start.yaw, -360, 360)) E.push(RP + '.start.yaw: Fahrtrichtung in Grad (0 = Norden/−Z, 90 = Westen/−X, wie ry bei Props)');
  const C = R.checkpoints;
  if (C != null && C !== 'auto' && C !== false) { if (!Array.isArray(C) || C.length > 40) E.push(RP + '.checkpoints: "auto", false oder Liste mit bis zu 40 { "x", "z", "w" }'); else C.forEach((p, i) => pt(p, RP + `.checkpoints[${i}]`, true)); }
  if ((C == null || C === 'auto') && !roads) W.push(RP + '.checkpoints: "auto" braucht eine Straße (road) als Strecke – ohne Straße gibt es nur das Ziel');
  if (R.road != null && !(Number.isInteger(R.road) && R.road >= 0 && R.road < (roads || 0))) E.push(RP + `.road: Nummer der Straße (0 = erstes road-Objekt, es gibt ${roads || 0})`);
  if (!Array.isArray(R.vehicles) || !R.vehicles.length || R.vehicles.length > 8) E.push(RP + '.vehicles: Liste mit 1–8 Fahrzeug-IDs (eigene Mod ohne Vorsilbe oder Spielfahrzeuge)');
  else for (const id of R.vehicles) if (!(typeof id === 'string' && vehOk(id))) E.push(RP + `.vehicles: Fahrzeug "${id}" gibt es weder in dieser Mod noch im Spiel (nur Bodenfahrzeuge)`);
  if (R.noExit != null && typeof R.noExit !== 'boolean') E.push(RP + '.noExit: true/false');
  if (R.bots != null && R.bots !== false) E.push(RP + '.bots: nur false – Bots fahren (noch) keine Rennen');
  if (R.laps != null && !(Number.isInteger(R.laps) && R.laps >= 1 && R.laps <= 10)) E.push(RP + '.laps: 1–10');
  if (R.laps > 1 && R.start && R.finish && Math.hypot(R.start.x - R.finish.x, R.start.z - R.finish.z) > 30) W.push(RP + '.laps: bei mehreren Runden sollten Start und Ziel an derselben Stelle liegen');
  if (R.tuning != null && R.tuning !== false) {
    if (typeof R.tuning !== 'object' || Array.isArray(R.tuning)) E.push(RP + '.tuning: Objekt oder false');
    else for (const [k, v] of Object.entries(R.tuning)) {
      if (!['engine', 'brakes', 'tires', 'weight'].includes(k)) { W.push(RP + `.tuning.${k}: unbekannt (engine, brakes, tires, weight)`); continue; }
      const mx = Array.isArray(v) ? v[1] : v;
      if (!(Array.isArray(v) ? v.length === 2 && v[0] === 0 : true) || !(Number.isInteger(mx) && mx >= 0 && mx <= 5)) E.push(RP + `.tuning.${k}: [0, höchste Stufe 0–5]`);
    }
  }
  for (const k of ['handicap', 'collide']) if (R[k] != null && typeof R[k] !== 'boolean') E.push(RP + `.${k}: true/false`);
  if (R.bonus != null) { const B = R.bonus; if (!B || typeof B !== 'object' || !isN(B.n, 0, 30) || (B.look != null && !['apple', 'edelweiss'].includes(B.look))) E.push(RP + '.bonus: { "n": 0–30, "look": "apple" oder "edelweiss" }'); }
  if (R.limit != null && !isN(R.limit, 2, 30)) E.push(RP + '.limit: Zeitlimit 2–30 Minuten');
  if (R.resetPenalty != null && !isN(R.resetPenalty, 0, 15)) E.push(RP + '.resetPenalty: 0–15 Sekunden');
}
const BLD_WALL = ['plasterWhite', 'plaster', 'plasterGrey', 'plasterSand', 'brick', 'concrete', 'stone', 'planks'];
const BLD_FLOOR = ['concrete', 'planks', 'stone'];
const BLD_SIDES = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

// ---- Pruefung (gleicher Text in tools/fl44-mod.js) ----
function buildingValidate(o, Q, E, W, half) {
  const isN = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b, p2 = (p, lim) => Array.isArray(p) && p.length === 2 && isN(p[0], -lim, lim) && isN(p[1], -lim, lim);
  const KEYS = ['t', 'x', 'z', 'r', 'w', 'd', 'y', 'floors', 'outer', 'walls', 'stairs', 'landings', 'holes', 'roof', 'floor', 'name', 'flat'];
  for (const k of Object.keys(o)) if (!KEYS.includes(k)) W.push(Q + `.${k}: unbekannt, wird ignoriert`);
  if (!isN(o.w, 2, 200) || !isN(o.d, 2, 200)) { E.push(Q + ': w und d (Außenmaße) 2–200 m'); return; }
  const hw = o.w / 2, hd = o.d / 2, lim = Math.max(hw, hd) + 0.01;
  if (o.r != null && !(Number.isInteger(o.r) && o.r >= 0 && o.r <= 3)) E.push(Q + '.r: Vierteldrehung 0–3');
  if (isN(o.x, -half, half) && isN(o.z, -half, half) && (Math.abs(o.x) + Math.max(hw, hd) > half - 1 || Math.abs(o.z) + Math.max(hw, hd) > half - 1)) E.push(Q + ': Gebäude ragt über den Kartenrand');
  if (!Array.isArray(o.floors) || !o.floors.length || o.floors.length > 12 || o.floors.some(f => !isN(f, 2.2, 8))) { E.push(Q + '.floors: Liste der Geschosshöhen von unten, 1–12 Einträge, je 2,2–8 m'); return; }
  const nf = o.floors.length, fOk = f => Number.isInteger(f) && f >= 0 && f < nf, inL = (x, z) => Math.abs(x) <= hw + 0.01 && Math.abs(z) <= hd + 0.01;
  const tot = o.floors.reduce((a, b) => a + b, 0);
  if (o.y != null && !isN(o.y, -500, 4000)) E.push(Q + '.y: Höhe des Erdgeschoss-Fußbodens (Meter, wie das Gelände)');
  if (o.roof != null && !['flat', 'none'].includes(o.roof)) E.push(Q + '.roof: "flat" oder "none"');
  if (o.floor != null && !BLD_FLOOR.includes(o.floor)) E.push(Q + '.floor: ' + BLD_FLOOR.join(', '));
  const ops = (L, q, len, win) => { if (L == null) return; if (!Array.isArray(L) || L.length > 60 || L.some(a => !Array.isArray(a) || a.length < 2 || !isN(a[0], 0, len) || !isN(a[1], 0.5, win ? 6 : 8) || a[0] - a[1] / 2 < -0.01 || a[0] + a[1] / 2 > len + 0.01)) E.push(q + `: Liste [Mitte ab Wandanfang, Breite] innerhalb der Wand (0–${Math.round(len * 100) / 100} m)`); };
  if (o.outer != null && o.outer !== false) {
    const U = o.outer;
    if (typeof U !== 'object') E.push(Q + '.outer: Objekt oder false');
    else {
      if (U.th != null && !isN(U.th, 0.1, 1.5)) E.push(Q + '.outer.th: Wandstärke 0,1–1,5 m');
      if (U.s != null && !BLD_WALL.includes(U.s)) E.push(Q + '.outer.s: ' + BLD_WALL.join(', '));
      if (U.win != null && !(U.win === 0 || isN(U.win, 1.5, 20))) E.push(Q + '.outer.win: Fensterabstand 1,5–20 m oder 0 (keine Fenster)');
      if (U.entrances != null && (!Array.isArray(U.entrances) || U.entrances.some(e => !Array.isArray(e) || e.length < 3 || !BLD_SIDES[e[0]] || !isN(e[1], 0, ['n', 's'].includes(e[0]) ? o.w : o.d) || !isN(e[2], 0.8, 8)))) E.push(Q + '.outer.entrances: Liste ["n"|"e"|"s"|"w", Mitte ab der Ecke bei −x bzw. −z, Breite 0,8–8]');
    }
  }
  if (o.walls != null) {
    if (!Array.isArray(o.walls) || o.walls.length > 400) E.push(Q + '.walls: Liste mit bis zu 400 Wänden');
    else o.walls.forEach((w, i) => {
      const q = Q + `.walls[${i}]`;
      if (!w || typeof w !== 'object' || !p2(w.a, lim) || !p2(w.b, lim) || !inL(w.a[0], w.a[1]) || !inL(w.b[0], w.b[1])) { E.push(q + ': a und b = [x, z] im Gebäude (Mitte = 0, 0)'); return; }
      if (Math.abs(w.a[0] - w.b[0]) > 0.01 && Math.abs(w.a[1] - w.b[1]) > 0.01) { E.push(q + ': Wände nur parallel zu den Gebäudeseiten (a und b gleiches x oder gleiches z)'); return; }
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (len < 0.2) E.push(q + ': zu kurz');
      if (w.f != null && w.f !== 'all' && !fOk(w.f) && !(Array.isArray(w.f) && w.f.length === 2 && fOk(w.f[0]) && fOk(w.f[1]) && w.f[0] <= w.f[1])) E.push(q + `.f: Geschoss 0–${nf - 1}, [von, bis] oder "all"`);
      if (w.th != null && !isN(w.th, 0.05, 1.5)) E.push(q + '.th: 0,05–1,5 m');
      if (w.s != null && !BLD_WALL.includes(w.s)) E.push(q + '.s: ' + BLD_WALL.join(', '));
      ops(w.doors, q + '.doors', len); ops(w.win, q + '.win', len, true);
    });
  }
  const yR = v => isN(v, -0.01, tot + 0.01);
  if (o.stairs != null) {
    if (!Array.isArray(o.stairs) || o.stairs.length > 40) E.push(Q + '.stairs: Liste mit bis zu 40 Treppenläufen');
    else o.stairs.forEach((s, i) => {
      const q = Q + `.stairs[${i}]`;
      if (!s || typeof s !== 'object' || !isN(s.x, -hw, hw) || !isN(s.z, -hd, hd)) { E.push(q + ': x und z im Gebäude'); return; }
      if (!isN(s.w, 0.6, 6) || !isN(s.l, 0.8, 30)) E.push(q + ': w (Breite 0,6–6 m) und l (Lauflänge 0,8–30 m)');
      if (!BLD_SIDES[s.dir]) E.push(q + '.dir: Richtung nach oben "n" (−z), "s" (+z), "e" (+x) oder "w" (−x)');
      const byF = s.from != null || s.to != null;
      if (byF ? !(fOk(s.from) && Number.isInteger(s.to) && s.to > s.from && s.to <= nf) : !(yR(s.y0) && yR(s.y1) && s.y1 > s.y0)) E.push(q + `: from/to (Geschosse, to ≤ ${nf} = Dach) oder y0/y1 (Höhe über dem Erdgeschoss-Fußboden, 0–${Math.round(tot * 100) / 100})`);
      else { const rise = byF ? o.floors.slice(s.from, s.to).reduce((a, b) => a + b, 0) : s.y1 - s.y0; if (isN(s.l, 0.8, 30) && rise / s.l > 1.0) W.push(q + `: sehr steil (${Math.round(rise / s.l * 100)} % – üblich sind 50–65 %)`); }
    });
  }
  if (o.landings != null && (!Array.isArray(o.landings) || o.landings.length > 40 || o.landings.some(p => !p || !isN(p.x, -hw, hw) || !isN(p.z, -hd, hd) || !isN(p.w, 0.5, 20) || !isN(p.d, 0.5, 20) || !yR(p.y)))) E.push(Q + '.landings: Liste { x, z, w, d, y } (Podest, y = Höhe über dem Erdgeschoss-Fußboden)');
  if (o.holes != null && (!Array.isArray(o.holes) || o.holes.length > 60 || o.holes.some(p => !p || !Number.isInteger(p.f) || p.f < 1 || p.f > nf || !isN(p.x, -hw, hw) || !isN(p.z, -hd, hd) || !isN(p.w, 0.3, 100) || !isN(p.d, 0.3, 100)))) E.push(Q + `.holes: Liste { f (1–${nf}), x, z, w, d } – Deckenöffnung`);
}

function modValidate(man, files) {
  const E = [], W = [], K = modKnown(), has = f => files.has(modNormPath(f));
  const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
  const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
  if (!man || typeof man !== 'object' || Array.isArray(man)) return { errors: ['mod.json: kein JSON-Objekt'], warnings: [] };
  if (!MOD_FORMATS.includes(man.format)) E.push(`format: ${MOD_FORMATS.join(' oder ')} (aktuell ${MOD_FORMAT})`);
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
    if (v.spawn != null) {
      const S = v.spawn;
      if (!S || typeof S !== 'object' || !(Number.isInteger(S.perTeam) && S.perTeam >= 0 && S.perTeam <= 4)) E.push(P + '.spawn: { "perTeam": 0–4, "factions": [...]? } – so viele stehen zu Rundenbeginn auf jeder Karte an jeder Basis');
      else if (S.factions != null && !(Array.isArray(S.factions) && S.factions.length && S.factions.every(f => FACTIONS[f]))) E.push(P + '.spawn.factions: Liste aus ' + Object.keys(FACTIONS).join(', '));
    }
    if (v.seatPos != null) { const n = Array.isArray(v.seats) ? v.seats.length : B ? B.seats.length : 0; if (!Array.isArray(v.seatPos) || v.seatPos.length !== n || v.seatPos.some(q => q != null && !(Array.isArray(q) && (q.length === 3 || q.length === 4) && q.slice(0, 3).every(x => num(x, -14, 14)) && (q.length === 3 || num(q[3], 0.3, 3))))) E.push(P + `.seatPos: ${n} Einträge [x, y, f] oder [x, y, f, Augenhöhe] (oder null) – je Sitz`); }
    if (v.driverCam != null && !(Array.isArray(v.driverCam) && v.driverCam.length === 3 && v.driverCam.every(x => num(x, -14, 14)))) E.push(P + '.driverCam: [x, y, f] – Augenpunkt des Fahrers');
    const M = v.model;
    if (M != null && typeof M === 'object' && M.kit != null) {
      modKitCheck(M.kit, 'veh', P + '.model.kit', E);
      if (M.from != null && M.from !== 'base') E.push(P + '.model.from: "base" (Grundmodell der Basis erweitern) oder weglassen');
      if (B && B.turret && M.from !== 'base' && !(Array.isArray(M.kit) && M.kit.some(o => Array.isArray(o) && (o.includes('turret') || o.includes('gun'))))) W.push(P + '.model: die Basis hat einen Turm – Teile mit "turret"/"gun" anlegen oder "from": "base"');
      if (M.obj != null) E.push(P + '.model: "kit" nicht zusammen mit "obj"');
      if (M.boxes != null && !(Array.isArray(M.boxes) && M.boxes.length && M.boxes.length <= 8 && M.boxes.every(b => Array.isArray(b) && b.length === 6 && b.every(x => num(x, -14, 14))))) E.push(P + '.model.boxes: Liste aus [x0, y0, f0, x1, y1, f1] (Trefferzonen)');
    } else if (M != null) {
      if (typeof M !== 'object') E.push(P + '.model: Objekt mit "obj" oder "kit"');
      else {
        if (!str(M.obj, 200) || !/\.obj$/i.test(M.obj)) E.push(P + '.model.obj: Pfad zu einer .obj-Datei'); else if (!has(M.obj)) E.push(P + '.model.obj: Datei fehlt im Paket: ' + M.obj);
        if (B && B.turret) E.push(P + '.model: Fahrzeuge mit Turm (Panzer) können kein OBJ-Modell bekommen – dafür "kit" verwenden');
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
    if (p.materials != null) { // v27
      if (typeof p.materials !== 'object' || Array.isArray(p.materials) || Object.keys(p.materials).length > 64) E.push(P + '.materials: Objekt { usemtl-Name: { texture, color, rough, metal, opacity } }, höchstens 64');
      else for (const [k, d] of Object.entries(p.materials)) {
        const Q = P + '.materials.' + k;
        if (k.length > 32 || !d || typeof d !== 'object') { E.push(Q + ': Name max. 32 Zeichen, Wert ein Objekt'); continue; }
        if (d.texture != null && (!str(d.texture, 200) || !/\.(png|jpe?g)$/i.test(d.texture) || !has(d.texture))) E.push(Q + '.texture: PNG/JPG im Paket');
        if (d.color != null && !/^#[0-9a-f]{6}$/i.test(d.color)) E.push(Q + '.color: "#rrggbb"');
        for (const f of ['rough', 'metal']) if (d[f] != null && !num(d[f], 0, 1)) E.push(Q + `.${f}: 0–1`);
        if (d.opacity != null && !num(d.opacity, 0.05, 1)) E.push(Q + '.opacity: 0,05–1');
      }
    }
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
      else if (typeof m === 'object' && m.kit != null) {
        modKitCheck(m.kit, 'gun', P + '.model.kit', E);
        if (m.from != null && !K.models.has(m.from)) E.push(P + '.model.from: vorhandenes Modell als Grundlage (siehe referenz/modelle.json) oder weglassen');
        modGkInfoCheck(m.info, P + '.model.info', E);
        if (m.round != null) modKitCheck(m.round, 'gun', P + '.model.round', E);
        if (m.from == null && !(m.info && m.info.sight && m.info.grip && m.info.muzzle != null)) W.push(P + '.model.info: ohne "from" sollten sight, grip, fore und muzzle gesetzt sein (sonst gelten die Werte der Basiswaffe)');
        if (m.obj != null || m.recolor != null) E.push(P + '.model: "kit" nicht zusammen mit "obj" oder "recolor"');
      }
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
    if (w.mapOnly != null && typeof w.mapOnly !== 'boolean') E.push(P + '.mapOnly: true/false'); // v35
    if (w.splat != null && (typeof w.splat !== 'boolean' || !(base && base.projectile))) E.push(P + '.splat: true/false, nur für Waffen mit Geschoss');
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
    if (m.modes != null && (!Array.isArray(m.modes) || !m.modes.length || m.modes.some(x => x !== 'zombie'))) E.push(P + '.modes: Liste, zurzeit nur ["zombie"]');
    const half = (THEMES[m.theme] && THEMES[m.theme].size || (typeof m.size === 'number' ? m.size : MAP_SIZES[m.size] || 200)) / 2;
    if (m.heightmap != null) {
      const H = m.heightmap;
      if (!H || typeof H !== 'object' || !str(H.image, 200) || !has(H.image)) E.push(P + '.heightmap.image: Bilddatei (PNG) im Paket');
      if (H && (!num(H.min, -100, 300) || !num(H.max, -100, 300) || H.max < H.min)) E.push(P + '.heightmap: min und max (Meter, max ≥ min)');
      if (H && H.mode != null && !['replace', 'add'].includes(H.mode)) E.push(P + '.heightmap.mode: "replace" oder "add"');
      if (H && H.encoding != null && !['gray', 'rg16'].includes(H.encoding)) E.push(P + '.heightmap.encoding: "gray" (Graustufen) oder "rg16" (16 Bit: Rot = hohes, Grün = tiefes Byte)');
      if (m.keepGenerated !== false) W.push(P + ': Höhenbild mit erzeugten Objekten – Häuser können schweben oder einsinken. Tipp: "keepGenerated": false');
    }
    if (m.rules != null) { // v35: Karten-Regeln
      const R = m.rules, RP = P + '.rules';
      if (typeof R !== 'object' || Array.isArray(R)) E.push(RP + ': Objekt');
      else {
        for (const k of Object.keys(R)) if (!['factions', 'teamNames', 'weapons', 'melee', 'grenade', 'grenadeName', 'race'].includes(k)) W.push(RP + `.${k}: unbekannt, wird ignoriert`);
        if (R.factions != null && !(Array.isArray(R.factions) && R.factions.length === 2 && R.factions.every(f => FACTIONS[f]))) E.push(RP + '.factions: zwei Fraktionen (Team 0, Team 1) aus ' + Object.keys(FACTIONS).join(', '));
        if (R.teamNames != null && !(Array.isArray(R.teamNames) && R.teamNames.length >= 1 && R.teamNames.length <= 24 && R.teamNames.every(q => Array.isArray(q) && q.length === 2 && q.every(t => typeof t === 'string' && t.length >= 1 && t.length <= 24)))) E.push(RP + '.teamNames: 1–24 Paare ["Name Team 0", "Name Team 1"], je 1–24 Zeichen');
        if (R.weapons != null) { if (!Array.isArray(R.weapons) || !R.weapons.length || R.weapons.length > 40) E.push(RP + '.weapons: Liste mit 1–40 Waffen-IDs'); else for (const id of R.weapons) if (!(typeof id === 'string' && (wIds.has(id) || (WEAPONS[id] && (WEAPONS[id].slot === 1 || WEAPONS[id].slot === 2))))) E.push(RP + `.weapons: Waffe "${id}" gibt es weder in dieser Mod noch im Spiel`); }
        if (R.melee != null) { const M = R.melee; if (typeof M !== 'object') E.push(RP + '.melee: Objekt'); else { if (typeof M.name !== 'string' || !M.name || M.name.length > 24) E.push(RP + '.melee.name: 1–24 Zeichen'); if (M.look != null && !['knife', 'shears'].includes(M.look)) E.push(RP + '.melee.look: knife oder shears'); for (const [k, lo, hi] of [['dmg', 10, 200], ['backstab', 10, 300], ['range', 1, 3], ['interval', 0.3, 2]]) if (M[k] != null && !num(M[k], lo, hi)) E.push(RP + `.melee.${k}: ${lo}–${hi}`); } }
        if (R.grenade != null && !['frag', 'apple'].includes(R.grenade)) E.push(RP + '.grenade: frag oder apple');
        if (R.grenadeName != null && !(typeof R.grenadeName === 'string' && R.grenadeName.length <= 24)) E.push(RP + '.grenadeName: bis 24 Zeichen');
        if (R.race != null) raceValidate(R.race, RP + '.race', E, W, half, id => vIds.has(id) || ground.includes(id), Array.isArray(m.objects) ? m.objects.filter(o => o && o.t === 'road').length : 0); // v36
      }
    }
    if (m.intro != null && !(Array.isArray(m.intro) && m.intro.length === 2 && m.intro.every(x => (typeof x === 'string' && x.length <= 80) || (Array.isArray(x) && x.length >= 1 && x.length <= 2 && x.every(t => typeof t === 'string' && t.length <= 80))))) E.push(P + '.intro: zwei Einträge (Team 0, Team 1), je Text oder [Überschrift, Untertitel], max. 80 Zeichen');
    if (m.mode != null && !(typeof m.mode === 'string' && MODES[m.mode])) E.push(P + '.mode: vorgeschlagener Spielmodus, einer aus ' + Object.keys(MODES).join(', '));
    if (m.surround != null) { // v27
      const U = m.surround;
      if (!U || typeof U !== 'object' || !str(U.image, 200) || !/\.png$/i.test(U.image) || !has(U.image)) E.push(P + '.surround.image: PNG im Paket (16 Bit: Rot = hohes, Grün = tiefes Byte)');
      if (U && (!num(U.size, 200, 8000) || !num(U.min, -500, 4000) || !num(U.max, -500, 4000) || U.max < U.min)) E.push(P + '.surround: size (200–8000 m), min und max (Meter, gleicher Nullpunkt wie heightmap)');
      else if (U && U.size < half * 2 + 200) W.push(P + '.surround.size: kleiner als Karte + 2 × 100 m – die Umgebung ist kaum zu sehen');
    }
    if (m.ground != null) { // v27
      const G = m.ground;
      if (!G || typeof G !== 'object') E.push(P + '.ground: Objekt { image, layers }');
      else {
        if (G.image != null && (!str(G.image, 200) || !/\.png$/i.test(G.image) || !has(G.image))) E.push(P + '.ground.image: PNG im Paket (Rot = 2. Bodenart, Grün = 3. Bodenart)');
        if (G.layers != null && !(Array.isArray(G.layers) && G.layers.length === 3 && G.layers.every(x => GROUND_TEX_OK.includes(x)))) E.push(P + '.ground.layers: genau 3 aus ' + GROUND_TEX_OK.join(', '));
      }
    }
    if (m.remove != null && (!Array.isArray(m.remove) || m.remove.some(r => !r || !num(r.x, -600, 600) || !num(r.z, -600, 600) || !num(r.r, 0.5, 600)))) E.push(P + '.remove: Liste aus { "x", "z", "r" }');
    const objs = m.objects == null ? [] : m.objects;
    if (!Array.isArray(objs)) E.push(P + '.objects: muss eine Liste sein');
    else {
      if (objs.length > 6000) E.push(P + '.objects: höchstens 6000');
      let spawns = { A: 0, B: 0, DM: 0, Z: 0 };
      const zMap = Array.isArray(m.modes) && m.modes.includes('zombie');
      const zDoors = new Set(), zZones = new Set();
      objs.forEach((o, j) => {
        const Q = `${P}.objects[${j}]`;
        if (!o || typeof o !== 'object') { E.push(Q + ': kein Objekt'); return; }
        if (o.t === 'prop') { if (!propIds.has(o.model)) E.push(Q + `.model: kein Objekt "${o.model}" unter props`); if (o.size != null && !num(o.size, 0.1, 200)) E.push(Q + '.size: 0,1–200'); if (o.ry != null && !num(o.ry, -720, 720)) E.push(Q + '.ry: Grad'); }
        else if (!K.objTypes.has(o.t)) E.push(Q + `.t: unbekannter Typ "${o.t}" (siehe referenz/objekte.json)`);
        if (o.t === 'vehicle' && o.v != null && !vIds.has(o.v) && !ground.includes(o.v)) E.push(Q + `.v: Fahrzeug "${o.v}" gibt es weder in dieser Mod noch im Spiel (siehe referenz/fahrzeuge.json)`);
        if (!num(o.x, -half + 1, half - 1) || !num(o.z, -half + 1, half - 1)) E.push(Q + `: x und z müssen innerhalb ±${half - 1} liegen`);
        if (o.r != null && !(Number.isInteger(o.r) && o.r >= 0 && o.r <= 3)) E.push(Q + '.r: Vierteldrehung 0–3');
        const inB = (x, z) => num(x, -half + 0.5, half - 0.5) && num(z, -half + 0.5, half - 0.5);
        if (o.t === 'orchard') { // v27
          if (!inB(o.x2, o.z2)) E.push(Q + `: x2 und z2 (Ende der Reihe) innerhalb ±${half - 0.5}`); else if (Math.hypot(o.x2 - o.x, o.z2 - o.z) > 400) E.push(Q + ': Reihe höchstens 400 m lang');
          if (o.k != null && !['apple', 'vine'].includes(o.k)) E.push(Q + '.k: "apple" oder "vine"');
          for (const [f, a, b] of [['sp', 0.5, 5], ['pe', 3, 30], ['s', 0.6, 1.4]]) if (o[f] != null && !num(o[f], a, b)) E.push(Q + `.${f}: ${a}–${b}`);
          if (o.net != null && o.net !== 0 && o.net !== 1) E.push(Q + '.net: 0 oder 1');
        }
        if (o.t === 'wallLine') { if (o.s != null && !['stone', 'retaining', 'wood', 'concrete', 'rail', 'palisade'].includes(o.s)) E.push(Q + '.s: stone, retaining, wood, concrete, rail oder palisade'); if (o.side != null && o.side !== 1 && o.side !== -1) E.push(Q + '.side: 1 oder -1'); if (o.h != null && !num(o.h, 0.4, 6)) E.push(Q + '.h: 0,4–6 m'); }
        if (o.t === 'road' && o.mark != null && !['c', 'e', 'ce'].includes(o.mark)) E.push(Q + '.mark: "c" (Mittellinie), "e" (Randlinien) oder "ce"');
        if (o.t === 'building') buildingValidate(o, Q, E, W, half); // v36
        if (o.t === 'pave') {
          if (!Array.isArray(o.pts) || o.pts.length < 3 || o.pts.length > 400 || o.pts.some(q => !Array.isArray(q) || q.length !== 2 || !inB(q[0], q[1]))) E.push(Q + `.pts: Vieleck aus 3–400 Punkten [x, z] innerhalb ±${half - 0.5}`);
          if (o.s != null && !['asphalt', 'gravel', 'concrete', 'cobble', 'dirt'].includes(o.s)) E.push(Q + '.s: asphalt, gravel, concrete, cobble oder dirt');
        }
        if (o.t === 'scatter') { // v32
          if (!Array.isArray(o.pts) || o.pts.length < 2 || o.pts.length > 2000 || o.pts.some(q => !Array.isArray(q) || q.length !== 2 || !inB(q[0], q[1]))) E.push(Q + `.pts: 2–2000 Punkte [x, z] innerhalb ±${half - 0.5}`);
          if (o.k != null && !['grass', 'flowers', 'reed', 'thuja', 'bush'].includes(o.k)) E.push(Q + '.k: grass, flowers, reed, thuja oder bush');
          if (o.d != null && !num(o.d, 0.01, 4)) E.push(Q + '.d: 0,01–4 Stück je m (Linie) bzw. je m² (Fläche)');
          for (const f of ['a', 'b']) if (o[f] != null && !num(o[f], 0, 30)) E.push(Q + `.${f}: 0–30 m`);
        }
        if (o.t === 'road' || o.t === 'stream' || o.t === 'wallLine') {
          if (!Array.isArray(o.pts) || o.pts.length < 2 || o.pts.length > 2000 || o.pts.some(q => !Array.isArray(q) || !(q.length === 2 || (q.length === 3 && o.t === 'road' && num(q[2], -500, 4000))) || !inB(q[0], q[1]))) E.push(Q + `.pts: Liste aus 2–2000 Punkten [x, z] (Straße auch [x, z, Höhe]) innerhalb ±${half - 0.5}`);
          if (o.t !== 'wallLine' && o.w != null && !num(o.w, o.t === 'road' ? 0.6 : 0.5, o.t === 'road' ? 24 : 20)) E.push(Q + '.w: Breite in Metern');
          if (o.t === 'road' && o.s != null && !['asphalt', 'gravel', 'dirt', 'cobble', 'concrete', 'grassTrack', 'forest'].includes(o.s)) E.push(Q + '.s: asphalt, gravel, dirt, cobble, concrete, grassTrack oder forest');
        }
        if (o.t === 'prop') { if (o.conform != null && typeof o.conform !== 'boolean') E.push(Q + '.conform: true/false'); if (o.dy != null && !num(o.dy, -50, 50)) E.push(Q + '.dy: −50–50 m'); if (o.foot != null && (!Array.isArray(o.foot) || o.foot.length < 3 || o.foot.length > 64 || o.foot.some(q => !Array.isArray(q) || q.length !== 2 || !num(q[0], -100, 100) || !num(q[1], -100, 100)))) E.push(Q + '.foot: 3–64 Punkte [dx, dz] in Metern relativ zu x/z (−100 bis 100)'); }
        if (o.t === 'spawnA') spawns.A++; if (o.t === 'spawnB') spawns.B++; if (o.t === 'spawnDM') spawns.DM++; if (o.t === 'zPlayer') spawns.Z++;
        if (o.t === 'zWall') { if (!(WEAPONS[o.weapon] && (WEAPONS[o.weapon].slot === 1 || WEAPONS[o.weapon].slot === 2)) && !wIds.has(o.weapon)) E.push(Q + `.weapon: Waffe "${o.weapon}" gibt es weder in dieser Mod noch im Spiel (siehe referenz/waffen.json)`); if (o.price != null && !num(o.price, 1, 99999)) E.push(Q + '.price: 1–99999 Punkte'); }
        if (o.t === 'zSpawn' && o.zone != null && !(Number.isInteger(o.zone) && o.zone >= 0 && o.zone <= 9)) E.push(Q + '.zone: 0–9');
        if (['zWall', 'zBox', 'zDoor', 'zBarricade'].includes(o.t) && o.ry != null && !num(o.ry, -360, 360)) E.push(Q + '.ry: Drehung in Grad (−360 bis 360)');
        if (o.t === 'zDoor') { if (!(Number.isInteger(o.opens) && o.opens >= 1 && o.opens <= 9)) E.push(Q + '.opens: Zone 1–9, die diese Tür öffnet'); if (o.w != null && !num(o.w, 1, 12)) E.push(Q + '.w: Breite 1–12 m'); if (o.price != null && !num(o.price, 1, 99999)) E.push(Q + '.price: 1–99999 Punkte'); if (o.look != null && !['tuer', 'tor', 'truemmer'].includes(o.look)) E.push(Q + '.look: tuer, tor oder truemmer'); zDoors.add(o.opens); }
        if (o.t === 'zBarricade') { if (o.w != null && !num(o.w, 1.5, 6)) E.push(Q + '.w: Breite 1,5–6 m'); else if (o.w != null && o.w < 2.8) W.push(Q + '.w: unter 2,8 m finden die Zombies oft keinen Weg durch die Lücke (Wegfindung im 1-m-Raster)'); if (o.boards != null && !(Number.isInteger(o.boards) && o.boards >= 1 && o.boards <= 8)) E.push(Q + '.boards: 1–8 Bretter'); }
        if (o.t === 'zSpawn' && o.zone > 0) zZones.add(o.zone);
        if (/^z[A-Z]/.test(o.t) && !zMap) W.push(Q + `: ${o.t} wirkt nur im Zombiemodus – Tipp: "modes": ["zombie"] an der Karte`);
      });
      for (const z of zZones) if (!zDoors.has(z)) W.push(P + `: zSpawn in Zone ${z}, aber keine zDoor mit "opens": ${z} – dort kommen nie Zombies heraus`);
      if (zMap && !spawns.Z) E.push(P + ': Zombie-Karte ("modes": ["zombie"]) braucht mindestens einen zPlayer');
      else if (zMap) { /* Zombie-Karte: spawnA/spawnB optional (fehlen sie, nimmt das Spiel die zPlayer-Punkte) */ }
      else if (m.keepGenerated === false && (!spawns.A || !spawns.B)) E.push(P + ': ohne erzeugte Objekte braucht die Karte mindestens je einen spawnA und spawnB (für Deathmatch auch spawnDM)');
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
