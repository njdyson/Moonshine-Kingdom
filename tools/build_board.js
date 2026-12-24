#!/usr/bin/env node
// Builds the game board as a vector SVG from Art/Board/board-geometry.json (the drafted
// map, written by tools/draft_board.js) and the District Roster below, then renders it
// through Playwright's Chromium.
//
//   node tools/build_board.js           print and screen SVGs, 2160px previews of each (the
//                                       City Map page shows them)
//   node tools/build_board.js --print   also the files to open or send without an SVG
//                                       editor: a 24in PDF at 300dpi, committed, since the
//                                       City Map page links it (--dpi=N for another, named with it and
//                                       not committed); the 7280px PNG it is made from (the
//                                       bleed included) and a 4320px screen JPEG, not committed
//   --report=<file>                     also each District's sign, room and sign shapes as
//                                       JSON, for tuning the drafting's settings
//   --rooms                             only the placements and rooms, nothing written: a
//                                       few seconds, for trying a drafting change
//
// Two builds share everything but the texture: the print board carries the full
// pebbled leather, which reads at 24in; the screen board carries the same grain
// faintly, since a screen renders the lighting at a lower scale, where the same
// relief reads several times stronger.
//
// The board prints 24 inches square: 1080 units across, so 1 unit is 0.564 mm.
// Anything a physical piece must fit (the Heat Track's poker chips, the Mash
// die) is sized in millimetres through MM.
//
// The roster must match the Town Planner's District Roster: zone, Still number,
// venue and Setup mark for every District.
// Stills are drawn by tools/still_art.js. (It also drew the prototype Still tokens until
// 2026-10-25, when Nick retired the sheet: the board prints every Still.)
//
// Each District carries a hanging sign (placeSign): its type's medallion, name and
// venue on a small plaque hung from the border above, with the Still on a plate
// bolted to it, placed automatically as high as it fits.

const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'Art', 'Board');
const dpiTag = () => (arg('dpi') && +arg('dpi') !== 300 ? `, ${+arg('dpi')}dpi` : '');
const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').slice(k.length + 3);
const OUT = {
  printSvg: path.join(DIR, 'Board v0.9.svg'), screenSvg: path.join(DIR, 'Board v0.9 (screen).svg'),
  screenJpg: path.join(DIR, 'Board v0.9 (screen).jpg'), printJpg: path.join(DIR, 'Board v0.9 (print preview).jpg'),
  printPng: path.join(DIR, `Board v0.9 (print${dpiTag()}).png`), printPdf: path.join(DIR, `Board v0.9 (print${dpiTag()}).pdf`),
  screenLarge: path.join(DIR, 'Board v0.9 (screen, large).jpg'),
};
// A styled build is a proof: its screen SVG and JPEG go to --out, and nothing else is written.
const PROOF = arg('style') || process.env.BOARD_STYLE ? (arg('out') || path.join(os.tmpdir(), 'board-proof')) : '';
const geo = JSON.parse(fs.readFileSync(path.join(DIR, 'board-geometry.json'), 'utf8'));
const BOARD_IN = 24, BOARD_MM = BOARD_IN * 25.4, MM = 1080 / BOARD_MM; // 24in square
const DPI = +arg('dpi') || 300; // print render: 300dpi unless --dpi=N
const BOARD_PX = BOARD_IN * DPI;
// Bleed: the print master, its PNG and its PDF carry the frame's black this far past the
// trim on every side, for the printer's cut (6 units, 3.4 mm; a printer's own template
// wins). 0 to 1080 stays the 24in trim; the screen build and the previews stop at it.
const BLEED = 6;
const FRAME_OUT = 7, FRAME_IN = 13; // the frame's gold edge and its hairline

// ---------------------------------------------------------------- palette
// Muted land so every mob colour, and the blue Squads, stand out on it.
const C = {
  gold: '#c9a437', goldBright: '#e8cc72', goldLine: '#b9932f', goldDim: '#a98c4f', goldDeep: '#7a6224',
  ink: '#efe3cd', body: '#d8caae', muted: '#b8a577',
  sea: ['#15202b', '#0c131b'], offboard: '#26231f', shadow: '#0a0705',
  panelA: '#231b13', panelB: '#16110b',
};
const BOROUGHS = {
  MN: { n: 1, name: 'Manhattan', fill: ['#5a3336', '#3e2224'] },
  BX: { n: 2, name: 'The Bronx', fill: ['#34493b', '#223127'] },
  QN: { n: 3, name: 'Queens', fill: ['#4a3857', '#31253a'] },
  BK: { n: 4, name: 'Brooklyn', fill: ['#5a4630', '#3d2f1f'] },
  SI: { n: 5, name: 'Staten Island', fill: ['#374e4b', '#233432'] }, // verdigris (a warm grey until 2026-10-07, too near New Jersey's)
};
// ---------------------------------------------------------------- style switches
// The board's look is LOOK, below: speakeasy since 2026-12-24 (Nick's pick; board-handoff.md,
// The speakeasy look). Proof another from STYLES, or change one switch of any of them, with
//   node tools/build_board.js --style=black-tie --out=/tmp/proof
//   node tools/build_board.js --style=jewel-box,water=depth --out=/tmp/proof
// A --style build writes its screen SVG and JPEG to --out alone and leaves the committed board
// be. `plain` is the muted board of before 2026-12-24, every switch off.
const STYLE_OFF = {
  palette: '', // the land's, water's and New Jersey's colours, from PALETTES
  foil: 0, // the gold linework graded like foil under a lamp, not one flat gold
  water: '', // 'echo': an engraved chart's shorelines; 'depth': smooth, paler over the shallows; 'tone': scallops in blue alone; 'waves': gold scallops
  quiet: 0, // the Docks', Wards' and Speakeasies' marks step back, and corners too small for a fan go without
  society: 0, // High Society: a heavier gold frame, larger solid fans (its floor is the Borough's own colour: Nick cut a brighter one, 2026-12-24)
  nameplates: 0, // High Society's signs are gilt plates with the name cut in, like HEAT
  tramlines: 0, // the frame's stitching becomes a second gold line, and its corners' fans solid blades
  sunrise: 0, // New Jersey: 'sun', a Deco sun on the Hudson shore; 1, with its rays the width of the ground
  brass: 0, // the gold aged to old brass: 1, or a lightness in percent
  title: 110, // NEW YORK's width
};
const STYLES = {
  'plain': {},
  'black-tie': { palette: 'velvet', foil: 1, water: 'echo', quiet: 1, society: 1 },
  'jewel-box': { palette: 'jewel', foil: 1, water: 'waves', quiet: 1, society: 1, nameplates: 1, tramlines: 1, title: 130 },
  'speakeasy': { palette: 'tobacco', brass: 1, foil: 1, water: 'waves', quiet: 1, society: 1, nameplates: 1, tramlines: 1, title: 130 },
};
const LOOK = 'speakeasy';
const STYLE_ARG = arg('style') || process.env.BOARD_STYLE || '';
const STYLE = { ...STYLE_OFF };
for (const t of (STYLE_ARG || LOOK).split(',').filter(Boolean)) {
  const [k, v] = t.split('=');
  if (v === undefined && !STYLES[k]) throw new Error(`No style called ${k}: ${Object.keys(STYLES).join(', ')}`);
  if (v !== undefined && !(k in STYLE_OFF)) throw new Error(`No style switch called ${k}: ${Object.keys(STYLE_OFF).join(', ')}`);
  Object.assign(STYLE, v === undefined ? STYLES[k] : { [k]: /^\d*$/.test(v) ? +v : v });
}
// Colour comes from saturation more than lightness, so the mobs' amber, red, blue and green, and
// the two barrel cubes, keep their contrast on it. Each palette is one even colour a Borough. The
// board wears tobacco: oxblood, bottle green, aubergine, whiskey and slate on near-black water
// (Nick, 2026-12-24: the jewel colours were too bright, and the board should feel like an underground
// mobster's). PRINT_LIFT, below, is what keeps it from printing too dark.
// Each palette: the Boroughs' [middle, edge], the water's [middle, edge], New Jersey.
const PALETTES = {
  velvet: { MN: ['#5e2530', '#2e1016'], BX: ['#20483a', '#0d241b'], QN: ['#422d58', '#1f132f'], BK: ['#573d1e', '#2b1c0c'], SI: ['#23494c', '#0c2427'], sea: ['#090e14', '#090e14'], offboard: '#1b1714' },
  jewel: { MN: ['#631a27', '#46121b'], BX: ['#0f4434', '#0a3024'], QN: ['#402461', '#2c1944'], BK: ['#57390f', '#3d280a'], SI: ['#114751', '#0c3239'], sea: ['#0a1a2c', '#0a1a2c'], offboard: '#1d1712' },
  smoke: { MN: ['#4b1720', '#2f0e14'], BX: ['#12362b', '#0a221b'], QN: ['#30203f', '#1d1327'], BK: ['#43301a', '#2a1e10'], SI: ['#17373e', '#0e2328'], sea: ['#07111b', '#07111b'], offboard: '#15110e' },
  tobacco: { MN: ['#551a1e', '#22090b'], BX: ['#234130', '#0e1a12'], QN: ['#41294a', '#190f1d'], BK: ['#573f20', '#23190c'], SI: ['#273f48', '#0f171a'], sea: ['#070a0e', '#070a0e'], offboard: '#120e0b' },
  midnight: { MN: ['#350f14', '#1e080b'], BX: ['#0d261d', '#071610'], QN: ['#22172e', '#130d1a'], BK: ['#30210f', '#1b1308'], SI: ['#10272c', '#09171a'], sea: ['#05090e', '#05090e'], offboard: '#100d0a' },
};
if (STYLE.palette) {
  const P = PALETTES[STYLE.palette];
  if (!P) throw new Error('No palette called ' + STYLE.palette);
  for (const k in BOROUGHS) BOROUGHS[k].fill = P[k];
  C.sea = P.sea; C.offboard = P.offboard;
}
// The map's gold: flat, or graded foil (the defs' gradients repeat across the whole board, so
// every line catches the lamp somewhere along its run).
const AU = STYLE.foil ? { gold: 'url(#foil)', line: 'url(#foilLine)', bright: 'url(#foilBright)' } : { gold: C.gold, line: C.goldLine, bright: C.goldBright };

// One colour per Borough, so the Borough reads first (Raids and Squads work by
// Borough). The types are told apart by drawing: Speakeasies by an inset gold keyline
// with a diamond at each corner, High Society by a double keyline with a Deco fan in
// each corner (decoFrame), Docks by a dash-dot line inside the edge (dockMark) and their piers, Wards by an engraved band of gold
// hatching inside the edge, closed by a keyline (wardMark). The band is drawn, not
// shaded, so the Ward sits flat; a feathered dark band made it look sunk.
const WARD_HATCH = { band: 13, pitch: 5, line: 1.1, gold: 0.32, shade: 0.18 };

