// Builds src/components/admin/admin-glass.generated.css
// WHAT IT DOES: reads every admin file, finds each colour class it uses (bg-lime-400, hover:text-white, ...)
// and writes one override rule per class, mapped to the VEYNS glass palette.
// The rules only apply while the page has the class "veyns-glass" (admin dashboard only).
// Run from the project folder:  node scripts/gen-admin-glass.mjs
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOTS = process.argv.slice(2).length ? process.argv.slice(2) : ['src/components/admin'];
const OUT = process.env.GLASS_OUT || 'src/components/admin/admin-glass.generated.css';

// ---------- palette (the only colours the admin may show) ----------
const CH = [245, 245, 240]; // champagne white  = text
const EM = [47, 191, 113];  // emerald          = highlight
const RD = [255, 90, 95];   // red              = negative / expense / delete
const PK = [244, 114, 182]; // pink = replaces every purple / violet / fuchsia
const BG = [11, 13, 12];    // charcoal         = text on emerald buttons
const WH = [255, 255, 255]; // glass tint
const f = (n) => String(Math.round(n * 1000) / 1000);
const rgba = (c, a = 1) => (a >= 1 ? `rgb(${c[0]} ${c[1]} ${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${f(a)})`);

// ---------- helpers ----------
const NEUTRAL = new Set(['zinc', 'slate', 'gray', 'neutral', 'stone']);
const WARM = new Set(['amber', 'yellow', 'orange', 'sky', 'blue', 'cyan']);
const PINKISH = new Set(['violet', 'purple', 'fuchsia', 'indigo', 'pink']); // status colours -> quiet champagne
const GREENISH = new Set(['lime', 'teal', 'green']);
const REDISH = new Set(['red', 'rose']);
const NEUTRAL_TEXT = { 50: 0.95, 100: 0.92, 200: 0.85, 300: 0.72, 400: 0.6, 500: 0.45, 600: 0.34, 700: 0.3 };

function resolve(prop, family, shade, alpha) {
  const a = alpha; // may be undefined
  const A = a ?? 1;
  const s = shade ? Number(shade) : 0;
  if (prop === 'text') {
    if (family === 'white') return rgba(CH, A);
    if (family === 'black') return rgba(BG, A);
    if (NEUTRAL.has(family)) return rgba(CH, (NEUTRAL_TEXT[s] ?? 0.6) * A);
    if (GREENISH.has(family)) return rgba(EM, A);
    if (family === 'emerald') return s <= 200 ? rgba(CH, 0.9 * A) : s >= 700 ? rgba(EM, 0.65 * A) : rgba(EM, A);
    if (REDISH.has(family)) return rgba(RD, A);
    if (WARM.has(family)) return rgba(CH, 0.85 * A);
    if (PINKISH.has(family)) return rgba(PK, A);
  }
  if (prop === 'bg') {
    if (family === 'white') return A > 0.3 ? rgba(CH, A) : null;
    if (family === 'black') return null;
    if (GREENISH.has(family)) return s >= 900 ? rgba(EM, 0.12) : rgba(EM, A);
    if (family === 'emerald') return s >= 300 && s <= 600 ? rgba(EM, A) : rgba(WH, a === undefined ? 0.07 : 0.08);
    if (REDISH.has(family)) return s >= 800 ? rgba(RD, 0.2 * (a ?? 0.8)) : rgba(RD, A);
    if (PINKISH.has(family)) return s >= 800 ? rgba(PK, 0.14) : rgba(PK, A);
    if (WARM.has(family)) {
      if (s >= 800) return rgba(CH, 0.06);
      return a === undefined ? rgba(CH, 0.8) : rgba(CH, Math.min(a * 0.6, 0.16));
    }
    if (NEUTRAL.has(family)) {
      if (a !== undefined) return rgba(WH, Math.min(a * 0.5, 0.2));
      return s <= 300 ? rgba(CH, 0.85) : s <= 500 ? rgba(CH, 0.4) : rgba(WH, 0.16);
    }
  }
  if (prop === 'border') {
    if (family === 'white' || family === 'black') return null;
    if (GREENISH.has(family)) return rgba(EM, A);
    if (family === 'emerald') return s >= 300 && s <= 600 ? rgba(EM, A) : rgba(WH, 0.12);
    if (REDISH.has(family)) return rgba(RD, a ?? 0.45);
    if (PINKISH.has(family)) return rgba(PK, a ?? 0.5);
    if (WARM.has(family) || NEUTRAL.has(family)) return rgba(CH, (a ?? 0.5) * 0.6);
  }
  if (prop === 'ring') {
    if (family === 'white') return rgba(CH, A);
    if (GREENISH.has(family) || family === 'emerald') return rgba(EM, A);
    if (REDISH.has(family)) return rgba(RD, A);
    if (WARM.has(family)) return rgba(CH, 0.6);
    if (PINKISH.has(family)) return rgba(PK, A);
  }
  if (prop === 'outline' || prop === 'accent') {
    if (PINKISH.has(family)) return rgba(PK, A);
    if (GREENISH.has(family) || family === 'emerald') return rgba(EM, A);
    if (REDISH.has(family)) return rgba(RD, A);
  }
  if (prop === 'fill' || prop === 'stroke') {
    if (family === 'black') return rgba(BG, A);
    if (PINKISH.has(family)) return rgba(PK, A);
    if (REDISH.has(family)) return rgba(RD, A);
    if (GREENISH.has(family) || family === 'emerald') return rgba(EM, A);
  }
  if (prop === 'divide') {
    if (family === 'emerald') return rgba(WH, 0.08);
  }
  return null;
}