// Print lift: dark tones print darker than they look on a screen (ink spreads on the paper),
// so the print build lightens the land, the water and New Jersey, and eases the Ward hatching's shade.
// The screen board is darker than the print one on purpose (Nick, 2026-12-24), so change the two together.
// Set by simulating a coated European press (FOGRA39; board-handoff.md, Print lift), since Nick
// can't print a strip first. A press's black is paler than a screen's, so dark land needs little.
const PRINT_LIFT = { light: 1.1, sat: 1.1, wardShade: 0.14 };
let MODE = 'screen'; // set by buildSvg
function lift(hex) {
  return MODE === 'print' ? tone(hex, PRINT_LIFT.light, PRINT_LIFT.sat) : hex;
}
function tone(hex, light, sat) { // lightness and saturation, scaled
  let [r, g, b] = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l0 = (mx + mn) / 2, d = mx - mn;
  let h = 0, s0 = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const l = Math.min(1, l0 * light), sa = Math.min(1, s0 * sat);
  const c = (1 - Math.abs(2 * l - 1)) * sa, x = c * (1 - Math.abs(((h % 6) + 6) % 6 % 2 - 1)), m = l - c / 2;
  const hh = ((h % 6) + 6) % 6;
  const [r1, g1, b1] = hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
  return '#' + [r1, g1, b1].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
const fillId = d => `fill-${d.boro}`;

// ---------------------------------------------------------------- roster
// setup: the Town Planner's Setup column (kept for parity; the board doesn't draw it).
// The Open City (Nick, 2026-11-11): two Precincts, East Harlem and Corona, with no Still and no
// business, where the two Squads start and come home; Belmont and Red Hook are Docks, ten in all,
// and every Dock Trades 1:1, so the Contact Docks and their schooners retired. The mainland 2 and
// 12 went (the Bowery 11, Whitestone 3), Astoria and Coney Island are Queens' and Brooklyn's bars
// on the 6, and Red Hook took a 3: every start still totals Pressure 12. Since 2026-11-16 (Nick) Queens
// starts on Whitestone, which borders Astoria and Flushing (Jamaica bordered neither), and the two
// Docks swapped Stills: Whitestone 5, Jamaica 3. Since 2026-11-18 (the Even City) East Harlem and Corona
// are gone (five Districts a Borough), and a Squad starts on each High Society Venue.
const DISTRICTS = [
  { id: 'five_points', name: 'Five Points', boro: 'MN', zone: 'ward', still: 10, setup: 'home' },
  { id: 'sugar_hill', name: 'Sugar Hill', boro: 'MN', zone: 'hs', still: 7, venue: 'The Cotton Club', setup: 'squad' },
  { id: 'tenderloin', name: 'The Tenderloin', boro: 'MN', zone: 'speak', still: 8, venue: 'The Haymarket', setup: 'runners' },
  { id: 'west_side', name: 'West Side', boro: 'MN', zone: 'dock', still: 9, setup: 'runners' },
  { id: 'bowery', name: 'The Bowery', boro: 'MN', zone: 'dock', still: 11 },
  { id: 'hunts_point', name: 'Hunts Point', boro: 'BX', zone: 'ward', still: 9, setup: 'home' },
  { id: 'morris_park', name: 'Morris Park', boro: 'BX', zone: 'hs', still: 7, venue: 'The Jockey Club', setup: 'squad' },
  { id: 'belmont', name: 'Belmont', boro: 'BX', zone: 'dock', still: 11 },
  { id: 'fordham', name: 'Fordham', boro: 'BX', zone: 'speak', still: 8, venue: 'The Penny Whistle', setup: 'runners' },
  { id: 'throggs_neck', name: 'Throggs Neck', boro: 'BX', zone: 'dock', still: 10, setup: 'runners' },
  { id: 'richmond_hill', name: 'Richmond Hill', boro: 'QN', zone: 'hs', still: 7, venue: 'The Triangle', setup: 'squad' },
  { id: 'astoria', name: 'Astoria', boro: 'QN', zone: 'speak', still: 6, venue: 'Bohemian Hall', setup: 'runners' },
  { id: 'flushing', name: 'Flushing', boro: 'QN', zone: 'ward', still: 4, setup: 'home' },
  { id: 'whitestone', name: 'Whitestone', boro: 'QN', zone: 'dock', still: 5, setup: 'runners' },
  { id: 'jamaica', name: 'Jamaica', boro: 'QN', zone: 'dock', still: 3 },
  { id: 'brownsville', name: 'Brownsville', boro: 'BK', zone: 'ward', still: 5, setup: 'home' },
  { id: 'williamsburg', name: 'Williamsburg', boro: 'BK', zone: 'hs', still: 7, venue: 'The Havemeyer', setup: 'squad' },
  { id: 'coney_island', name: 'Coney Island', boro: 'BK', zone: 'speak', still: 6, venue: 'Ruby’s Joint', setup: 'runners' },
  { id: 'red_hook', name: 'Red Hook', boro: 'BK', zone: 'dock', still: 3 },
  { id: 'canarsie', name: 'Canarsie', boro: 'BK', zone: 'dock', still: 4, setup: 'runners' },
  { id: 'stapleton', name: 'Stapleton', boro: 'SI', zone: 'dock', still: 12 },
  { id: 'tottenville', name: 'Tottenville', boro: 'SI', zone: 'dock', still: 2 },
];
const OFFBOARD = ['nj']; // New Jersey: land, off the board

// Labels in the water, by visual centre: [x, y, rotation]. The drafting places them
// midway between the shores, at their angle ("labels" in board-geometry.json).
const BORO_LABELS = geo.labels.boro, WATER_LABELS = geo.labels.water;
// Bridge names sit in the water beside each bridge, along the river, so Jobs can name
// a crossing: [x, y, rotation] by name.
// A bridge's name sits in the water beside it, along the river, on the side and at the angle the
// drafting chose (geo.labels.bridges), BRIDGE_GAP clear of the bridge's crossbars, so every name
// stands the same distance off its bridge whatever its length. Placed once the type is measured.
const BRIDGE_GAP = 5.5, BRIDGE_REACH = 7.5; // the bridge's half-width along the river, to its crossbars' outer edge
// The river turns under the Bronx just past the Queensboro, so its name sits off the middle of the
// channel, towards Queens, and keeps off the Bronx's shorelines (Nick, 2026-12-24).
const BRIDGE_ASIDE = { 'Queensboro Bridge': 7 };
function bridgeLabel(name) {
  const b = geo.bridges.find(q => q.name === name), [lx, ly, r] = geo.labels.bridges[name];
  const m = [(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2], t = r * Math.PI / 180, u = [Math.cos(t), Math.sin(t)];
  const side = Math.sign((lx - m[0]) * u[0] + (ly - m[1]) * u[1]) || 1;
  const k = side * (BRIDGE_REACH + BRIDGE_GAP + width(TYPE.bridge, name) / 2);
  const n = BRIDGE_ASIDE[name] || 0;
  return [m[0] + u[0] * k - u[1] * n, m[1] + u[1] * k + u[0] * n, r];
}

// ---------------------------------------------------------------- type
const TYPE = {
  boro: { family: 'Cinzel', weight: 700, size: 19, spacing: 2.6 }, // spacing 3.6 until 2026-10-07
  water: { family: 'Barlow Condensed', weight: 600, size: 10, spacing: 3.4, italic: true },
  bridge: { family: 'Barlow Condensed', weight: 600, size: 8, spacing: 0.6, italic: true },
  keyHead: { family: 'Barlow Condensed', weight: 700, size: 9.5, spacing: 0.8 },
  panelHead: { family: 'Cinzel', weight: 700, size: 11.5, spacing: 3.2 },
  small: { family: 'Barlow Condensed', weight: 700, size: 8, spacing: 1.3 },
  titleCity: { family: 'Cinzel', weight: 700, size: 26, spacing: 4.5 },
  titleYear: { family: 'Cinzel', weight: 700, size: 15, spacing: 8 },
  price: { family: 'Barlow Condensed', weight: 700, size: 9.5, spacing: 0.4 },
  sign: { family: 'Barlow Condensed', weight: 700, size: 12.5, spacing: 0.5 }, // spacing 1 until 2026-09-30: tightened so East Harlem's name fits on one line
  signVenue: { family: 'Barlow', weight: 500, size: 7.8, spacing: 0.2, italic: true },
  tomorrow: { family: 'Cinzel', weight: 700, size: 8.6, spacing: 1.1 },
};
// The faces TYPE uses, plus Bebas Neue for the Stills' numbers.
const FONTS = 'https://fonts.googleapis.com/css2?family=Barlow:ital,wght@1,500&family=Barlow+Condensed:ital,wght@0,700;1,600&family=Bebas+Neue&family=Cinzel:wght@700&display=block';

// ---------------------------------------------------------------- helpers
const f = (v, dp = 2) => +(+v).toFixed(dp);
const poly = p => `M${p.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')} Z`;
const pts = p => p.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const byId = Object.fromEntries(DISTRICTS.map(d => [d.id, d]));
// A District may run under the frame to the board's edge, as New Jersey does (the Bronx
// and Queens). Its fill keeps the whole shape; the rest (keylines, sign, room) works from
// the part inside the frame's hairline.
const FULL = { ...geo.regions };
for (const d of DISTRICTS) geo.regions[d.id] = insideFrame(geo.regions[d.id]);
function insideFrame(p) {
  const lo = FRAME_IN, hi = 1080 - FRAME_IN;
  if (p.every(([x, y]) => x >= lo && x <= hi && y >= lo && y <= hi)) return p;
  const cut = (q, inside, at) => q.flatMap((v, i) => {
    const u = q[(i - 1 + q.length) % q.length];
    return inside(v) ? (inside(u) ? [v] : [at(u, v), v]) : inside(u) ? [at(u, v)] : [];
  });
  const atX = x => (u, v) => [x, u[1] + (v[1] - u[1]) * (x - u[0]) / (v[0] - u[0])];
  const atY = y => (u, v) => [u[0] + (v[0] - u[0]) * (y - u[1]) / (v[1] - u[1]), y];
  let q = cut(p, v => v[0] >= lo, atX(lo));
  q = cut(q, v => v[0] <= hi, atX(hi));
  q = cut(q, v => v[1] >= lo, atY(lo));
  return cut(q, v => v[1] <= hi, atY(hi));
}
const upper = s => s.toUpperCase();

let WIDTHS = new Map();
const wkey = (spec, t) => `${spec.family}|${spec.weight}|${spec.size}|${spec.spacing}|${spec.italic ? 1 : 0}|${t}`;
const width = (spec, t) => {
  const w = WIDTHS.get(wkey(spec, t));
  if (w === undefined) throw new Error('Unmeasured text: ' + t);
  return w;
};

// middle: (x, y) is the visual centre of the capitals, and any rotation turns about it.
function text(str, x, y, spec, { fill = C.ink, anchor = 'start', halo = 0, rotate = 0, opacity = 1, middle = false } = {}) {
  const by = middle ? y + spec.size * 0.35 : y;
  const attrs = `x="${f(x)}" y="${f(by)}" font-family="${spec.family}" font-weight="${spec.weight}" font-size="${spec.size}" letter-spacing="${spec.spacing}" text-anchor="${anchor}"${spec.italic ? ' font-style="italic"' : ''}${rotate ? ` transform="rotate(${rotate} ${f(x)} ${f(y)})"` : ''}${opacity < 1 ? ` opacity="${opacity}"` : ''}`;
  const t = esc(str);
  return (halo ? `<text ${attrs} fill="none" stroke="${C.shadow}" stroke-opacity=".8" stroke-width="${halo}" stroke-linejoin="round">${t}</text>` : '')
    + `<text ${attrs} fill="${fill}">${t}</text>`;
}

// ---------------------------------------------------------------- art
// Icons come from Art/Icons with their own colours stripped, so one fill tints them.
function loadIcon(file) {
  const src = fs.readFileSync(path.join(ROOT, 'Art', 'Icons', file), 'utf8');
  const vb = src.match(/viewBox="([^"]+)"/)[1].split(/[\s,]+/).map(Number);
  const inner = src.replace(/<\?xml[^>]*>/g, '').replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>[\s\S]*$/, '')
    .replace(/\s(fill|stroke|style|id)="[^"]*"/g, '').replace(/\s+/g, ' ').trim();
  return { vb, inner };
}
const ICONS = {
  speak: loadIcon('Tumbler.svg'), ward: loadIcon('Fist.svg'), dock: loadIcon('anchor.svg'),
  crown: loadIcon('Crown.svg'), martini: loadIcon('Gin.svg'),
};
function icon(kind, cx, cy, size, color, strokeWidth) {
  const { vb } = ICONS[kind];
  const inner = strokeWidth ? ICONS[kind].inner.replace(/stroke-width="[^"]*"/g, `stroke-width="${strokeWidth}"`) : ICONS[kind].inner;
  const s = size / Math.max(vb[2], vb[3]);
  const tx = cx - (vb[0] + vb[2] / 2) * s, ty = cy - (vb[1] + vb[3] / 2) * s;
  const paint = kind === 'crown'
    ? `fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round"`
    : `fill="${color}"`;
  return `<g transform="translate(${f(tx)} ${f(ty)}) scale(${f(s, 4)})" ${paint}>${inner}</g>`;
}

// The Still (tools/still_art.js), placed by its drawn bounds.
const STILL = require('./still_art');
const TOKEN_BOX = STILL.BOX;
function still(n, x, y, h) {
  const s = h / TOKEN_BOX[3];
  return `<g transform="translate(${f(x - TOKEN_BOX[0] * s)} ${f(y - TOKEN_BOX[1] * s)}) scale(${f(s, 4)})">${STILL.stillBody(n)}</g>`;
}

// Zone roundel: the same mark on the map and in the key. A High Society Venue is a
// gilt disc with the martini, not the tumbler. It wore a crown until 2026-10-24, when
// the Crown moved to the rivals' home Wards; the key's Ward row carries it now.
function roundel(zone, cx, cy, r) {
  if (zone === 'hs') {
    return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${r}" fill="${C.goldBright}" stroke="${C.shadow}" stroke-width="1"/>`
      + icon('martini', cx, cy, r * 1.08, '#2a1d0c'); // centred on its box (it sat r * 0.06 low until 2026-11-12, Nick)
  }
  // A Precinct (2026-11-11): the patrolman's star, gilt on police blue. The Contact Docks' gilt
  // anchor (2026-11-09 to 2026-11-11) retired with them.
  if (zone === 'precinct') {
    let d = '';
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.3 : r * 0.72;
      d += (k ? 'L' : 'M') + f(cx + rr * Math.cos(a)) + ' ' + f(cy + rr * Math.sin(a)) + ' ';
    }
    return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${r}" fill="#1d3a66" stroke="${C.gold}" stroke-width="1.2"/>`
      + `<path d="${d}Z" fill="${C.goldBright}"/>`;
  }
  return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${r}" fill="#140e09" fill-opacity=".85" stroke="${C.gold}" stroke-width="1.2"/>`
    + icon(zone, cx, cy + (zone === 'speak' ? r * 0.04 : 0), r * (zone === 'ward' ? 1.3 : 1.2), C.gold);
}

// The martini on a gilt nameplate: the roundel's colours turned about, gold on a dark disc.
const darkMartini = (cx, cy, r) => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${r}" fill="#1f1406"/>` + icon('martini', cx, cy, r * 1.08, C.goldBright);

// Rum Row's marker (2026-11-08): "RUM ROW" in the water labels' type, low in the Narrows, with a small
// gilt triangle under it pointing off the bottom edge, toward the mother ships offshore. Theme only.
// From 2026-11-04 to 2026-11-07 dashed shipping lanes ran to it from all four Contact Docks; Nick cut them
// on 2026-11-08 ("they add clutter and confusion"), then the short dashed arrow left in their place
// ("the line looks like it's broken and coming from nowhere"), keeping the label and a triangle.
const RUM_ROUTE = {
  at: [244, 1080 - FRAME_IN - 18], // the label's centre, in board units
  label: { text: 'RUM ROW', note: '12 MILES' },
};
// "12 MILES" over the label (Nick, 2026-11-09): from 1924 the treaty limit put Rum Row about twelve
// miles offshore (one hour's steaming), so it reads as the distance the contact boats run.
// Muted gilt (Nick, 2026-11-04: "it looks more premium"), picked over sea-green, ivory, rum amber
// and harbour blue. LANE_COLOR=#rrggbb and LANE_OPACITY override it for a proof.
const LANE = { color: process.env.LANE_COLOR || C.gold, opacity: +(process.env.LANE_OPACITY || 0.8), head: 4.5 };
function rumRowArrow() {
  const { at: [x, y], label } = RUM_ROUTE, h = LANE.head, top = y + 7;
  const s = `<path d="M${f(x - h)} ${f(top)} L${f(x + h)} ${f(top)} L${f(x)} ${f(top + h * 1.3)} Z" fill="${LANE.color}" fill-opacity="${LANE.opacity}"/>`;
  const labels = text(label.text, x, y, TYPE.water, { fill: LANE.color, anchor: 'middle', opacity: 0.95, middle: true })
    + (label.note ? text(label.note, x, y - 10, { ...TYPE.water, size: 6.5, spacing: 2.2 }, { fill: LANE.color, anchor: 'middle', opacity: 0.8, middle: true }) : '');
  return { lines: `<g id="rum-row">${s}</g>`, labels };
}

// ---------------------------------------------------------------- signs
// A hanging sign: a small plaque with the type's medallion and the name (and venue),
// hung from the border above it, and the Still on its own plate bolted to the sign's
// right end, taller than the sign so it reads as a separate part (Nick, 2026-09-29).
// stacked: the name on two lines. drop: the plate bolted under the sign's middle
// instead, for a District too narrow for the two side by side. Returns the size and a
// draw(x, y) for the chosen spot.
function cluster(d, opts = {}) {
  const hs = d.zone === 'hs', nameFill = hs ? C.goldBright : C.ink;
  const { stacked = false } = opts;
  const bare = d.still == null; // a Precinct: no Still, so no plate, and the sign hangs alone
  const drop = bare || !!opts.drop;
  const sr = 9, pad = 4.5, sh = 18.5 * MM, sw = sh * TOKEN_BOX[2] / TOKEN_BOX[3], pp = 5, lap = bare ? 0 : 6;
  const pw = bare ? 0 : sw + 2 * pp, ph = bare ? 0 : sh + 2 * pp; // the Still's plate
  const names = stacked ? upper(d.name).split(' ') : [upper(d.name)];
  const tw = Math.max(...names.map(n => width(TYPE.sign, n)), d.venue ? width(TYPE.signVenue, d.venue) : 0);
  const G1 = 4, G2 = 6; // gaps: medallion to name, name to plate (6 and 8 until 2026-09-30)
  const bw = pad + 2 * sr + G1 + tw + (drop ? pad + 2 : G2 + lap), bh = (stacked ? 34 : 26) + 2 * pad, tx = pad + 2 * sr + G1;
  const w = drop ? Math.max(bw, pw) : bw - lap + pw, h = drop ? bh - lap + ph : Math.max(bh, ph);
  const sx = drop ? (w - bw) / 2 : 0, sy = drop ? 0 : (h - bh) / 2; // the sign, in the cluster
  const px = drop ? (w - pw) / 2 : bw - lap, py = drop ? bh - lap : (h - ph) / 2; // the plate
  const rows = names.length + (d.venue ? 0.75 : 0), step = 10.5;
  const nameYs = names.map((n, i) => bh / 2 - (rows - 1) * step / 2 + i * step), venueY = nameYs[nameYs.length - 1] + 9.5;
  const medal = (x, yy) => [x + sx + pad + sr, yy + sy + bh / 2 + (hs ? 3 : 0)];
  // each hanger: [x, the sign's top there, the border straight above it]
  const hangers = (x, yy) => {
    const poly0 = geo.regions[d.id], X = x + sx, Y = yy + sy, PX = x + px, PY = yy + py;
    return (drop ? [[X + 12, Y], [X + bw - 12, Y]] : [[X + (HANGER_IN[d.id] || 12), Y], [PX + pw / 2, PY]]).map(([hx, hy]) => {
      let top = -Infinity;
      poly0.forEach((a, i) => {
        const b = poly0[(i + 1) % poly0.length];
        if ((a[0] - hx) * (b[0] - hx) > 0 || a[0] === b[0]) return;
        const ey = a[1] + (b[1] - a[1]) * (hx - a[0]) / (b[0] - a[0]);
        if (ey < hy && ey > top) top = ey;
      });
      return [hx, hy, top];
    });
  };
  const chamfered = (x, yy, ww, hh, c) => `M${f(x + c)} ${f(yy)} H${f(x + ww - c)} L${f(x + ww)} ${f(yy + c)} V${f(yy + hh - c)} L${f(x + ww - c)} ${f(yy + hh)} H${f(x + c)} L${f(x)} ${f(yy + hh - c)} V${f(yy + c)} Z`;
  return {
    w, h, opts, hangers,
    draw(x, yy) {
      const poly0 = geo.regions[d.id], X = x + sx, Y = yy + sy, PX = x + px, PY = yy + py;
      // hangers: from the tops up to the border straight above, always
      let hang = '';
      for (const [hx, hy, top] of hangers(x, yy)) if (top > -Infinity) hang += `M${f(hx)} ${f(top + 1.2)} V${f(hy)} `;
      let s = hang ? `<path d="${hang}" stroke="${C.goldLine}" stroke-width=".9" stroke-opacity=".85"/>` : '';
      const sign = chamfered(X, Y, bw, bh, 3), plate = chamfered(PX, PY, pw, ph, 2);
      const gilded = hs && STYLE.nameplates; // a gilt plate, the name cut into it
      s += `<path d="${sign}" fill="#000" fill-opacity=".5" transform="translate(1 1.8)" filter="url(#blur2)"/>`
        + (gilded ? `<path d="${sign}" fill="url(#namePlate)" stroke="#2a1d0c" stroke-width=".8"/><path d="${chamfered(X + 2.2, Y + 2.2, bw - 4.4, bh - 4.4, 2.2)}" fill="none" stroke="#2a1d0c" stroke-opacity=".5" stroke-width=".6"/>`
          : `<path d="${sign}" fill="url(#lacquer)" fill-opacity=".92" stroke="url(#bezelGilt)" stroke-width="1.2"/>`);
      s += gilded ? darkMartini(...medal(x, yy), sr) : `<g filter="url(#lift)">${roundel(d.zone, ...medal(x, yy), sr)}</g>`;
      const cut = (t, tx0, ty0, spec) => text(t, tx0 + 0.3, ty0 + 0.7, spec, { fill: '#fff1c0', opacity: 0.6, middle: true }) + text(t, tx0, ty0, spec, { fill: '#1f1406', middle: true });
      names.forEach((n, i) => { s += gilded ? cut(n, X + tx, Y + nameYs[i], TYPE.sign) : text(n, X + tx, Y + nameYs[i], TYPE.sign, { fill: nameFill, middle: true }); });
      if (d.venue) s += gilded ? cut(d.venue, X + tx, Y + venueY, TYPE.signVenue) : text(d.venue, X + tx, Y + venueY, TYPE.signVenue, { fill: C.body, middle: true });
      if (bare) return s;
      // the Still's plate, bolted on over the sign: its own edge and a bolt in each corner
      s += `<path d="${plate}" fill="#000" fill-opacity=".55" transform="translate(1.2 2)" filter="url(#blur2)"/>`
        + `<path d="${plate}" fill="url(#stillPlate)" stroke="url(#bezelGilt)" stroke-width="1.6"/>`
        + `<path d="${chamfered(PX + 2.2, PY + 2.2, pw - 4.4, ph - 4.4, 1.2)}" fill="none" stroke="#000" stroke-opacity=".6" stroke-width=".5"/>`;
      for (const [bx, by] of [[PX + 3.4, PY + 3.4], [PX + pw - 3.4, PY + 3.4], [PX + pw - 3.4, PY + ph - 3.4], [PX + 3.4, PY + ph - 3.4]])
        s += `<circle cx="${f(bx)}" cy="${f(by)}" r="1.45" fill="url(#bezelGilt)" stroke="#000" stroke-opacity=".55" stroke-width=".35"/>`
          + `<path d="M${f(bx - 0.8)} ${f(by)} H${f(bx + 0.8)}" stroke="#000" stroke-opacity=".5" stroke-width=".35"/>`;
      s += `<g filter="url(#lift)">${still(d.still, PX + pp, PY + pp, sh)}</g>`;
      return s;
    },
  };
}