// glass panels (blurred) and wells (dark inset) for the old dark-green hex backgrounds
const GLASS = '#171918'; // flat grey panel
const PANEL_HEX = ['041913', '061d16', '141817', '171c1a', '0d2e26', '071f19', '0b1511', '0d1210', '071610', '061c16', '08291f', '062c21', '04261d'];
const WELL_HEX = ['03120d', '04140f', '051813', '07130f'];
const HEX_FULL = {};
for (const h of PANEL_HEX) HEX_FULL[h] = { bg: GLASS, glass: true };
for (const h of WELL_HEX) HEX_FULL[h] = { bg: '#101211' };
HEX_FULL['020b08'] = { bg: 'transparent' };
HEX_FULL['082d22'] = { bg: rgba(EM, 0.16) };
HEX_FULL['141817'] = { bg: '#171918', glass: true }; // old "dark green button" -> emerald tint

function resolveHex(prop, hex, alpha) {
  const h = hex.toLowerCase();
  if (prop === 'text') return h === 'd4af37' ? rgba(EM, 1) : null;
  if (prop !== 'bg') return null;
  if (h === '020b08' && alpha !== undefined) return { bg: 'rgba(11,13,12,0.92)', glass: true };
  if (h === '071f19' && alpha !== undefined) return { bg: 'rgba(255,255,255,0.04)' };
  if (HEX_FULL[h]) return HEX_FULL[h];
  // any other very dark hex (old dark-green shades) -> treat like a panel, so nothing green is left behind
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  if (Math.max(r, g, b) < 0x50) return { bg: GLASS, glass: true };
  return null;
}

// ---------- scan ----------
function walk(p, out = []) {
  const st = statSync(p);
  if (st.isDirectory()) { for (const n of readdirSync(p)) walk(join(p, n), out); }
  else if (['.tsx', '.ts', '.jsx', '.js'].includes(extname(p))) out.push(p);
  return out;
}
const PROPS = 'bg|text|border|ring|outline|accent|fill|stroke|divide';
const FAMS = 'lime|emerald|green|teal|zinc|gray|slate|neutral|stone|red|rose|amber|yellow|orange|sky|blue|cyan|violet|purple|fuchsia|indigo|pink|white|black';
const PREFIX = '(?:(?:[a-z][a-z0-9-]*(?:-\\[[^\\]\\s]+\\])?|\\[[^\\]\\s]+\\]):)*';
const RE = new RegExp(
  `(?<![\\w\\-:/\\[\\].#])(${PREFIX})(${PROPS})-(?:(${FAMS})(?:-(\\d{2,3}))?|\\[#([0-9a-fA-F]{3,8})\\])(?:/(\\d+|\\[[0-9.]+\\]))?(?![\\w\\-])`, 'g');

const found = new Map(); // token -> {variants, prop, family, shade, hex, alpha}
for (const root of ROOTS) {
  for (const file of walk(root)) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(RE)) {
      const [token, variants, prop, family, shade, hex, al] = m;
      let alpha;
      if (al) alpha = al.startsWith('[') ? Number(al.slice(1, -1)) : Number(al) / 100;
      found.set(token, { variants, prop, family, shade, hex, alpha });
    }
  }
}

// ---------- selector building ----------
const esc = (s) => s.replace(/([^a-zA-Z0-9_-])/g, '\\$1');
const MEDIA = { sm: '640px', md: '768px', lg: '1024px', xl: '1280px', '2xl': '1536px' };
const PSEUDO = { hover: ':hover', focus: ':focus', 'focus-visible': ':focus-visible', 'focus-within': ':focus-within', active: ':active', disabled: ':disabled', first: ':first-child', last: ':last-child', odd: ':nth-child(odd)', even: ':nth-child(even)', placeholder: '::placeholder', after: '::after', before: '::before', file: '::file-selector-button' };
const PEER = { 'peer-checked': ':checked', 'peer-focus-visible': ':focus-visible', 'peer-focus': ':focus' };
const GROUP = { 'group-hover': ':hover', 'group-focus': ':focus', 'group-focus-within': ':focus-within' };
const unhandled = new Set();