// ---------------------------------------------------------------- placement
const inside = ([x, y], p) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const segDist = ([px, py], [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
const edgeDist = (q, p) => Math.min(...p.map((a, i) => segDist(q, a, p[(i + 1) % p.length])));
const rectDist = ([x, y], [rx, ry, rw, rh]) => Math.hypot(Math.max(rx - x, 0, x - rx - rw), Math.max(ry - y, 0, y - ry - rh));
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const segsCross = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
function rectInside([x, y, w, h], p) {
  const cs = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  if (!cs.every(c => inside(c, p))) return false;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    if (a[0] > x && a[0] < x + w && a[1] > y && a[1] < y + h) return false;
    for (let k = 0; k < 4; k++) if (segsCross(a, b, cs[k], cs[(k + 1) % 4])) return false;
  }
  return true;
}

// The sign's shapes, each with what it costs in hanger units to use it: the usual one
// free, a stacked name (25; 15 until 2026-09-30, Nick dislikes the wrap) where the usual one hangs much higher, and the Still's plate
// hung under the sign only where nothing else fits.
const SIGN_SHAPES = d => {
  const two = d.name.includes(' ');
  return [[{}, 0], ...(two ? [[{ stacked: true }, 25]] : []), [{ drop: true }, 60], ...(two ? [[{ stacked: true, drop: true }, 75]] : [])];
};
// The sign hangs as high in the District as it fits, clear of the Speakeasy and High
// Society keylines, and as near the District's centre line as it can: the middle of its
// full width inside the frame, not just of the room where it hangs. A District that
// widens lower down (Canarsie) would otherwise hang its sign off to one side of its top.
// Each unit off the centre line costs SIGN_CENTRE units of hanger (at 1, Canarsie's sign
// stayed put: dropping it to the centre cost as much hanger as it saved).
const SIGN_CENTRE = 2;
// A long hanger costs more the longer it runs: past HANG_LONG units it costs its square over
// HANG_EASE on top of its length. Down a 45-degree wall a sign climbs a unit for each unit it
// leaves the centre line, which at SIGN_CENTRE never paid, so Sugar Hill's hung on 98 and West
// Side's on 85. Now a long one trades some centring for height (2026-12-24); no sign on
// hangers under HANG_LONG moves.
const HANG_LONG = 60, HANG_EASE = 56;
// Centre lines set by hand. Richmond Hill's sign sits under the middle of its level top, not over the
// centroid, so it leaves the top right corner to its gold fan (Nick, 2026-12-24).
const SIGN_MID = { richmond_hill: 788 };
// How far in from the sign's left end its left hanger sits, where the usual 12 would cross a fan.
const HANGER_IN = { sugar_hill: 28 };
function placeSign(d) {
  const p = geo.regions[d.id], framed = d.zone === 'speak' || d.zone === 'hs';
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // the centre line: the District's centroid (its balance point, inside the frame), so a
  // thin spit or tail doesn't drag it sideways
  const clip = p.map(([x, y]) => [Math.min(Math.max(x, FRAME_IN), 1080 - FRAME_IN), y]);
  let A = 0, CX = 0;
  clip.forEach((a, i) => { const b = clip[(i + 1) % clip.length], k = a[0] * b[1] - b[0] * a[1]; A += k; CX += (a[0] + b[0]) * k; });
  const mid = SIGN_MID[d.id] || CX / (3 * A);
  // Every shape is tried, clear of the keylines where it can be (a narrow District lets
  // it closer), at every height, and the one whose hangers and distance off the centre
  // line, with its cost, come out least wins.
  const variants = SIGN_SHAPES(d);
  let best = null;
  for (const [opts, cost] of variants) for (const M of framed ? [13, 9] : [7]) {
    const c = cluster(d, opts);
    for (let y = y0; y <= y1 - c.h; y += 1) {
      const fit = [];
      for (let x = x0; x <= x1 - c.w; x += 1) if (rectInside([x - M, y - M, c.w + 2 * M, c.h + 2 * M], p)) fit.push(x);
      if (!fit.length) continue;
      const x = Math.min(Math.max(mid - c.w / 2, fit[0]), fit[fit.length - 1]), off = Math.abs(x + c.w / 2 - mid);
      const hang = Math.max(...c.hangers(x, y).map(([, hy, top]) => hy - top));
      const score = hang + Math.max(0, hang - HANG_LONG) ** 2 / HANG_EASE + SIGN_CENTRE * off + cost + (M < 13 && framed ? 4 : 0);
      // at one margin, a tie goes to the shorter hangers: down a 45-degree wall, each unit
      // nearer the centre line costs exactly a unit of hanger either side, so the scores run level
      if (!best || score < best.score - 1e-6 || (score < best.score + 1e-6 && M === best.open && hang < best.hang)) best = { score, hang, off, x, y, c, open: M };
    }
  }
  if (!best) throw new Error(`No room for a sign in ${d.id}: the drafting has made it too small`);
  return best;
}
// Room for pieces: the District's ground at least ROOM_MARGIN from every border and
// clear of its sign (by the same margin), in cm² at 24in. Printed with each placement,
// so a geometry change can be judged by the space it leaves.
const ROOM_MARGIN = 6;
function room(d, { x, y, c }) {
  const p = geo.regions[d.id], M = ROOM_MARGIN, sign = [x - M, y - M, c.w + 2 * M, c.h + 2 * M];
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  let n = 0;
  for (let gy = Math.min(...ys); gy <= Math.max(...ys); gy += 2) for (let gx = Math.min(...xs); gx <= Math.max(...xs); gx += 2)
    if (inside([gx, gy], p) && rectDist([gx, gy], sign) > 0 && edgeDist([gx, gy], p) >= M) n++;
  return n * 4 * (BOARD_MM / 1080) ** 2 / 100;
}
function placeAll() {
  return Object.fromEntries(DISTRICTS.map(d => [d.id, placeSign(d)]));
}

// ---------------------------------------------------------------- map layers
function waterLining() {
  // Engraved coast rings: alternate gold and sea strokes, widest first, under the land.
  const land = [...DISTRICTS.map(d => FULL[d.id]), ...OFFBOARD.map(k => geo.regions[k])];
  const bg = lift(C.sea[1]);
  if (STYLE.water) return coastEchoes(land, bg);
  const rings = [[22, C.goldLine, 0.06], [18.5, bg, 1], [13.5, C.goldLine, 0.09], [10.5, bg, 1], [6.5, C.goldLine, 0.15], [4, bg, 1]];
  // New Jersey's east edge runs up the Heat corner's side, so its rings follow the corner up to
  // the frame, as a shore (Nick, 2026-10-17; cut off square at the corner for a day before).
  return rings.map(([w, col, op]) =>
    `<g fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="${w}" stroke-linejoin="round">${land.map(q => `<path d="${poly(q)}"/>`).join('')}</g>`).join('');
}

// The styled waters. Both open with an engraved chart's shorelines: hairlines echoing the
// coast, close in at first, then wider apart and fainter. 'waves' keeps two and lets
// the pattern take the open water; the ground under the lines hides it from the shore.
const ECHOES = { echo: [[5, 0.6], [9.5, 0.42], [15, 0.28], [21.5, 0.17], [29, 0.09]], waves: [[4.5, 0.5], [8.5, 0.28]], tone: [[4.5, 0.5], [8.5, 0.28]], depth: [[4.5, 0.5]] };
function coastEchoes(land, bg) {
  const d = land.map(poly).join(' ');
  const stroke = (col, op, w) => `<path d="${d}" fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="${f(w)}" stroke-linejoin="miter" stroke-miterlimit="2"/>`;
  const lines = ECHOES[STYLE.water].slice().reverse();
  // the pattern fades out under every name in the water
  const calm = `<g filter="url(#soft)" fill="${bg}" fill-opacity=".9">${labelBoxes().map(q => `<path d="${poly(q)}"/>`).join('')}</g>`;
  // 'depth': the shallows glow paler along every shore and sink to the open water's navy
  const shoal = (w, op) => `<path d="${d}" fill="none" stroke="${lift('#24527a')}" stroke-opacity="${op}" stroke-width="${w}" stroke-linejoin="round"/>`;
  if (STYLE.water === 'depth') return `<g filter="url(#shoal)">${shoal(44, 0.34)}${shoal(20, 0.4)}</g>`
    + lines.map(([k, op]) => `<path d="${d}" fill="none" stroke="${AU.gold}" stroke-opacity="${op}" stroke-width="${f(2 * k + 0.75)}" stroke-linejoin="miter" stroke-miterlimit="2" mask="url(#shoreLine)"/>`).join('');
  return (/^(waves|tone)$/.test(STYLE.water) ? `<rect width="1080" height="1080" fill="url(#waves)"/>` + calm : '')
    + lines.map(([k, op]) => stroke(bg, 1, 2 * k + 0.75) + stroke(AU.gold, op, 2 * k + 0.75) + stroke(bg, 1, 2 * k - 0.75)).join('');
}
function waterDefs() {
  let s = '';
  if (STYLE.water === 'depth') {
    // the mask leaves only the outer edge of the shore line's stroke, so the paler water shows inside it
    const d = [...DISTRICTS.map(q => FULL[q.id]), ...OFFBOARD.map(k => geo.regions[k])].map(poly).join(' '), k = ECHOES.depth[0][0];
    s += `<filter id="shoal" filterUnits="userSpaceOnUse" x="-20" y="-20" width="1120" height="1120"><feGaussianBlur stdDeviation="9"/></filter>`
      + `<mask id="shoreLine" maskUnits="userSpaceOnUse" x="0" y="0" width="1080" height="1080"><rect width="1080" height="1080" fill="#fff"/><path d="${d}" fill="#000" stroke="#000" stroke-width="${f(2 * k - 0.75)}" stroke-linejoin="miter" stroke-miterlimit="2"/></mask>`;
  }
  if (/^(waves|tone)$/.test(STYLE.water)) {
    // scallops: rows of nested arcs, each row half a step along and over the one above
    const R = 17, rows = R / 2;
    const scallop = (x, y) => `<circle cx="${f(x)}" cy="${f(y)}" r="${R}" fill="${lift(C.sea[1])}"/>` + [1, 0.72, 0.44].map((k, i) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R * k - 0.4)}" fill="none" stroke="${STYLE.water === 'tone' ? lift('#4f86b0') : C.gold}" stroke-opacity="${[0.3, 0.17, 0.1][i]}" stroke-width="${[0.8, 0.6, 0.5][i]}"/>`).join('');
    let t = '';
    for (let j = 0; j <= 4; j++) for (let i = -1; i <= 2; i++) t += scallop(i * 2 * R + (j % 2 ? R : 0), j * rows);
    s += `<pattern id="waves" patternUnits="userSpaceOnUse" width="${2 * R}" height="${f(2 * rows)}">${t}</pattern>`;
  }
  return s;
}

// The land, lit from the upper left like the leather, casts a soft shadow on the water,
// so the Districts sit on it as inlaid panels.
function landShadow() {
  const land = [...DISTRICTS.map(d => FULL[d.id]), ...OFFBOARD.map(k => geo.regions[k])];
  return `<g opacity=".55" filter="url(#landShadow)"><g transform="translate(1.4 2.4)" fill="#000">${land.map(q => `<path d="${poly(q)}"/>`).join('')}</g></g>`;
}