function build(token, v) {
  const parts = v.variants ? v.variants.slice(0, -1).split(/:(?![^\[]*\])/) : [];
  let pseudo = '', group = '', peer = '', attrs = '', media = null;
  for (const p of parts) {
    if (PSEUDO[p]) pseudo += PSEUDO[p];
    else if (PEER[p]) peer = `.peer${PEER[p]} ~ `;
    else if (GROUP[p]) group = `.group${GROUP[p]} `;
    else if (MEDIA[p]) media = MEDIA[p];
    else if (/^data-\[([\w-]+)=([\w-]+)\]$/.test(p)) { const [, k, val] = p.match(/^data-\[([\w-]+)=([\w-]+)\]$/); attrs += `[data-${k}="${val}"]`; }
    else if (/^aria-(selected|checked|pressed|expanded|current)$/.test(p)) attrs += `[aria-${p.slice(5)}="true"]`;
    else if (/^\[&/.test(p)) { return null; }
    else { unhandled.add(token); return null; }
  }
  const cls = '.' + esc(token);
  const sel = `body.veyns-glass ${group}${peer}${cls}${attrs}${pseudo}`;
  return { sel, media, weight: parts.length };
}

// ---------- colours written inside the code (chart lines, sparklines, legend dots) ----------
const KNOWN = { a3e635: '#2fbf71', '34d399': '#7be3a8', '38bdf8': '#f5f5f0', fbbf24: '#c9c9c2', e879f9: '#f472b6', a78bfa: '#f9a8d4', '60a5fa': '#8e8e88', f87171: '#ff5a5f', '93a89b': '#a5a5a0', d4af37: '#2fbf71', '8ace00': '#2fbf71' };
function classifyHex(h) {
  h = h.toLowerCase();
  if (KNOWN[h]) return KNOWN[h];
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (mx * 255 < 0x50) return mx * 255 < 8 ? null : '#171918'; // very dark -> grey panel
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (sat < 0.18) return null; // greys and whites stay
  let hue = d === 0 ? 0 : mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  if (hue >= 55 && hue < 105) return '#2fbf71';
  if (hue >= 105 && hue < 175) return l > 0.55 ? '#7be3a8' : '#2fbf71';
  if (hue >= 12 && hue < 55) return '#c9c9c2';
  if (hue >= 175 && hue < 250) return '#8e8e88';
  if (hue >= 250 && hue < 345) return '#f472b6';
  return '#ff5a5f';
}
const hexFound = new Set();
const HEXRE = /(?<![\[\w#&])#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![\w])/g;
for (const root of ROOTS) for (const file of walk(root)) for (const m of readFileSync(file, 'utf8').matchAll(HEXRE)) hexFound.add(m[1].toLowerCase());
let codeCss = '';
for (const h of [...hexFound].sort()) {
  const to = classifyHex(h); if (!to) continue;
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const rgb = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  const rgbText = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  for (const a of ['stroke', 'fill', 'stop-color', 'flood-color']) codeCss += `body.veyns-glass [${a}="#${h}" i]{${a}:${to}}\n`;
  for (const a of ['background', 'background-color', 'border-color', 'stroke', 'fill', 'accent-color']) codeCss += `body.veyns-glass [style*="${a}: ${rgbText}"]{${a}:${to} !important}\n`;
  codeCss += `body.veyns-glass [style^="color: ${rgbText}"],body.veyns-glass [style*="; color: ${rgbText}"]{color:${to} !important}\n`;
}

// ---------- emit ----------
const PROP_CSS = { bg: 'background-color', text: 'color', border: 'border-color', outline: 'outline-color', accent: 'accent-color', fill: 'fill', stroke: 'stroke', ring: '--tw-ring-color', divide: 'border-color' };
const rules = []; let kept = 0;
const skipped = [];
for (const [token, v] of found) {
  let decl;
  if (v.hex) {
    const r = resolveHex(v.prop, v.hex, v.alpha);
    if (!r) { skipped.push(token); continue; }
    if (typeof r === 'string') decl = `${PROP_CSS[v.prop]}:${r}`;
    else decl = `background-color:${r.bg}` + (r.glass ? ';outline:1px solid rgba(255,255,255,0.06);outline-offset:-1px' : '');
  } else {
    let val = resolve(v.prop, v.family, v.shade, v.alpha);
    // colours we keep as they are (white/black tints) still need a rule when they are a hover/focus/... state,
    // otherwise the stronger base rules above would hide them
    if (!val && v.variants && (v.family === 'white' || v.family === 'black')) val = rgba(v.family === 'white' ? WH : [0, 0, 0], v.alpha ?? 1);
    if (!val) { skipped.push(token); continue; }
    decl = `${PROP_CSS[v.prop]}:${val}`;
  }
  const b = build(token, v); if (!b) continue;
  let sel = b.sel;
  if (v.prop === 'divide') sel = sel.replace(/(\.[^\s]+)$/, '$1 > :not([hidden]) ~ :not([hidden])');
  rules.push({ ...b, sel, decl, token }); kept++;
}
rules.sort((x, y) => (x.media ? 1 : 0) - (y.media ? 1 : 0) || x.weight - y.weight || x.token.localeCompare(y.token));
let css = `/* AUTO-GENERATED by scripts/gen-admin-glass.mjs - do not edit by hand. Re-run the script after adding colours. */\n`;
let open = null;
for (const r of rules) {
  if (r.media !== open) { if (open) css += '}\n'; if (r.media) css += `@media (min-width:${r.media}){\n`; open = r.media; }
  css += `${r.sel}{${r.decl}}\n`;
}
if (open) css += '}\n';
css += `/* colours written inside the code (charts, sparklines, legend dots) */\n` + codeCss;
writeFileSync(OUT, css);
console.log(`code colours mapped: ${[...hexFound].filter((h) => classifyHex(h)).length} of ${hexFound.size}`);
console.log(`classes found: ${found.size}  rules written: ${kept}  left as-is: ${skipped.length}`);
if (unhandled.size) console.log('NOT HANDLED (tell Claude):', [...unhandled].join('  '));
const hexLeft = skipped.filter((t) => /\[#/.test(t));
if (hexLeft.length) console.log('hex colours left as they are:', hexLeft.join('  '));