// The hatched band runs round the part inside the frame, as the keyline does, so a Ward that runs
// under the frame (Flushing) is hatched along the frame too (until 2026-10-25 it ran round the
// whole shape, and that side lay under the frame).
function wardMark(d) {
  const p = geo.regions[d.id], k = insetRing(straightRing(p), WARD_HATCH.band);
  return `<path d="${poly(p)}" fill="none" stroke="url(#wardHatch)" stroke-width="${2 * WARD_HATCH.band}" stroke-linejoin="miter"/>`
    + `<path d="${ringPath(k)}" fill="none" stroke="${AU.line}" stroke-opacity=".55" stroke-width=".8" stroke-linejoin="miter"/>`;
}
// A Dock's edge is a dash-dot gold line just inside the border: rope strung between
// posts (plain dashes read as the leather's stitching). Each side is spaced on
// its own, stretched to fit, so every corner is a dash's end.
const DOCK_EDGE = { inset: 5, dash: 8, gap: 2.6, dot: 0.85, line: 1.2 };
function dockMark(p) {
  const q = insetRing(straightRing(p), DOCK_EDGE.inset), { dash, gap, dot } = DOCK_EDGE, P = dash + 2 * gap;
  let d = '', dots = '';
  q.forEach((a, i) => {
    const b = q[(i + 1) % q.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round((L - dash) / P)), k = L / (n * P + dash);
    const at = t => [a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L];
    for (let j = 0; j <= n; j++) {
      const [x0, y0] = at(j * P * k), [x1, y1] = at((j * P + dash) * k);
      d += `M${f(x0)} ${f(y0)} L${f(x1)} ${f(y1)} `;
      if (j < n) { const [cx, cy] = at((j * P + dash + gap) * k); dots += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${dot}"/>`; }
    }
  });
  const op = STYLE.quiet ? 0.6 : 0.75, col = STYLE.quiet ? AU.line : AU.gold;
  return `<path d="${d}" fill="none" stroke="${col}" stroke-opacity="${String(op).slice(1)}" stroke-width="${STYLE.quiet ? 1 : DOCK_EDGE.line}" stroke-linecap="butt"/>`
    + `<g fill="${col}" fill-opacity="${String(op).slice(1)}">${dots}</g>`;
}
// A Precinct (Nick, 2026-11-12): a faint police-blue hatching over the whole District, the other way
// from the Wards' gold band, and no keyline, so the station house reads as its own type, plainer than
// the rooms that do business. A police-blue keyline was tried the same day and looked out of place.
const PRECINCT_MARK = { pitch: 7, line: 1, blue: '#5f86c4', hatch: 0.26 };
function precinctMark(d) {
  return `<path d="${poly(geo.regions[d.id])}" fill="url(#precinctHatch)"/>`;
}
function districtFills() {
  let s = '';
  for (const d of DISTRICTS) {
    const p = FULL[d.id];
    s += `<clipPath id="clip-${d.id}"><path d="${poly(p)}"/></clipPath>`;
    s += `<path d="${poly(p)}" fill="url(#${fillId(d)})"/>`;
    s += `<g clip-path="url(#clip-${d.id})"><path d="${poly(p)}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="15" filter="url(#soft)"/>`
      + (d.zone === 'ward' ? wardMark(d) : '') + (d.zone === 'precinct' ? precinctMark(d) : '') + '</g>';
    if (d.zone === 'dock') s += dockMark(geo.regions[d.id]);
    s += decoFrame(d, geo.regions[d.id]);
  }
  return s;
}

// ---------------------------------------------------------------- Deco frames
// The District's outline with its straight runs merged (junctions along a straight
// border are not corners), then moved in by k: each corner along the bisector of its
// two edges, as far as keeps both edges k away (capped where a corner is very sharp).
function straightRing(p) {
  let q = p.filter((v, i) => dist2(v, p[(i + 1) % p.length]) > 0.01);
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < q.length; i++) {
      const a = q[(i - 1 + q.length) % q.length], v = q[i], b = q[(i + 1) % q.length];
      const turn = Math.abs(Math.atan2(cross(a, v, b), (v[0] - a[0]) * (b[0] - v[0]) + (v[1] - a[1]) * (b[1] - v[1])));
      if (turn < 3 * Math.PI / 180) { q.splice(i, 1); again = true; break; }
    }
  }
  return q;
}
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
const signedArea = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
function insetRing(q, k) {
  const sgn = Math.sign(signedArea(q));
  const inward = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-sgn * (b[1] - a[1]) / l, sgn * (b[0] - a[0]) / l]; };
  return q.map((v, i) => {
    const a = q[(i - 1 + q.length) % q.length], b = q[(i + 1) % q.length];
    const n1 = inward(a, v), n2 = inward(v, b), bx = n1[0] + n2[0], by = n1[1] + n2[1], bl = Math.hypot(bx, by);
    const cosHalf = (bx * n1[0] + by * n1[1]) / bl, m = k / Math.max(cosHalf, 0.4);
    return [v[0] + bx / bl * m, v[1] + by / bl * m];
  });
}
// Convex corners of a ring: the point, the two edge directions leaving it, and the angle between.
function convexCorners(q) {
  const sgn = Math.sign(signedArea(q)), out = [];
  q.forEach((v, i) => {
    const a = q[(i - 1 + q.length) % q.length], b = q[(i + 1) % q.length];
    if (Math.sign(cross(a, v, b)) !== sgn) return; // reflex
    const u1 = [a[0] - v[0], a[1] - v[1]], u2 = [b[0] - v[0], b[1] - v[1]];
    const l1 = Math.hypot(...u1), l2 = Math.hypot(...u2);
    const angle = Math.acos(Math.max(-1, Math.min(1, (u1[0] * u2[0] + u1[1] * u2[1]) / l1 / l2)));
    out.push({ v, u1: [u1[0] / l1, u1[1] / l1], u2: [u2[0] / l2, u2[1] / l2], angle, room: Math.min(l1, l2) });
  });
  return out;
}
const ringPath = q => `M${q.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')} Z`;
const diamondAt = ([x, y], r, col) => `<path d="M${f(x)} ${f(y - r)} L${f(x + r)} ${f(y)} L${f(x)} ${f(y + r)} L${f(x - r)} ${f(y)} Z" fill="${col}"/>`;
// A Deco fan filling a corner: rays across the corner's angle, long and short by
// turns, between two arcs; the frame's own corner fans, opened or closed to fit.
function cornerFan({ v, u1, u2, angle }, r) {
  const a1 = Math.atan2(u1[1], u1[0]), turn = Math.sign(u1[0] * u2[1] - u1[1] * u2[0]) || 1;
  const pt = (t, rr) => { const a = a1 + turn * angle * t; return `${f(v[0] + Math.cos(a) * rr)} ${f(v[1] + Math.sin(a) * rr)}`; };
  let d = '';
  for (let k = 1; k <= 5; k++) d += `M${pt(k / 6, r * 0.3)} L${pt(k / 6, k % 2 ? r : r * 0.72)} `;
  const arc = rr => `M${pt(0, rr)} A${f(rr)} ${f(rr)} 0 0 ${turn > 0 ? 1 : 0} ${pt(1, rr)} `;
  return `<path d="${d}${arc(r * 0.3)}${arc(r * 1.08)}" fill="none" stroke="${AU.line}" stroke-opacity=".7" stroke-width=".9" stroke-linecap="round"/>`;
}
const DECO = { line: 7, outer: 6, inner: 10.5, fan: 17, sharpest: 20, bluntest: 150 }; // insets and sizes, in units
function decoFrame(d, p) {
  if (d.zone !== 'speak' && d.zone !== 'hs') return '';
  const q = straightRing(p), deg = a => a * 180 / Math.PI;
  const fits = c => deg(c.angle) >= DECO.sharpest && deg(c.angle) <= DECO.bluntest;
  if (d.zone === 'speak') {
    const k = insetRing(q, DECO.line);
    return `<path d="${ringPath(k)}" fill="none" stroke="${AU.line}" stroke-opacity=".6" stroke-width=".9" stroke-linejoin="miter"/>`
      + convexCorners(k).filter(fits).map(c => diamondAt(c.v, 2.4, AU.gold)).join('');
  }
  if (STYLE.society) return societyFrame(d, q, fits);
  const o = insetRing(q, DECO.outer), i = insetRing(q, DECO.inner);
  let s = `<path d="${ringPath(o)}" fill="none" stroke="${AU.gold}" stroke-opacity=".8" stroke-width="1.3" stroke-linejoin="miter"/>`
    + `<path d="${ringPath(i)}" fill="none" stroke="${AU.line}" stroke-opacity=".55" stroke-width=".8" stroke-linejoin="miter"/>`;
  for (const c of convexCorners(i).filter(fits).filter(roomy)) s += cornerFan(c, Math.min(DECO.fan, 0.3 * c.room));
  s += convexCorners(o).filter(fits).map(c => diamondAt(c.v, 2.8, AU.bright)).join('');
  return s;
}

const roomy = c => !STYLE.quiet || c.room >= 40;
// High Society under STYLE.society: a heavy gold frame and a hairline
// inside it, and in its square corners a fan of solid gold blades. Every fan is the same quarter
// circle in the same gold, and so is the frame (Nick, 2026-12-24: "how uneven they look in size and
// colour"): a blunt corner opens a fan wider, and the foil turned one pale and the next dark, so a
// blunt corner goes without and these two take a flat gold.
const SOCIETY = { outer: 6.5, inner: 10.5, line: 2, fan: 25, gold: '#d2a748' };
const square = c => Math.abs(c.angle - Math.PI / 2) < 0.03;
let PLACED = null; // the signs, set by buildSvg: a fan a sign would cover is left out
function societyFrame(d, q, fits) {
  const o = insetRing(q, SOCIETY.outer), i = insetRing(q, SOCIETY.inner);
  let s = `<path d="${ringPath(o)}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="${SOCIETY.line + 1.8}" stroke-linejoin="miter"/>`
    + `<path d="${ringPath(o)}" fill="none" stroke="${SOCIETY.gold}" stroke-width="${SOCIETY.line}" stroke-linejoin="miter"/>`
    + `<path d="${ringPath(i)}" fill="none" stroke="${SOCIETY.gold}" stroke-opacity=".5" stroke-width=".7" stroke-linejoin="miter"/>`;
  const { x, y, c: sign } = PLACED[d.id];
  // A fan needs the length of its own two edges and a clear floor: the sign must not touch it.
  for (const c of convexCorners(i).filter(fits).filter(square))
    if (c.room >= SOCIETY.fan * 1.15 && rectDist(c.v, [x, y, sign.w, sign.h]) > SOCIETY.fan * 1.1) s += bladeFan(c, SOCIETY.fan);
  return s;
}
function bladeFan({ v, u1, u2, angle }, r) {
  const a1 = Math.atan2(u1[1], u1[0]), turn = Math.sign(u1[0] * u2[1] - u1[1] * u2[0]) || 1, n = Math.max(3, Math.round(angle / (Math.PI / 14)) | 1);
  const pt = (t, rr) => { const a = a1 + turn * angle * t; return `${f(v[0] + Math.cos(a) * rr)} ${f(v[1] + Math.sin(a) * rr)}`; };
  let d = '';
  for (let k = 0; k < n; k++) { // each blade a narrow wedge with a pointed end
    const t0 = (k + 0.2) / n, t1 = (k + 0.8) / n, m = (k + 0.5) / n;
    d += `M${pt(t0, r * 0.34)} L${pt(t0, r * 0.82)} L${pt(m, r)} L${pt(t1, r * 0.82)} L${pt(t1, r * 0.34)} Z `;
  }
  const arc = rr => `M${pt(0, rr)} A${f(rr)} ${f(rr)} 0 0 ${turn > 0 ? 1 : 0} ${pt(1, rr)} `;
  return `<path d="${d}" fill="${SOCIETY.gold}"/>`
    + `<path d="${arc(r * 0.24)}${arc(r * 1.1)}" fill="none" stroke="${SOCIETY.gold}" stroke-width=".9"/>`;
}

function borders() {
  // Coasts heaviest, then Borough lines over land, then District lines.
  const coast = [], boro = [], inner = [], off = [];
  const boroOf = id => (byId[id] ? byId[id].boro : null);
  for (const c of geo.chains) {
    const [a, b] = c.sides, ba = boroOf(a), bb = boroOf(b);
    if (ba && bb) (ba === bb ? inner : boro).push(c.pts);
    else if (ba || bb) coast.push(c.pts);
    else if ([a, b].includes('water')) off.push(c.pts);
  }
  const line = (list, w, col, op = 1) => `<g fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round">${list.map(q => `<polyline points="${pts(q)}"/>`).join('')}</g>`;
  // Each land border is a gold wire set in a dark groove, so it stands clear of the Deco
  // keylines beside it, which are drawn on the hide (BORDER, 2026-10-07: they were 1.2 and
  // 2.6 with no groove, and a District border read no heavier than a Speakeasy's keyline).
  // The grooves are one layer, so they don't darken where they cross, and stop at the shore.
  const B = BORDER, land = DISTRICTS.map(d => `<path d="${poly(FULL[d.id])}"/>`).join('');
  return line(off, 1.4, C.goldDim, 0.5)
    + `<clipPath id="land">${land}</clipPath><g clip-path="url(#land)" opacity="${B.groove}">${line(inner, B.inner[1], '#000')}${line(boro, B.boro[1], '#000')}</g>`
    + line(inner, B.inner[0], AU.line)
    + line(boro, B.boro[0], AU.gold)
    + line(coast, 3.2, AU.gold)
    + line([...boro, ...coast], 0.7, '#f3dc95', 0.5);
}
// Border weights, [gold, its groove], in units (1 unit is 0.56 mm at 24in), and the groove's darkness.
const BORDER = { inner: [1.8, 4.6], boro: [3, 6.4], groove: 0.5 };

// Plan view of a suspension bridge: railed deck, cables along both sides over two
// towers, splayed abutments on each shore, and a shadow on the water.
function bridgeGlyph(a, b, ext = 6, k = 1) { // k scales the width, for the key
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const len = L + 2 * ext, A = [a[0] - ux * ext, a[1] - uy * ext], HW = 3.4 * k;
  const P = (d, w) => `${f(A[0] + ux * d + nx * w)} ${f(A[1] + uy * d + ny * w)}`; // d along, w across
  const quad = (d0, d1, w0, w1) => `M${P(d0, -w0)} L${P(d1, -w1)} L${P(d1, w1)} L${P(d0, w0)} Z`;
  const line = (d0, d1, w) => `M${P(d0, w)} L${P(d1, w)}`;
  let s = k < 1 ? '' : `<path d="${quad(4, len - 4, HW + 3, HW + 3)}" transform="translate(1.4 2.4)" fill="#000" fill-opacity=".5" filter="url(#blur2)"/>`;
  s += `<path d="${quad(0, 8 * k, HW + 3.4 * k, HW)} ${quad(len - 8 * k, len, HW, HW + 3.4 * k)}" fill="${C.goldDeep}" stroke="${AU.gold}" stroke-width=".8"/>`;
  s += `<path d="${quad(5, len - 5, HW, HW)}" fill="#1c140c"/>`;
  s += `<path d="${line(5, len - 5, 0)}" stroke="${C.goldDim}" stroke-opacity=".3" stroke-width="${2 * HW - 1.6}" stroke-dasharray=".8 1.7"/>`;
  s += `<path d="${line(1.5, len - 1.5, HW)} ${line(1.5, len - 1.5, -HW)}" stroke="${AU.gold}" stroke-width="1.1"/>`;
  s += `<path d="${line(3, len - 3, HW + 2 * k)} ${line(3, len - 3, -(HW + 2 * k))}" stroke="${AU.bright}" stroke-opacity=".85" stroke-width=".6"/>`;
  for (const d of [len * 0.3, len * 0.7]) s += `<path d="${quad(d - 1.7 * k, d + 1.7 * k, HW + 3.6 * k, HW + 3.6 * k)}" fill="${AU.bright}" stroke="${C.shadow}" stroke-width=".7"/>`;
  return `<g>${s}</g>`;
}
// Piers: short wharves off each Dock's most open stretch of shore, in the Dock's
// own colour so they read as its land. Placed automatically: each must run into
// open water, clear of other land, bridges and the water labels.
const PIER = { len: 12, half: 2.3, gap: 15, count: 3 };
// Piers slid west of the middle of their free shore, in board units (Nick, 2026-11-04: Stapleton's
// and Jamaica's, to give the Rum Row lanes, cut on 2026-11-08, room to turn; kept so the board holds still).
const PIER_WEST = { stapleton: 30, jamaica: 40 };
function orientedBox(cx, cy, deg, hl, hh) {
  const t = deg * Math.PI / 180, ux = Math.cos(t), uy = Math.sin(t);
  return [[-hl, -hh], [hl, -hh], [hl, hh], [-hl, hh]].map(([a, b]) => [cx + ux * a - uy * b, cy + uy * a + ux * b]);
}
function labelBoxes() { // the names in the water, each with a little room round it
  const obs = [];
  for (const [k, [x, y, r]] of Object.entries(BORO_LABELS))
    obs.push(orientedBox(x, y, r, (31 + width(TYPE.boro, upper(BOROUGHS[k].name))) / 2 + 4, 15));
  for (const [t, x, y, r] of WATER_LABELS) obs.push(orientedBox(x, y, r, width(TYPE.water, t) / 2 + 4, 9));
  for (const { name } of geo.bridges) { const [x, y, r] = bridgeLabel(name); obs.push(orientedBox(x, y, r, width(TYPE.bridge, name) / 2 + 4, 8)); }
  return obs;
}
function pierObstacles() {
  const obs = labelBoxes();
  for (const { a, b } of geo.bridges) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    obs.push(orientedBox((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, L / 2 + 14, 16));
  }
  return obs;
}
function placePiers() {
  const land = [...DISTRICTS.map(d => FULL[d.id]), ...OFFBOARD.map(k => geo.regions[k])];
  const obs = pierObstacles(), out = [];
  const free = q => !land.some(p => inside(q, p)) && !obs.some(o => inside(q, o))
    && q[0] > FRAME_IN + 4 && q[0] < 1080 - FRAME_IN - 4 && q[1] > FRAME_IN + 4 && q[1] < 1080 - FRAME_IN - 4;
  for (const d of DISTRICTS.filter(dd => dd.zone === 'dock')) {
    const poly0 = geo.regions[d.id];
    let best = null;
    for (const c of geo.chains.filter(ch => ch.sides.includes(d.id) && ch.sides.includes('water'))) {
      for (let i = 0; i < c.pts.length - 1; i++) {
        const [p0, p1] = [c.pts[i], c.pts[i + 1]], L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        if (L < 24) continue;
        const ux = (p1[0] - p0[0]) / L, uy = (p1[1] - p0[1]) / L;
        let nx = -uy, ny = ux;
        const mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
        if (inside([mid[0] + nx * 2, mid[1] + ny * 2], poly0)) { nx = -nx; ny = -ny; } // point out to sea
        let run = [];
        const flush = () => { if (!best || run.length > best.run.length) best = { run: run.slice(), u: [ux, uy], n: [nx, ny] }; run = []; };
        for (let t = 9; t <= L - 9; t += 3) {
          const q = [p0[0] + ux * t, p0[1] + uy * t];
          const probe = [];
          for (let s2 = 2; s2 <= PIER.len + 6; s2 += 2) for (const w of [-PIER.half - 1, 0, PIER.half + 1]) probe.push([q[0] + nx * s2 + ux * w, q[1] + ny * s2 + uy * w]);
          if (probe.every(free)) run.push(q); else flush();
        }
        flush();
      }
    }
    if (!best || !best.run.length) continue;
    const span = (best.run.length - 1) * 3, n = Math.min(PIER.count, Math.floor(span / PIER.gap) + 1);
    const midIdx = (best.run.length - 1) / 2, [ux, uy] = best.u;
    let ci = Math.floor(midIdx);
    if (PIER_WEST[d.id]) { // slide the piers west along the free run, keeping all of them on it
      const target = best.run[ci][0] - PIER_WEST[d.id], half = Math.ceil(((n - 1) / 2) * PIER.gap / 3);
      best.run.forEach((q, i) => { if (Math.abs(q[0] - target) < Math.abs(best.run[ci][0] - target)) ci = i; });
      ci = Math.max(half, Math.min(best.run.length - 1 - half, ci));
    }
    const c0 = best.run[ci];
    for (let k = 0; k < n; k++) {
      const off = (k - (n - 1) / 2) * PIER.gap;
      out.push({ d, q: [c0[0] + ux * off, c0[1] + uy * off], u: best.u, n: best.n });
    }
  }
  return out;
}
function piers(list) {
  return list.map(({ d, q, u, n }) => {
    const col = lift(BOROUGHS[d.boro].fill[0]);
    const P = (along, across) => `${f(q[0] + n[0] * along + u[0] * across)} ${f(q[1] + n[1] * along + u[1] * across)}`;
    const body = `M${P(-2.5, -PIER.half)} L${P(PIER.len, -PIER.half)} L${P(PIER.len, PIER.half)} L${P(-2.5, PIER.half)} Z`;
    return `<path d="${body}" fill="#000" fill-opacity=".45" transform="translate(1 1.6)" filter="url(#blur2)"/>`
      + `<path d="${body}" fill="${col}"/>`
      + `<path d="M${P(0.5, -PIER.half)} L${P(PIER.len, -PIER.half)} L${P(PIER.len, PIER.half)} L${P(0.5, PIER.half)}" fill="none" stroke="${AU.gold}" stroke-width="1.1" stroke-linejoin="round"/>`;
  }).join('');
}

// Harbour lamps (2026-10-07): a gilt lamp on the end of every pier, with a little light on
// the water, so the eight Docks, each Connected to all the rest, catch the eye from
// across the table. The piers keep their Dock's colour, so they still read as its land.
// Drawn over the leather, so the hide's grain doesn't print across the light.
const LAMP = { r: 2.7, glow: 15 };
function lamps(list) {
  let glow = '', lamp = '';
  for (const { q, n } of list) {
    const x = f(q[0] + n[0] * (PIER.len - 1.2)), y = f(q[1] + n[1] * (PIER.len - 1.2));
    glow += `<circle cx="${x}" cy="${y}" r="${LAMP.glow}"/>`;
    lamp += `<circle cx="${x}" cy="${y}" r="${LAMP.r}" fill="url(#bezelGilt)" stroke="${C.shadow}" stroke-width=".6"/>`
      + `<circle cx="${f(x - 0.7)}" cy="${f(y - 0.7)}" r=".75" fill="#fff6d8" fill-opacity=".85"/>`;
  }
  return `<g fill="url(#lampGlow)">${glow}</g><g filter="url(#lift)">${lamp}</g>`;
}

function bridges() {
  return geo.bridges.map(({ a, b }) => bridgeGlyph(a, b)).join('');
}

function mapLabels() {
  let s = '';
  for (const [k, [x, y, r]] of Object.entries(BORO_LABELS)) {
    // Each mainland Borough carries a numbered police shield: the order its Squad moves in a Raid. Off
    // from 2026-11-12 to 2026-11-17, when the Open City's two Squads carried the numbers instead.
    const b = BOROUGHS[k], t = upper(b.name), badge = k !== 'SI';
    const total = (badge ? 22 + 9 : 0) + width(TYPE.boro, t), left = -total / 2, L = left;
    s += `<g transform="translate(${f(x)} ${f(y)}) rotate(${r})">`
      + (badge ? `<path d="M${f(L)} -12.5 Q${f(L + 11)} -9.5 ${f(L + 22)} -12.5 L${f(L + 22)} 1.5 Q${f(L + 22)} 9 ${f(L + 11)} 13.5 Q${f(L)} 9 ${f(L)} 1.5 Z" fill="url(#bezelGilt)" stroke="${C.shadow}" stroke-width="1.2" stroke-linejoin="round"/>`
        + text(String(b.n), L + 11, -0.5, { family: 'Cinzel', weight: 700, size: 16, spacing: 0 }, { fill: '#1b150e', anchor: 'middle', middle: true }) : '')
      + text(t, left + (badge ? 31 : 0), 0, TYPE.boro, { fill: 'url(#giltType)', halo: 3, middle: true }) + `</g>`;
  }
  for (const [t, x, y, r] of WATER_LABELS) s += text(t, x, y, TYPE.water, { fill: C.goldDim, anchor: 'middle', rotate: r, opacity: STYLE.water ? 1 : 0.85, middle: true, halo: STYLE.water ? 3 : 0 });
  for (const { name } of geo.bridges) {
    const [x, y, r] = bridgeLabel(name);
    s += text(name, x, y, TYPE.bridge, { fill: C.muted, anchor: 'middle', rotate: r, halo: 2.2, middle: true });
  }
  return s;
}

// ---------------------------------------------------------------- side panels
// Saddle stitching: the leather's seams. About 2.8 mm stitches at 24in.
const stitch = d => `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="1.3" stroke-dasharray="5 3" stroke-linecap="round" transform="translate(.5 .7)"/>`
  + `<path d="${d}" fill="none" stroke="#d9c69c" stroke-opacity=".6" stroke-width="1.1" stroke-dasharray="5 3" stroke-linecap="round"/>`;

// The key and Mash panels: lacquered plaques to match the Heat Track (no stitching or
// leather, as Nick preferred): a polished gilt edge with a dark seat inside it, a
// hairline, a jewel on each Deco chamfer, and a soft shadow lifting them off the hide.
function panel(x, y, w, h) {
  const c = 7; // Deco chamfer
  const outline = i => `M${f(x + c + i)} ${f(y + i)} H${f(x + w - c - i)} L${f(x + w - i)} ${f(y + c + i)} V${f(y + h - c - i)} L${f(x + w - c - i)} ${f(y + h - i)} H${f(x + c + i)} L${f(x + i)} ${f(y + h - c - i)} V${f(y + c + i)} Z`;
  const jewels = [[x + c / 2, y + c / 2], [x + w - c / 2, y + c / 2], [x + w - c / 2, y + h - c / 2], [x + c / 2, y + h - c / 2]];
  return `<path d="${outline(0)}" fill="#000" fill-opacity=".55" transform="translate(1.6 2.6)" filter="url(#blur2)"/>`
    + `<path d="${outline(0)}" fill="url(#lacquer)"/>`
    + `<path d="${outline(1.1)}" fill="none" stroke="url(#bezelGilt)" stroke-width="2.2"/>`
    + `<path d="${outline(2.5)}" fill="none" stroke="#000" stroke-opacity=".6" stroke-width=".6"/>`
    + `<path d="${outline(4.6)}" fill="none" stroke="${C.goldLine}" stroke-opacity=".4" stroke-width=".7"/>`
    + jewels.map(q => diamondAt(q, 1.7, C.goldBright)).join('');
}
// Engraved gilt lettering: the metal over a drop shadow.
const gilt = (t, x, y, spec) => text(t, x + 0.6, y + 0.9, spec, { fill: '#000', anchor: 'middle', opacity: 0.7, middle: true })
  + text(t, x, y, spec, { fill: 'url(#giltText)', anchor: 'middle', middle: true });

// Heat Track: five poker-chip sockets, the Ledger's own size (39 mm sockets 2 mm
// apart in a tray padded 6 mm), numbered left to right so a Raid's "furthest
// right on the Heat Track" reads straight off it. The 5th Heat sets off a Raid.
// It sits in a corner cut out of the map: the frame steps in around it (see
// frame()), so no coastline runs under it. Sockets look like the Ledger's, and the
// whole instrument warms from gilt towards copper and oxblood as the Heat climbs.
const HEAT = (() => {
  const d = 39 * MM, gap = 2 * MM, padX = 6 * MM, padY = 4 * MM, m = 7;
  const trayW = 5 * d + 4 * gap + 2 * padX, trayH = d + 2 * padY;
  const tx = FRAME_IN + m, ty = FRAME_IN + 11; // the title rides on the frame (heatPlate), not above the tray
  const inner = [tx + trayW + m, ty + trayH + m]; // the corner's inner hairline
  return { d, gap, padX, trayW, trayH, tx, ty, edge: [inner[0] + 6, inner[1] + 6] };
})();
// Escalation is graduated and kept subtle (Nick, 2026-10-07): each socket's floor,
// bezel, numerals and dial lines are mixed from gilt-on-lacquer towards the Raid's
// rose-copper on oxblood, by HEAT_WARM. It eases in, so the first steps only warm and
// the 5th still lands as a change of metal. (Until 2026-10-07 only the floors warmed, by
// a rust tint of 3 to 10%, and the 5th alone was copper.)
const HEAT_WARM = [0, 0.12, 0.26, 0.45, 1];
// Metals: [light, mid, shadow] for gilt bezels and engraved numerals.
const GILT = ['#f6e3a1', '#c9a437', '#6b5424'], COPPER = ['#f2c3a4', '#b8674d', '#5a2618'];
// The lacquer floors, [centre, middle, edge]: the gilt sockets' and the Raid's.
const FLOOR = ['#2b1e13', '#140d08', '#050302'], FLOOR_RAID = ['#4d1a14', '#2a0c09', '#0d0403'];
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
const mixAll = (A, B, t) => A.map((c, i) => mix(c, B[i], t));
function heatTrack() {
  const { d, gap, padX, trayW, trayH, tx, ty, edge: [ex, ey] } = HEAT;
  const a = (FRAME_OUT + FRAME_IN) / 2, R = d / 2, cy = ty + trayH / 2, mid = tx + trayW / 2;
  const bg = `<path d="M0 0 H${f(ex)} V${f(ey)} H0 Z" fill="url(#panel)"/>` + (STYLE.tramlines ? tram : stitch)(`M${a} ${a} H${f(ex - 3.4)} V${f(ey - 3.4)} H${a} Z`);
  let s = '';
  // The tray: a routed channel, shadowed under its top lip, a gilt lip catching the light below.
  const pill = `x="${f(tx)}" y="${f(ty)}" width="${f(trayW)}" height="${f(trayH)}" rx="${f(trayH / 2)}"`;
  s += `<clipPath id="heat-tray"><rect ${pill}/></clipPath>`
    + `<rect ${pill} fill="url(#heatTray)"/><rect ${pill} fill="url(#heatTrayWarm)"/>`
    + `<rect ${pill} fill="none" stroke="#000" stroke-opacity=".75" stroke-width="7" clip-path="url(#heat-tray)" filter="url(#blur2)" transform="translate(0 1.5)"/>`
    + `<rect ${pill} fill="none" stroke="url(#heatLip)" stroke-width="1.5"/>`;
  for (let i = 0; i < 5; i++) {
    const cx = tx + padX + R + i * (d + gap), raid = i === 4, w = HEAT_WARM[i], line = mix(C.goldLine, COPPER[1], w);
    // the floor: lacquer warming to oxblood, recessed under its bezel
    s += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="url(#heatFloor${i})"/>`;
    // a guilloché sunburst and an inner track ring, like a watch dial
    let rays = '';
    for (let k = 0; k < 72; k++) {
      const t = k * 5 * Math.PI / 180, r0 = k % 2 ? 9 : 6;
      rays += `M${f(cx + Math.cos(t) * r0)} ${f(cy + Math.sin(t) * r0)} L${f(cx + Math.cos(t) * (R - 7))} ${f(cy + Math.sin(t) * (R - 7))} `;
    }
    s += `<path d="${rays}" stroke="${line}" stroke-opacity=".13" stroke-width=".45"/>`
      + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R - 7)}" fill="none" stroke="${line}" stroke-opacity=".45" stroke-width=".6"/>`
      + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R - 9)}" fill="none" stroke="${line}" stroke-opacity=".2" stroke-width=".4"/>`;
    // recess: the floor darkens under the bezel's upper edge
    s += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R - 2)}" fill="url(#heatRecess)"/>`;
    // the bezel: polished metal, a dark seat inside it and a bright rim outside
    s += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R - 1.8)}" fill="none" stroke="url(#heatBezel${i})" stroke-width="3.4"/>`
      + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R - 3.7)}" fill="none" stroke="#000" stroke-opacity=".7" stroke-width=".6"/>`
      + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R - 0.1)}" fill="none" stroke="${mix(GILT[0], COPPER[0], w)}" stroke-opacity=".35" stroke-width=".5"/>`;
    // the numeral, engraved: a shadow below it, the metal on top
    const num = { family: 'Cinzel', weight: 700, size: 30, spacing: 0 }, ny = cy - (raid ? 5 : 0);
    s += text(String(i + 1), cx + 0.9, ny + 1.3, num, { fill: '#000', anchor: 'middle', opacity: 0.75, middle: true })
      + text(String(i + 1), cx, ny, num, { fill: `url(#heatText${i})`, anchor: 'middle', middle: true });
    if (raid) s += text('RAID', cx + 0.6, cy + 20.5, TYPE.small, { fill: '#000', anchor: 'middle', opacity: 0.7, middle: true })
      + text('RAID', cx, cy + 19.8, TYPE.small, { fill: 'url(#copperText)', anchor: 'middle', middle: true });
    // diamonds in the spandrels between sockets, above and below, in the metal between them
    if (i < 4) {
      const mx = cx + R + gap / 2, dm = mix(C.goldLine, COPPER[1], (w + HEAT_WARM[i + 1]) / 2);
      s += diamondAt([mx, ty + 9.5], 2.3, dm) + diamondAt([mx, ty + trayH - 9.5], 2.3, dm);
    }
  }
  return { bg, fg: s, top: heatPlate(mid) };
}
// The Heat Track's name on a gilt plate set into the board's top edge, letters cut in:
// a Deco cartouche breaking the border. Drawn over the frame.
function heatPlate(mid) {
  // it hangs from the gold edge's centre line, so nothing but the black band lies nearer the cut
  const w = width(TYPE.panelHead, 'HEAT') + 30, h = 12.5, x = mid - w / 2, y = FRAME_OUT, c = 4;
  const outline = i => `M${f(x + c + i)} ${f(y + i)} H${f(x + w - c - i)} L${f(x + w - i)} ${f(y + c + i)} V${f(y + h - c - i)} L${f(x + w - c - i)} ${f(y + h - i)} H${f(x + c + i)} L${f(x + i)} ${f(y + h - c - i)} V${f(y + c + i)} Z`;
  const ty = y + h / 2, spec = { ...TYPE.panelHead, size: 10.5 };
  return `<path d="${outline(0)}" fill="#000" fill-opacity=".55" transform="translate(.8 1.4)" filter="url(#blur2)"/>`
    + `<path d="${outline(0)}" fill="url(#bezelGilt)" stroke="#2a1d0c" stroke-width=".8"/>`
    + `<path d="${outline(2)}" fill="none" stroke="#2a1d0c" stroke-opacity=".45" stroke-width=".5"/>`
    + diamondAt([x - 5, y + h / 2], 2.2, C.goldBright) + diamondAt([x + w + 5, y + h / 2], 2.2, C.goldBright)
    + text('HEAT', mid + 1.6, ty + 0.6, spec, { fill: GILT[0], anchor: 'middle', opacity: 0.55, middle: true })
    + text('HEAT', mid + 1.6, ty, spec, { fill: '#241807', anchor: 'middle', middle: true });
}

// Tomorrow: what today settles for tomorrow, in one panel under the title (Nick,
// 2026-09-29). The Mash die, 24 mm so any usual die fits, turned by the Harbormaster; and
// tomorrow's Turn Tokens as one stack, #1 on top, so each boss who Lays Low takes the top
// token (the lowest left, as the rule says). Turn Tokens are 36 mm square; the socket fits
// the stack.
const TOMORROW = (() => {
  const mash = 24 * MM, tok = 36 * MM, mashY = 42, tokY = mashY + mash + 17;
  return { mash, tok, mashY, tokY, w: tok + 28, h: tokY + tok + 11 };
})();
// SUNSET is cut into the Turn Order socket's floor, under tomorrow's stack: the tokens
// cover it all Day, and the last boss to Lay Low takes the last one and uncovers it
// (Nick, 2026-09-30). With three players both #4s are boxed, so it still empties then.
function sunset(cx, cy) {
  const t = { family: 'Cinzel', weight: 700, size: 8.5, spacing: 1.6 };
  return text('SUNSET', cx + 0.6, cy + 0.8, t, { fill: '#000', anchor: 'middle', opacity: 0.7, middle: true })
    + text('SUNSET', cx, cy, t, { fill: 'url(#giltText)', anchor: 'middle', opacity: 0.8, middle: true });
}
function tomorrow(x, y) {
  const { mash, tok, w, h } = TOMORROW, spec = TYPE.tomorrow;
  const sock = (sx, sy, side, r) => {
    const sq = i => `x="${f(sx + i)}" y="${f(sy + i)}" width="${f(side - 2 * i)}" height="${f(side - 2 * i)}" rx="${f(r - i / 2)}"`;
    return `<rect ${sq(0)} fill="url(#heatFloor)"/><rect ${sq(0)} fill="url(#heatRecess)"/>`
      + `<rect ${sq(1.7)} fill="none" stroke="url(#bezelGilt)" stroke-width="3.4"/>`
      + `<rect ${sq(3.6)} fill="none" stroke="#000" stroke-opacity=".7" stroke-width=".6"/>`
      + `<rect ${sq(0)} fill="none" stroke="${GILT[0]}" stroke-opacity=".35" stroke-width=".5"/>`;
  };
  // name, rule, then each socket under its own label
  const cx = x + w / 2, mashY = y + TOMORROW.mashY, tokY = y + TOMORROW.tokY;
  const rule = yy => `<path d="M${f(x + 12)} ${f(yy)} H${f(x + w - 12)}" stroke="${C.goldLine}" stroke-opacity=".5" stroke-width=".6"/>`
    + diamondAt([cx, yy], 1.6, C.goldLine);
  return {
    h, w,
    fg: panel(x, y, w, h) + gilt('TOMORROW', cx, y + 15, spec) + rule(y + 23.5)
      + text('MASH', cx, mashY - 7, spec, { fill: C.body, anchor: 'middle', middle: true }) + sock(cx - mash / 2, mashY, mash, 6)
      + text('TURN ORDER', cx, tokY - 7, spec, { fill: C.body, anchor: 'middle', middle: true }) + sock(cx - tok / 2, tokY, tok, 7)
      + sunset(cx, tokY + tok / 2),
  };
}

// The key says what each type of District does (Nick, 2026-10-07: all four types, so every
// medallion on the map is named; from 2026-09-29 it was the price list alone, Speakeasy and
// High Society). The selling rows are a venue and what it buys, a barrel and a price: the
// High Society row has only Rum, which says "Rum only" without the words. The Contact Dock
// (2026-11-04; the Dock row carried it until then) Trades Moonshine up to Rum, one for one: a
// grey cube to a brown one. Since 2026-11-08 every Dock Trades, two for one: the Dock row is two grey cubes
// to a brown one (Nick: cubes, not words). Every row's first symbol starts at one left edge, so the
// symbols read as a column (Nick, 2026-11-08; the Trade rows' arrows lined up until then). The Ward carries the crown
// (Nick, 2026-10-24): a boss's home Ward is where his rivals Take the Crown. It said "Boss
// Rises" until the Rise moved to the home Borough. A barrel is drawn as the cube that stands for it on the table (Nick: grey
// Moonshine, brown Rum).
const CUBE = { moonshine: '#9b9892', rum: '#7b4a26' };
function cube(liquor, cx, cy, size) {
  const h = size / 2, col = CUBE[liquor];
  return `<rect x="${f(cx - h)}" y="${f(cy - h)}" width="${f(size)}" height="${f(size)}" rx="1.2" fill="${col}" stroke="#000" stroke-opacity=".55" stroke-width=".6" filter="url(#lift)"/>`
    + `<path d="M${f(cx - h + 1.2)} ${f(cy + h - 1.6)} V${f(cy - h + 1.2)} H${f(cx + h - 1.6)}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".7" stroke-linecap="round"/>`;
}
// A Rum barrel poured at High Society also pays a Kickback: a gilt "+1" chip after its price,
// a Ledger marker (the Ledger's markers are poker chips). Its limits are the Rulebook's.
function kickChip(cx, cy) {
  return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(KICK_R)}" fill="${C.panelB}" stroke="${C.gold}" stroke-width="1.1" filter="url(#lift)"/>`
    + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(KICK_R - 2)}" fill="none" stroke="${C.goldDim}" stroke-width=".4" stroke-dasharray="1.2 1.2"/>`
    + text('+1', cx, cy, { family: 'Barlow Condensed', weight: 700, size: 7.6, spacing: 0 }, { fill: C.goldBright, anchor: 'middle', middle: true });
}
const KICK_R = 6.5, KICK_GAP = 4; // a Trade: cubes, arrow, cube
const TRADE_MAX = 2, TRADE_STEP = 10, TRADE_W = 8 + (TRADE_MAX - 1) * TRADE_STEP + 14 + 8;
const KEY_CROWN = 13; // the Ward row's crown
// [roundel, name, what it does]: chips of [barrel, price, Kickback?], a Trade [from, to, how many], or words
const KEY_ROWS = [
  ['speak', 'Speakeasy', [['moonshine', '$200'], ['rum', '$200']]], // any barrel $200 (dive bars, 2026-11-13)
  ['hs', 'High Society', [['rum', '$500', true]]],
  ['dock', 'Dock', { trade: ['moonshine', 'rum', 1] }],
  ['ward', 'Ward', { crown: true }],
];
// The Police Squad's blue shield, the online game's Squad badge. The key's Precinct row showed it from
// 2026-11-12 until the Precincts went (2026-11-18).
const KEY_SHIELD = 13;
function squadShield(cx, cy, h) {
  const k = h / 18, tx = cx - 9 * k, ty = cy - 10 * k;
  return `<g transform="translate(${f(tx)} ${f(ty)}) scale(${f(k, 4)})" filter="url(#lift)">`
    + `<path d="M9 1.2 L16.4 4 V9.6 C16.4 14.2 13.2 17.4 9 18.8 C4.8 17.4 1.6 14.2 1.6 9.6 V4 Z" fill="#2f5fa8" stroke="${C.gold}" stroke-width="1.1" stroke-linejoin="round"/>`
    + `<path d="M9 5.4 L10.35 9.05 H14.1 L11.05 11.3 L12.25 15 L9 12.7 L5.75 15 L6.95 11.3 L3.9 9.05 H7.65 Z" fill="#f3e6c4"/></g>`;
}
// Moonshine becomes Rum: a cube, a gilt arrow, a cube.
function tradeArrow(x0, cy) {
  const x1 = x0 + 10;
  return `<path d="M${f(x0)} ${f(cy)} H${f(x1)} M${f(x1 - 3)} ${f(cy - 2.6)} L${f(x1)} ${f(cy)} L${f(x1 - 3)} ${f(cy + 2.6)}" fill="none" stroke="${C.gold}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>`;
}
function key(x, y) {
  const headW = Math.max(...KEY_ROWS.map(([, t]) => width(TYPE.keyHead, upper(t))));
  const chipsX = 28 + headW + 9, CHIP_GAP = 8; // gaps of 9 and 8 since the longer Dock names (2026-11-08)
  const chipW = (p, kick) => 12 + width(TYPE.price, p) + (kick ? KICK_GAP + 2 * KICK_R : 0);
  const rowW = what => what.trade ? TRADE_W : what.crown ? KEY_CROWN : what.shield ? KEY_SHIELD : what.words ? width(TYPE.price, what.words)
    : what.reduce((a, [, p, k]) => a + chipW(p, k), 0) + Math.max(0, what.length - 1) * CHIP_GAP;
  const chipsW = Math.max(...KEY_ROWS.map(([, , what]) => rowW(what)));
  // The pitch was 19 for the crown the High Society medallion wore until 2026-10-24, and four
  // rows; 16 since the Contact Dock row came (2026-11-04), so the key stays clear of the Hudson.
  const PITCH = 16, w = chipsX + chipsW + 12, h = 14 + (KEY_ROWS.length - 1) * PITCH + 17;
  let s = panel(x, y, w, h);
  KEY_ROWS.forEach(([k, t, what], i) => {
    const cy = y + 14 + i * PITCH, ix = x + 15;
    s += roundel(k, ix, cy, 5.4);
    s += text(upper(t), x + 28, cy, TYPE.keyHead, { fill: k === 'hs' ? C.goldBright : C.ink, middle: true });
    let cx = x + chipsX;
    if (what.trade) {
      const [from, to, n] = what.trade, ax = cx + 10 + (n - 1) * TRADE_STEP;
      for (let j = 0; j < n; j++) s += cube(from, cx + 4.5 + j * TRADE_STEP, cy, 8);
      s += tradeArrow(ax, cy) + cube(to, ax + 14.5, cy, 8);
    } else if (what.crown) {
      const kx = cx + 0.5 + KEY_CROWN / 2;
      s += icon('crown', kx, cy, KEY_CROWN, C.shadow, 5) + icon('crown', kx, cy, KEY_CROWN, C.goldBright);
    } else if (what.shield) {
      s += squadShield(cx + 0.5 + KEY_SHIELD / 2, cy, KEY_SHIELD);
    } else if (what.words) {
      s += text(what.words, cx, cy, TYPE.price, { fill: C.body, middle: true });
    } else for (const [liquor, price, kick] of what) {
      s += cube(liquor, cx + 4.5, cy, 8) + text(price, cx + 11, cy, TYPE.price, { fill: C.body, middle: true });
      if (kick) s += kickChip(cx + 11 + width(TYPE.price, price) + KICK_GAP + KICK_R, cy);
      cx += chipW(price, kick) + CHIP_GAP;
    }
  });
  // the key hangs in New Jersey: it must stay clear of the Hudson's shore
  if (x + w + 6 > njShore(y + h)) throw new Error('The key runs into the Hudson: it needs a narrower row or a shorter name');
  return { fg: s, w, h };
}

// Under the Heat corner: the Tomorrow panel, the key beside it, the title below them.
const PANELS_Y = () => HEAT.edge[1] + 12;
function sidePanels() {
  const y = PANELS_Y(), heat = heatTrack(), t = tomorrow(HEAT.tx, y), k = key(HEAT.tx + t.w + 10, y);
  return { bg: heat.bg, fg: heat.fg + t.fg + k.fg, top: heat.top };
}

// The seam round the board, between the gilt edge and the hairline. It stops at the Heat
// corner's gilt edge rather than stepping round it (Nick, 2026-10-16): the corner's own
// seam is stitched with its ground, and New Jersey's shore leaves the corner's diamond at
// 45 degrees, where lines squared round the corner boxed its start.
function seams() {
  const W = 1080, a = (FRAME_OUT + FRAME_IN) / 2, [ex, ey] = HEAT.edge.map(v => f(v));
  return (STYLE.tramlines ? tram : stitch)(`M${f(ex + 3.4)} ${a} H${W - a} V${W - a} H${a} V${f(ey + 3.4)}`);
}

// The frame's second line, midway between its gold edge and the hairline: with them, three
// lines stepping down in weight, the Deco way of finishing an edge.
const tram = d => `<path d="${d}" fill="none" stroke="${AU.gold}" stroke-opacity=".9" stroke-width="1.3"/>`;

// New Jersey's sun (STYLE.sunrise): half a disc on the Hudson shore, level with the title, and
// its rays, two shades of the ground, out to the frame behind the panels.
function sunrise() {
  const nj = geo.regions.nj, y0 = PANELS_Y() + TOMORROW.h + 14, c = [njShore(y0), y0], n = 15;
  const pt = (t, r) => { const a = (135 + 180 * t) * Math.PI / 180; return `${f(c[0] + Math.cos(a) * r)} ${f(c[1] + Math.sin(a) * r)}`; }; // from down the shore round to up it
  let rays = '', blades = '';
  for (let k = 0; k < n; k++) {
    if (k % 2 === 0) rays += `M${f(c[0])} ${f(c[1])} L${pt(k / n, 700)} L${pt((k + 1) / n, 700)} Z `;
    blades += `M${pt((k + 0.22) / n, 15)} L${pt((k + 0.22) / n, 26)} L${pt((k + 0.5) / n, 31)} L${pt((k + 0.78) / n, 26)} L${pt((k + 0.78) / n, 15)} Z `;
  }
  const arc = r => `M${pt(0, r)} A${r} ${r} 0 0 1 ${pt(1, r)} `;
  return `<clipPath id="njClip"><path d="${poly(nj)}"/></clipPath><g clip-path="url(#njClip)">${STYLE.sunrise === 'sun' ? '' : `<path d="${rays}" fill="#d9a94a" fill-opacity=".075"/>`}`
    + `<path d="${blades}" fill="${AU.gold}" fill-opacity=".85"/><path d="${arc(10)}${arc(34)}" fill="none" stroke="${AU.gold}" stroke-width="1"/></g>`;
}

// New Jersey's shore at height y: its furthest point east.
function njShore(y) {
  const p = geo.regions.nj;
  let x = -Infinity;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) return;
    x = Math.max(x, a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]));
  });
  return x;
}
function title() {
  // The map's title block: the city and the year, between Deco rules, small and level in
  // New Jersey under the panels, centred in the ground between the frame and the shore (Nick,
  // 2026-10-07: the title over one panel pushed it down, and over both they don't fit). Drawn
  // at full size and scaled to TITLE.w.
  const cityW = width(TYPE.titleCity, 'NEW YORK'), yearW = width(TYPE.titleYear, '1929');
  const diamond = (x, y, r) => `<path d="M${f(x)} ${f(y - r)} L${f(x + r)} ${f(y)} L${f(x)} ${f(y + r)} L${f(x - r)} ${f(y)} Z" fill="${AU.bright}"/>`;
  const rule = (y, gap) => `<path d="M${f(-cityW / 2)} ${y} H${f(-gap)} M${f(gap)} ${y} H${f(cityW / 2)}" stroke="${AU.gold}" stroke-width="1"/>`;
  let s = rule(-27, 9) + diamond(0, -27, 3.6);
  s += text('NEW YORK', 2.2, -5, TYPE.titleCity, { fill: 'url(#giltType)', anchor: 'middle', halo: 3.4, middle: true });
  s += rule(20, yearW / 2 + 10);
  s += text('1929', 4, 20, TYPE.titleYear, { fill: 'url(#giltType)', anchor: 'middle', halo: 3, middle: true });
  const k = TITLE.w / cityW, top = PANELS_Y() + TOMORROW.h + TITLE.gap, foot = top + (TITLE.foot - TITLE.top) * k;
  const right = njShore(foot) - 8;
  if (right - HEAT.tx < TITLE.w) throw new Error('The title no longer fits in New Jersey under the panels');
  const x = (HEAT.tx + right) / 2, y = top - TITLE.top * k;
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(k, 4)})">${s}</g>`;
}
// The title's size and place: TITLE.w wide, its block's top (the diamond, -31 at full size)
// and foot (the year, 26), TITLE.gap under the Tomorrow panel.
const TITLE = { w: STYLE.title, top: -31, foot: 26, gap: 16 };

// A quarter sunburst: rays and two arcs from (x, y), spanning a0 to a0 + 90 degrees.
function fan(x, y, a0, r) {
  const pt = (deg, rr) => { const t = deg * Math.PI / 180; return `${f(x + Math.cos(t) * rr)} ${f(y + Math.sin(t) * rr)}`; };
  let d = '';
  for (let k = 1; k <= 5; k++) d += `M${pt(a0 + k * 15, r * 0.3)} L${pt(a0 + k * 15, k % 2 ? r : r * 0.72)} `;
  const arc = rr => `M${pt(a0, rr)} A${rr} ${rr} 0 0 1 ${pt(a0 + 90, rr)} `;
  return `<path d="${d}${arc(r * 0.3)}${arc(r * 1.08)}" fill="none" stroke="${AU.line}" stroke-opacity=".75" stroke-width=".9" stroke-linecap="round"/>`;
}

function frame() {
  // The gold edge, stepping in around the Heat corner; the hairline inside it
  // follows, with a Deco step at each corner, and stops at the Heat corner's gold edge.
  const o = FRAME_OUT, i = FRAME_IN, W = 1080, st = 10, [ex, ey] = HEAT.edge.map(v => f(v));
  const hair = d => `<path d="${d}" fill="none" stroke="${AU.line}" stroke-opacity=".8" stroke-width="1"/>`;
  const diamond = (x, y, r) => `<rect x="${f(x - r)}" y="${f(y - r)}" width="${2 * r}" height="${2 * r}" transform="rotate(45 ${f(x)} ${f(y)})" fill="${AU.bright}"/>`;
  let s = `<path d="M0 0H${W}V${W}H0Z M${o} ${o}V${W - o}H${W - o}V${o}Z" fill="#0b0907" fill-rule="evenodd"/>`;
  s += `<rect x="${o}" y="${o}" width="${W - 2 * o}" height="${W - 2 * o}" fill="none" stroke="${AU.gold}" stroke-width="3"/>`;
  s += `<path d="M${ex} ${o} V${ey} H${o}" fill="none" stroke="${AU.gold}" stroke-width="3"/>`;
  s += hair(`M${ex} ${i} H${W - i - st} V${i + st} H${W - i} V${W - i - st} H${W - i - st} V${W - i} H${i + st} V${W - i - st} H${i} V${ey}`);
  s += hair(`M${i + st} ${i} H${ex - 6} V${ey - 6} H${i} V${i + st} H${i + st} Z`);
  for (const [x, y] of [[o, o], [W - o, o], [o, W - o], [W - o, W - o]]) s += diamond(x, y, 3.5);
  s += diamond(ex, ey, 3.5);
  // Deco fans in the hairline's corner steps, opening onto the map
  if (STYLE.tramlines) {
    const Q = [[W - i - st, i + st, [-1, 0], [0, 1]], [W - i - st, W - i - st, [-1, 0], [0, -1]], [i + st, W - i - st, [1, 0], [0, -1]]];
    return s + Q.map(([x, y, u1, u2]) => bladeFan({ v: [x, y], u1, u2, angle: Math.PI / 2 }, 21)).join('');
  }
  s += fan(W - i - st, i + st, 90, 18) + fan(W - i - st, W - i - st, 180, 18) + fan(i + st, W - i - st, 270, 18);
  return s;
}

// ---------------------------------------------------------------- defs
function defs(fontCss, mode) {
  let s = `<style>${fontCss}</style>`;
  for (const [k, b] of Object.entries(BOROUGHS))
    s += `<radialGradient id="fill-${k}" cx=".45" cy=".4" r=".8"><stop offset="0" stop-color="${lift(b.fill[0])}"/><stop offset="1" stop-color="${lift(b.fill[1])}"/></radialGradient>`;
  if (STYLE.foil) {
    // foil: dark, gold, a narrow highlight, gold, dark, repeated corner to corner
    const foil = (id, cols) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="170" y2="118" spreadMethod="repeat">${cols.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
    s += foil('foil', [[0, '#a87a25'], [0.3, '#cfa23a'], [0.44, '#e9c86e'], [0.51, '#fbe7ae'], [0.58, '#e9c86e'], [0.74, '#c99a34'], [1, '#a87a25']])
      + foil('foilLine', [[0, '#8f6a24'], [0.34, '#b98f33'], [0.51, '#e2c06a'], [0.68, '#b98f33'], [1, '#8f6a24']])
      + foil('foilBright', [[0, '#d9b04c'], [0.51, '#fff0c2'], [1, '#d9b04c']]);
  }
  if (STYLE.nameplates) s += `<linearGradient id="namePlate" x1="0" y1="0" x2="1" y2=".55"><stop offset="0" stop-color="#b98b33"/><stop offset=".3" stop-color="#f3dc95"/><stop offset=".5" stop-color="#d6ab4b"/><stop offset=".75" stop-color="#c0933a"/><stop offset="1" stop-color="#e6c877"/></linearGradient>`;
  s += waterDefs();
  // The Heat Track's metals and lacquer.
  const metal = (id, [lt, md, dk], x2 = 1, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${lt}"/><stop offset=".28" stop-color="${md}"/><stop offset=".52" stop-color="${dk}"/><stop offset=".78" stop-color="${md}"/><stop offset="1" stop-color="${lt}"/></linearGradient>`;
  s += metal('bezelGilt', GILT);
  const engraved = (id, [lt, md, dk]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lt}"/><stop offset=".55" stop-color="${md}"/><stop offset="1" stop-color="${dk}"/></linearGradient>`;
  s += engraved('giltText', GILT) + engraved('copperText', COPPER);
  // the map's own lettering (title and Borough names): gilt a shade brighter than the
  // Heat numerals', since it sits on the hide and the water, not on lacquer
  s += engraved('giltType', ['#f8e9b0', '#dcb955', '#a07c2c']);
  const floor = (id, [c, m, e]) => `<radialGradient id="${id}" cx=".5" cy=".58" r=".62"><stop offset="0" stop-color="${c}"/><stop offset=".75" stop-color="${m}"/><stop offset="1" stop-color="${e}"/></radialGradient>`;
  s += floor('heatFloor', FLOOR);
  // the Heat Track's sockets, each a step further from gilt towards copper (HEAT_WARM)
  HEAT_WARM.forEach((w, i) => {
    s += floor(`heatFloor${i}`, mixAll(FLOOR, FLOOR_RAID, w)) + metal(`heatBezel${i}`, mixAll(GILT, COPPER, w)) + engraved(`heatText${i}`, mixAll(GILT, COPPER, w));
  });
  s += `<linearGradient id="heatRecess" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset=".85" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#f3dc95" stop-opacity=".06"/></linearGradient>`;
  s += `<linearGradient id="stillPlate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#33241a"/><stop offset="1" stop-color="#150e09"/></linearGradient>`;
  s += `<linearGradient id="lacquer" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#261b11"/><stop offset="1" stop-color="#0e0906"/></linearGradient>`;
  s += `<linearGradient id="heatTray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050302"/><stop offset="1" stop-color="#1c140c"/></linearGradient>`;
  // the tray's floor warms towards the Raid's end, under the sockets' own warming
  s += `<linearGradient id="heatTrayWarm" x1="0" y1="0" x2="1" y2="0"><stop offset=".3" stop-color="${FLOOR_RAID[0]}" stop-opacity="0"/><stop offset="1" stop-color="${FLOOR_RAID[0]}" stop-opacity=".45"/></linearGradient>`;
  s += `<linearGradient id="heatLip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${GILT[2]}"/><stop offset=".5" stop-color="${GILT[1]}"/><stop offset="1" stop-color="${GILT[0]}"/></linearGradient>`;
  s += `<linearGradient id="panel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.panelA}"/><stop offset="1" stop-color="${C.panelB}"/></linearGradient>`;
  s += `<radialGradient id="sea" cx=".55" cy=".5" r=".75"><stop offset="0" stop-color="${lift(C.sea[0])}"/><stop offset="1" stop-color="${lift(C.sea[1])}"/></radialGradient>`;
  s += `<filter id="soft" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="4.5"/></filter>`;
  const H = WARD_HATCH, shade = MODE === 'print' ? PRINT_LIFT.wardShade : H.shade;
  s += `<pattern id="precinctHatch" patternUnits="userSpaceOnUse" width="${PRECINCT_MARK.pitch}" height="${PRECINCT_MARK.pitch}" patternTransform="rotate(-45)"><path d="M0 0 V${PRECINCT_MARK.pitch}" stroke="${PRECINCT_MARK.blue}" stroke-opacity="${PRECINCT_MARK.hatch}" stroke-width="${PRECINCT_MARK.line}"/></pattern>`;
  s += `<pattern id="wardHatch" patternUnits="userSpaceOnUse" width="${H.pitch}" height="${H.pitch}" patternTransform="rotate(45)"><rect width="${H.pitch}" height="${H.pitch}" fill="#000" fill-opacity="${shade}"/><path d="M0 0 V${H.pitch}" stroke="${C.goldLine}" stroke-opacity="${STYLE.quiet ? 0.22 : H.gold}" stroke-width="${STYLE.quiet ? 0.8 : H.line}"/></pattern>`;
  s += `<filter id="blur2" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>`;
  // lift: the Stills and zone roundels cast a soft shadow, like pieces on the board
  s += `<filter id="lift" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx=".8" dy="1.5" stdDeviation="1.3" flood-color="#000" flood-opacity=".6"/></filter>`;
  if (LEATHER[mode].board.pebbles) s += pebbleFields();
  s += leatherFilter('leather', LEATHER[mode].board) + leatherFilter('leatherWater', LEATHER[mode].water) + leatherFilter('leatherFine', LEATHER[mode].fine);
  s += `<filter id="landShadow" x="-2%" y="-2%" width="104%" height="104%"><feGaussianBlur stdDeviation="2.6"/></filter>`;
  // a harbour lamp's light on the water
  s += `<radialGradient id="lampGlow"><stop offset="0" stop-color="#f3d27a" stop-opacity=".55"/><stop offset=".35" stop-color="#e8b84a" stop-opacity=".22"/><stop offset="1" stop-color="#e8b84a" stop-opacity="0"/></radialGradient>`;
  return `<defs>${s}</defs>`;
}

// ---------------------------------------------------------------- leather
// All procedural, so it prints crisp at any size. Pebbled hide is a net of rounded
// cells parted by fine creases, so the grain is drawn as one (pebbleTile): a Voronoi
// tile of rounded pebbles, each at its own height, with a scatter of pores, blurred
// to dome them, over soft wrinkles. It is lit for shading, soft-light blended onto
// the art, given a sheen on the raised grain, then mottled like uneven dye.
// board: the land's hide, pebbles about 2.5 mm across at 24in. water: smooth calf with
// a little more sheen, so the pebbled land reads as panels inlaid in it. fine: the Heat
// corner, a finer, flatter skin stitched in. The screen presets drop the pebbles.
const LEATHER = {
  print: {
    board: { pebbles: { field: 'pebbleField', blur: 0.85, amount: 0.5, under: 0.4 }, micro: [0.9, 0.03], wrinkle: [0.016, 0.6], relief: 2.1, depth: 0.28, sheen: 0.06, dye: 0.3 },
    water: { micro: [1.1, 0.02], wrinkle: [0.012, 0.8], relief: 1.6, depth: 0.32, sheen: 0.14, dye: 0.25 },
    fine: { pebbles: { field: 'pebbleFieldFine', blur: 0.45, amount: 0.6, under: 0.6 }, micro: [1.6, 0.03], wrinkle: [0.03, 0.2], relief: 1.8, depth: 0.3, sheen: 0.05, dye: 0.12 },
  },
  screen: {
    board: { pebbles: { field: 'pebbleField', blur: 0.85, amount: 0.25, under: 0.6 }, wrinkle: [0.012, 1], relief: 2.3, depth: 0.35, sheen: 0.05, dye: 0.25 },
    water: { wrinkle: [0.012, 1], relief: 1.4, depth: 0.35, sheen: 0.05, dye: 0.25 },
    fine: { pebbles: { field: 'pebbleFieldFine', blur: 0.45, amount: 0.25, under: 0.6 }, wrinkle: [0.03, 1], relief: 1.33, depth: 0.2, sheen: 0, dye: 0.08 },
  },
};
// The pebble tile: Poisson-disc sites on a torus (irregular but even, so no clumps or
// holes), a tenth of them dropped so some pebbles grow large, and each site's Voronoi
// cell drawn shrunk by the crease and rounded. Heights are grey (white is high); pores
// are black pits. It repeats as a pattern, turned off the board's grid; the wrinkles
// and dye laid over it never repeat, which hides the seams. tile and r in board units.
const PEBBLE = { tile: 120, r: 3.4, crease: 0.32, drop: 0.1, round: 0.45, rise: [0.86, 1], pores: 0.45, seed: 1929 };
function rng(seed) { // mulberry32: the same grain on every build
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pebbleTile(id, o = PEBBLE) {
  const { tile: T, r } = o, rand = rng(o.seed);
  // Poisson-disc sites (Bridson), wrapping at the tile's edges
  const n = Math.ceil(T / (r / Math.SQRT2)), cs = T / n, grid = new Int32Array(n * n).fill(-1), sites = [], active = [];
  const torus = (a, b) => { let dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]); dx = Math.min(dx, T - dx); dy = Math.min(dy, T - dy); return dx * dx + dy * dy; };
  const cellOf = ([x, y]) => (Math.floor(y / cs) % n) * n + Math.floor(x / cs) % n;
  const crowded = q => {
    const gx = Math.floor(q[0] / cs), gy = Math.floor(q[1] / cs);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const k = grid[((gy + dy + n) % n) * n + (gx + dx + n) % n];
      if (k >= 0 && torus(sites[k], q) < r * r) return true;
    }
    return false;
  };
  const add = q => { grid[cellOf(q)] = sites.length; active.push(sites.length); sites.push(q); };
  add([rand() * T, rand() * T]);
  while (active.length) {
    const ai = Math.floor(rand() * active.length), p = sites[active[ai]];
    let placed = false;
    for (let k = 0; k < 30 && !placed; k++) {
      const a = rand() * 2 * Math.PI, d = r * (1 + rand());
      const q = [((p[0] + Math.cos(a) * d) % T + T) % T, ((p[1] + Math.sin(a) * d) % T + T) % T];
      if (!crowded(q)) { add(q); placed = true; }
    }
    if (!placed) active.splice(ai, 1);
  }
  const keep = sites.filter(() => rand() >= o.drop);
  // every site's copies in the 3 x 3 tiles round it, for the cells that wrap
  const all = [];
  for (const [x, y] of keep) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) all.push([x + i * T, y + j * T]);
  const reach = 4.5 * r, levels = [[], [], [], [], [], []];
  for (const p of keep) {
    // the cell: a square cut down by the bisector with each near site, moved in by half the crease
    let cell = [[p[0] - reach, p[1] - reach], [p[0] + reach, p[1] - reach], [p[0] + reach, p[1] + reach], [p[0] - reach, p[1] + reach]];
    for (const q of all) {
      const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
      if (!L || L > 2 * reach) continue;
      const lim = L / 2 - o.crease / 2, ux = dx / L, uy = dy / L, side = v => (v[0] - p[0]) * ux + (v[1] - p[1]) * uy - lim;
      const out = [];
      cell.forEach((a, i) => {
        const b = cell[(i + 1) % cell.length], sa = side(a), sb = side(b);
        if (sa <= 0) out.push(a);
        if (sa * sb < 0) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      });
      cell = out;
      if (cell.length < 3) break;
    }
    if (cell.length < 3) continue;
    // rounded: each corner becomes a curve between points a little way along its two edges
    const along = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const draw = (dx, dy) => {
      let d = '';
      cell.forEach((v, i) => {
        const a = cell[(i - 1 + cell.length) % cell.length], b = cell[(i + 1) % cell.length];
        const p0 = along(v, a, o.round / 2), p1 = along(v, b, o.round / 2);
        d += `${i ? 'L' : 'M'}${f(p0[0] + dx, 1)} ${f(p0[1] + dy, 1)}Q${f(v[0] + dx, 1)} ${f(v[1] + dy, 1)} ${f(p1[0] + dx, 1)} ${f(p1[1] + dy, 1)}`;
      });
      return d + 'Z';
    };
    const xs = cell.map(v => v[0]), ys = cell.map(v => v[1]), lvl = Math.floor(rand() * levels.length);
    for (const dx of [0, ...(Math.min(...xs) < 0 ? [T] : []), ...(Math.max(...xs) > T ? [-T] : [])])
      for (const dy of [0, ...(Math.min(...ys) < 0 ? [T] : []), ...(Math.max(...ys) > T ? [-T] : [])]) levels[lvl].push(draw(dx, dy));
  }
  let pores = '';
  const wraps = (v, m) => [0, ...(v < m ? [T] : []), ...(v > T - m ? [-T] : [])];
  for (let k = Math.round(keep.length * o.pores); k > 0; k--) {
    const x = rand() * T, y = rand() * T, pr = f(0.18 + rand() * 0.14);
    for (const dx of wraps(x, pr)) for (const dy of wraps(y, pr))
      pores += `M${f(x + dx - pr)} ${f(y + dy)}a${pr} ${pr} 0 1 0 ${f(2 * pr)} 0a${pr} ${pr} 0 1 0 ${f(-2 * pr)} 0`;
  }
  const body = levels.map((ds, i) => `<path fill="#${Math.round(255 * (o.rise[0] + (o.rise[1] - o.rise[0]) * i / (levels.length - 1))).toString(16).padStart(2, '0').repeat(3)}" d="${ds.join('')}"/>`).join('');
  return `<pattern id="${id}" width="${T}" height="${T}" patternUnits="userSpaceOnUse"><rect width="${T}" height="${T}" fill="#000"/>${body}<path fill="#000" d="${pores}"/></pattern>`;
}
// The fields the leather filters read through feImage: the tile laid over the board,
// turned off its grid; the fine skin's at a little over half the scale.
function pebbleFields() {
  return pebbleTile('pebbleTile')
    + `<pattern id="pebbleTileFine" href="#pebbleTile" patternTransform="rotate(-21) scale(.55)"/>`
    + `<pattern id="pebbleTileBoard" href="#pebbleTile" patternTransform="rotate(13)"/>`
    + `<rect id="pebbleField" width="1080" height="1080" fill="url(#pebbleTileBoard)"/>`
    + `<rect id="pebbleFieldFine" width="1080" height="1080" fill="url(#pebbleTileFine)"/>`;
}
function leatherFilter(id, o) {
  const grey = slope => ['R', 'G', 'B'].map(ch => `<feFunc${ch} type="linear" slope="${slope}" intercept="${f(0.5 - 0.743 * slope, 3)}"/>`).join('');
  const light = '<feDistantLight azimuth="225" elevation="48"/>';
  let s = `<filter id="${id}" x="0" y="0" width="1080" height="1080" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">`
    + `<feTurbulence type="fractalNoise" baseFrequency="${o.wrinkle[0]}" numOctaves="3" seed="9" result="wr"/>`
    + `<feColorMatrix in="wr" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${o.wrinkle[1]} 0 0 0 0" result="wrinkles"/>`;
  let height = 'wrinkles';
  if (o.pebbles) {
    // the tile's grey becomes height (alpha), blurred to dome each pebble, over the wrinkles;
    // amount and under keep the sum under 1, where the height would clip flat
    s += `<feImage href="#${o.pebbles.field}" x="0" y="0" width="1080" height="1080" result="pt"/>`
      + `<feColorMatrix in="pt" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="pa"/>`
      + `<feGaussianBlur in="pa" stdDeviation="${o.pebbles.blur}" result="pebbles"/>`
      + `<feComposite in="pebbles" in2="wrinkles" operator="arithmetic" k2="${o.pebbles.amount}" k3="${o.pebbles.under}" result="height"/>`;
    height = 'height';
  }
  if (o.micro) {
    // a fine grain over the surface, which also breaks up the lighting's 8-bit terraces
    // (on smooth calf, without it, they print as faint contour lines)
    s += `<feTurbulence type="fractalNoise" baseFrequency="${o.micro[0]}" numOctaves="2" seed="5" result="mt"/>`
      + `<feColorMatrix in="mt" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${o.micro[1]} 0 0 0 0" result="micro"/>`
      + `<feComposite in="${height}" in2="micro" operator="arithmetic" k2="1" k3="1" result="grain"/>`;
    height = 'grain';
  }
  s += `<feDiffuseLighting in="${height}" surfaceScale="${o.relief}" diffuseConstant="1" lighting-color="#fff" result="lit">${light}</feDiffuseLighting>`
    + `<feComponentTransfer in="lit" result="shade">${grey(o.depth)}</feComponentTransfer>`
    + `<feBlend in="shade" in2="SourceGraphic" mode="soft-light" result="sheen"/>`;
  if (o.sheen) {
    s += `<feSpecularLighting in="${height}" surfaceScale="${o.relief}" specularConstant=".55" specularExponent="16" lighting-color="#f1dfb8" result="spec">${light}</feSpecularLighting>`
      + `<feComposite in="sheen" in2="spec" operator="arithmetic" k2="1" k3="${o.sheen}" result="sheen2"/>`;
  }
  const top = 1 - o.dye * 0.73;
  return s + `<feTurbulence type="fractalNoise" baseFrequency=".006" numOctaves="2" seed="21" result="mot"/>`
    + `<feColorMatrix in="mot" type="matrix" values="${o.dye} 0 0 0 ${f(top, 3)}  ${o.dye} 0 0 0 ${f(top, 3)}  ${o.dye} 0 0 0 ${f(top, 3)}  0 0 0 0 1" result="dye"/>`
    + `<feBlend in="dye" in2="${o.sheen ? 'sheen2' : 'sheen'}" mode="multiply" result="hide"/>`
    // the lighting is opaque across the whole region, so keep only what lies on the art
    + `<feComposite in="hide" in2="SourceAlpha" operator="in"/></filter>`;
}

// ---------------------------------------------------------------- assemble
function allText() {
  const items = [];
  const add = (spec, t) => items.push({ ...spec, text: t });
  for (const d of DISTRICTS) {
    add(TYPE.sign, upper(d.name));
    upper(d.name).split(' ').forEach(n => add(TYPE.sign, n));
    if (d.venue) add(TYPE.signVenue, d.venue);
  }
  for (const b of Object.values(BOROUGHS)) add(TYPE.boro, upper(b.name));
  for (const [t] of WATER_LABELS) add(TYPE.water, t);
  for (const { name } of geo.bridges) add(TYPE.bridge, name);
  add(TYPE.water, RUM_ROUTE.label.text);
  if (RUM_ROUTE.label.note) add({ ...TYPE.water, size: 6.5, spacing: 2.2 }, RUM_ROUTE.label.note);
  for (const [, t, what] of KEY_ROWS) {
    add(TYPE.keyHead, upper(t));
    if (what.words) add(TYPE.price, what.words);
    else if (!what.trade && !what.crown && !what.shield) for (const [, p] of what) add(TYPE.price, p);
  }
  add(TYPE.panelHead, 'HEAT');
  add(TYPE.titleCity, 'NEW YORK');
  add(TYPE.titleYear, '1929');
  return items;
}

// A layer under one of the leather filters. Each spans the whole board with an unpainted
// rect: Chromium sizes the filter's work from the layer's bounds, and where they fell short
// of the board (the land, once the water had a layer of its own) it rendered the pebbles
// soft at preview scale, though not at 300dpi.
const hide = (id, filter, content) => `<g id="${id}" filter="url(#${filter})"><rect width="1080" height="1080" fill="none"/>${content}</g>`;
// Aged brass: every gold in the drawing, darker and greyer. A colour counts as gold by its hue
// (easing out towards the Raid's copper and the Rum cube's brown); the lettering's cream and the
// Pressure gauge's lamps are left alone.
const NOT_GOLD = new Set([C.ink, C.body, '#f5e9d9', '#e3c04f']);
function ageGold(svg) {
  const k = STYLE.brass === 1 ? 0.92 : STYLE.brass / 100;
  return svg.replace(/#[0-9a-f]{6}(?=["'])/g, hex => {
    if (NOT_GOLD.has(hex)) return hex;
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255), d = r - b, l = (r + b) / 2;
    if (!(r >= g && g > b) || l < 0.24 || d / (1 - Math.abs(2 * l - 1)) < 0.3) return hex;
    const w = Math.max(0, Math.min(1, (60 * (g - b) / d - 26) / 10)); // the hue, 26 to 36 degrees
    const g2 = Math.round(255 * (g - 0.09 * d * w)).toString(16).padStart(2, '0'); // a few degrees warmer, or it greys to khaki
    return tone(hex.slice(0, 3) + g2 + hex.slice(5), 1 - (1 - k) * w, 1 - 0.14 * w);
  });
}
function buildSvg(...a) { return STYLE.brass ? ageGold(drawSvg(...a)) : drawSvg(...a); }
function drawSvg(fontCss, mode, placed) {
  MODE = mode; PLACED = placed;
  const water = `<rect width="1080" height="1080" fill="url(#sea)"/>` + waterLining() + landShadow();
  const pierList = placePiers(), laneArt = rumRowArrow();
  const land = OFFBOARD.map(k => `<path d="${poly(geo.regions[k])}" fill="${lift(C.offboard)}"/>`).join('') + (STYLE.sunrise ? sunrise() : '')
    + districtFills() + borders() + piers(pierList) + bridges();
  const labels = DISTRICTS.map(d => placed[d.id].c.draw(placed[d.id].x, placed[d.id].y)).join('');
  const side = sidePanels(), b = mode === 'print' ? BLEED : 0, S = 1080 + 2 * b;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-b} ${-b} ${S} ${S}" width="${S}" height="${S}">`
    + `<title>Moonshine Kingdom: the City Map</title>`
    + defs(fontCss, mode)
    + (b ? `<rect x="${-b}" y="${-b}" width="${S}" height="${S}" fill="#0b0907"/>` : '')
    + hide('water', 'leatherWater', water)
    + laneArt.lines
    + hide('map', 'leather', land + seams())
    + hide('panel-grounds', 'leatherFine', side.bg)
    + `<g id="lamps">${lamps(pierList)}</g>`
    + `<g id="labels">${mapLabels()}${laneArt.labels}${labels}</g>`
    + `<g id="panels">${side.fg}${title()}</g>`
    + `<g id="frame">${frame()}${side.top}</g>`
    + `</svg>\n`;
}

// Latin subset only, inlined as data URIs so the SVG renders the same in any
// browser, offline included. All four families are OFL.
async function embeddedFonts(browser) {
  const ctx = await browser.newContext();
  const get = async (url) => {
    const res = await ctx.request.get(url);
    if (!res.ok()) throw new Error(`Font fetch failed (${res.status()}): ${url}`);
    return res;
  };
  const out = [];
  const css = await (await get(FONTS)).text();
  for (const block of css.match(/\/\* latin \*\/\s*@font-face\s*\{[^}]*\}/g) || []) {
    const src = block.match(/url\(([^)]+)\)/)[1];
    const b64 = (await (await get(src)).body()).toString('base64');
    out.push(block.replace(/\/\* latin \*\/\s*/, '').replace(src, 'data:font/woff2;base64,' + b64));
  }
  await ctx.close();
  if (!out.length) throw new Error('No fonts came back from Google Fonts');
  return out.join('\n');
}

// Real advance widths from the browser, so clusters and labels are sized exactly.
async function measure(browser, fontCss, items) {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><head><style>${fontCss}</style></head><body><svg id="m" width="10" height="10"></svg></body></html>`);
  const widths = await page.evaluate(async (list) => {
    await Promise.all(list.map(i => document.fonts.load(`${i.italic ? 'italic ' : ''}${i.weight} ${i.size}px "${i.family}"`)));
    const svg = document.getElementById('m');
    return list.map(i => {
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('font-family', i.family); t.setAttribute('font-weight', i.weight);
      t.setAttribute('font-size', i.size); t.setAttribute('letter-spacing', i.spacing);
      if (i.italic) t.setAttribute('font-style', 'italic');
      t.textContent = i.text; svg.appendChild(t);
      const w = t.getComputedTextLength(); t.remove();
      return w;
    });
  }, items);
  await page.close();
  return new Map(items.map((i, k) => [wkey(i, i.text), widths[k]]));
}

// The Still numeral's ink, for laying it out by what shows (tools/still_art.js): each
// digit's [left, right] ink from its origin, the gap between two 0s' inks, and the digits'
// cap height, from the browser's own text metrics at the numeral's size.
async function measureInk(browser, fontCss) {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><head><style>${fontCss}</style></head><body></body></html>`);
  // measured ten times over size, since the browser rounds ink bounds to whole pixels
  const ink = await page.evaluate(async (size) => {
    const k = 10, font = `${size * k}px "Bebas Neue"`;
    await document.fonts.load(font);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = font;
    const m = c => ctx.measureText(c), digits = {};
    for (const c of '0123456789') { const t = m(c); digits[c] = [-t.actualBoundingBoxLeft / k, t.actualBoundingBoxRight / k]; }
    return { digits, gap: m('0').width / k - (digits[0][1] - digits[0][0]), cap: m('H').actualBoundingBoxAscent / k };
  }, STILL.NUM.size);
  await page.close();
  return ink;
}

// Each output: [file, scale, svg, quality, trim]. trim cuts a print SVG's bleed off,
// for the preview; otherwise the whole SVG is rendered, bleed and all.
async function render(browser, outputs) {
  for (const [file, scale, svg, quality = 90, trim = false] of outputs) {
    const size = +svg.match(/<svg[^>]* width="([\d.]+)"/)[1], b = trim ? (size - 1080) / 2 : 0;
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: scale });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#000">${svg}</body></html>`);
    await page.evaluate(async () => { await document.fonts.ready; });
    // the 300dpi render outlasts the default 30s screenshot timeout, so give it no limit
    await page.screenshot({ path: file, clip: { x: b, y: b, width: size - 2 * b, height: size - 2 * b }, timeout: 0, ...(file.endsWith('.jpg') ? { quality } : {}) });
    await page.close();
    if (!file.startsWith(os.tmpdir())) console.log('wrote', path.relative(ROOT, file));
  }
}

// Chromium's PDF doesn't say which part of the page is bleed, and a printer may take the whole page for
// the board. So its page object is rewritten with the trim and bleed boxes, as an update added to the
// file's end. size and bleed in points. Chromium rounds the page up to a whole pixel and lays the board at
// its top left, and a PDF measures from the bottom, so top is the page's own height.
function markTrim(file, size, bleed) {
  const pdf = fs.readFileSync(file), text = pdf.toString('latin1');
  const page = text.match(/\n(\d+) 0 obj\n(<<\/Type \/Page\n[\s\S]*?)>>\nendobj/), trailer = text.match(/trailer\n<<([\s\S]*?)>>\nstartxref\n(\d+)/);
  if (!page || !trailer) throw new Error("The PDF isn't laid out as markTrim expects, so its trim box is missing");
  const top = +page[2].match(/\/MediaBox \[0 0 \S+ (\S+)\]/)[1];
  const box = (name, m) => `/${name} [${[m, top - size + m, size - m, top - m].map(v => v.toFixed(3)).join(' ')}]\n`;
  const obj = `${page[1]} 0 obj\n${page[2]}\n${box('BleedBox', 0)}${box('TrimBox', bleed)}>>\nendobj\n`, at = pdf.length + 1, xref = at + obj.length;
  const tail = `xref\n${page[1]} 1\n${String(at).padStart(10, '0')} 00000 n \ntrailer\n<<${trailer[1]}\n/Prev ${trailer[2]}>>\nstartxref\n${xref}\n%%EOF\n`;
  fs.appendFileSync(file, Buffer.from('\n' + obj + tail, 'latin1'));
}
// The print PDF: one 24in page holding the 300dpi render as a JPEG. Printing the SVG
// straight to PDF would rasterise its filters at the browser's own, lower resolution.
async function printPdf(browser, svg) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'board-'));
  const jpg = path.join(tmp, 'board.jpg'), html = path.join(tmp, 'board.html');
  await render(browser, [[jpg, BOARD_PX / 1080, svg, 92]]);
  const inch = BOARD_IN * (1080 + 2 * BLEED) / 1080; // the page includes the bleed
  fs.writeFileSync(html, `<!doctype html><html><head><style>@page{size:${inch}in ${inch}in;margin:0}html,body{margin:0}img{display:block;width:${inch}in;height:${inch}in}</style></head><body><img src="board.jpg"></body></html>`);
  const page = await browser.newPage();
  await page.goto('file://' + html);
  await page.evaluate(() => document.images[0].decode());
  await page.pdf({ path: OUT.printPdf, width: `${inch}in`, height: `${inch}in`, printBackground: true, pageRanges: '1' });
  markTrim(OUT.printPdf, inch * 72, BLEED * BOARD_IN * 72 / 1080);
  await page.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('wrote', path.relative(ROOT, OUT.printPdf));
}

(async () => {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
  // Chromium ignores HTTPS_PROXY, so pass it on where one is set (cloud sandboxes).
  const browser = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  const fontCss = await embeddedFonts(browser);
  WIDTHS = await measure(browser, fontCss, allText());
  STILL.setInk(await measureInk(browser, fontCss));
  const placed = placeAll();
  for (const d of DISTRICTS) {
    const { x, y, c, open } = placed[d.id];
    console.log(`  ${d.id.padEnd(15)} sign at ${f(x, 0)},${f(y, 0)}  margin ${f(open, 0)}  room ${f(room(d, placed[d.id]), 0)} cm²  hangers ${f(placed[d.id].hang, 0)}  off ${f(placed[d.id].off, 0)}${c.opts.stacked ? ' stacked' : ''}${c.opts.drop ? ' drop' : ''}`);
  }
  if (arg('report')) { // each District's placement and room, and its sign's shapes, as JSON
    const report = Object.fromEntries(DISTRICTS.map(d => {
      const { x, y, c, hang } = placed[d.id];
      const shapes = SIGN_SHAPES(d).map(([opts, cost]) => { const k = cluster(d, opts); return { opts, cost, w: k.w, h: k.h }; });
      return [d.id, { zone: d.zone, x, y, w: c.w, h: c.h, hang, room: room(d, placed[d.id]), shapes }];
    }));
    fs.writeFileSync(arg('report'), JSON.stringify(report, null, 1));
  }
  if (process.argv.includes('--rooms')) return browser.close(); // the placements alone, for trying a drafting change
  if (PROOF) {
    const svg = buildSvg(fontCss, arg('mode') || 'screen', placed), base = path.join(PROOF, STYLE_ARG.replace(/[^\w-]+/g, '_'));
    fs.mkdirSync(PROOF, { recursive: true });
    fs.writeFileSync(base + '.svg', svg);
    await render(browser, [[base + '.jpg', +arg('scale') || 2, svg, 92, true]]);
    console.log('wrote', base + '.svg and .jpg');
    return browser.close();
  }
  const print = buildSvg(fontCss, 'print', placed), screen = buildSvg(fontCss, 'screen', placed);
  fs.mkdirSync(DIR, { recursive: true });
  for (const [file, svg] of [[OUT.printSvg, print], [OUT.screenSvg, screen]]) {
    fs.writeFileSync(file, svg);
    console.log('wrote', path.relative(ROOT, file));
  }
  const outputs = [[OUT.screenJpg, 2, screen], [OUT.printJpg, 2, print, 90, true]];
  const full = process.argv.includes('--print');
  if (full) outputs.push([OUT.printPng, BOARD_PX / 1080, print], [OUT.screenLarge, 4, screen]);
  await render(browser, outputs);
  if (full) await printPdf(browser, print);
  await browser.close();
  stampCityMap(screen + print);
})();

// The City Map page links the board's images by a fixed name, and the site sends no
// cache headers, so a browser could keep showing an old board after a rebuild (Nick,
// 2026-10-24: the Print toggle showed the old one). Each link carries ?v= and a hash of
// the board, so the URLs change only when the board does.
function stampCityMap(svgs) {
  const page = path.join(ROOT, 'City Map v0.9.html');
  const v = require('crypto').createHash('sha1').update(svgs).digest('hex').slice(0, 10);
  const html = fs.readFileSync(page, 'utf8');
  const out = html.replace(/(Art\/Board\/Board%20v0\.9%20\((?:screen|print%20preview|print)\)\.(?:jpg|pdf))(\?v=\w+)?/g, `$1?v=${v}`);
  if (out !== html) { fs.writeFileSync(page, out); console.log('stamped City Map v0.9.html, v=' + v); }
}
