// Writes /theme.css from scripts/theme-tokens.json. The CSS is generated: change
// the JSON and run this, never edit theme.css by hand.
//
//   node scripts/theme-build.mjs           write theme.css
//   node scripts/theme-build.mjs --check   exit 1 if theme.css differs
//
// A token is named mx-{ink|paper|fixed}-{role}-{n}. The band (the part after
// mx-) says which ground it sits on today: ink is dark, paper is light,
// fixed is the same in both themes. `base` is the value on :root.
//
// Plain Node, no dependencies.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Roles that take their themed value from the palette, and roles that never do.
const PALETTE_ROLES = ['bg', 'bg-alt', 'surface', 'border', 'border-control', 'text', 'text-muted', 'text-faint',
  'accent-text', 'accent-fill', 'ai-text', 'ok-text', 'bad-text', 'soon-text'];
const ROLES = [...PALETTE_ROLES, 'tint', 'shadow', 'veil', 'focus', 'on-accent'];
const THEMES = ['light', 'dark'];
const TOKEN_NAME = /^mx-(?:ink|paper|fixed)-([a-z-]+)-\d+$/;
const NAMED = { white: '#FFFFFF', black: '#000000' };

// One spelling per color: uppercase 6 or 8 digit hex, or rgba() without spaces
// and with a leading zero on the alpha.
export function canonicalColor(literal) {
  const text = String(literal).trim().toLowerCase();
  if (Object.hasOwn(NAMED, text)) return NAMED[text];
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text)?.[1];
  if (hex) return '#' + (hex.length < 6 ? hex.replace(/./g, '$&$&') : hex).toUpperCase();
  const rgba = /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d*\.?\d+)\s*\)$/.exec(text);
  if (rgba) {
    const [r, g, b, a] = rgba.slice(1).map(Number);
    if (Math.max(r, g, b) <= 255 && a <= 1) return `rgba(${r},${g},${b},${a})`;
  }
  throw new Error(`not a color this site spells: ${literal}`);
}

function checkColor(value, where) {
  let canonical;
  try { canonical = canonicalColor(value); } catch (error) { throw new Error(`${where}: ${error.message}`); }
  if (canonical !== value) throw new Error(`${where}: write ${canonical}, not ${value}`);
}

const BAND_THEME = { ink: 'light', paper: 'dark' };

// [r, g, b, alpha, form] of a canonical color; form is how to write it back.
function parts(color) {
  const hex = /^#([0-9A-F]{6})([0-9A-F]{2})?$/.exec(color);
  if (hex) {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
    return { rgb: [r, g, b], alpha: hex[2] ? parseInt(hex[2], 16) / 255 : 1, form: hex[2] ? `hex8:${hex[2]}` : 'hex' };
  }
  const [r, g, b, a] = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(color).slice(1).map(Number);
  return { rgb: [r, g, b], alpha: a, form: 'rgba' };
}

// rgb in the form (and with the alpha) of `like`.
function withRgb(like, rgb, alpha) {
  const { alpha: a, form } = parts(like);
  if (alpha === undefined && form === 'hex') return '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase();
  if (alpha === undefined && form.startsWith('hex8:'))
    return '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase() + form.slice(5);
  return `rgba(${rgb.join(',')},${alpha ?? a})`;
}

const rgbOf = (key, where) => {
  const rgb = String(key).split(',').map(Number);
  if (rgb.length !== 3 || rgb.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) throw new Error(`${where}: not r,g,b: ${key}`);
  return rgb;
};

// A token's value in the theme that re-values its band. The order: its own
// explicit value; the rule for its role; the palette value of its role with the
// token's alpha. Anything else is an error naming the token.
function themedValue(name, token, theme, palette, rules) {
  if (token[theme] !== undefined) return token[theme];
  const { rgb, alpha } = parts(token.base);
  const round = (n) => Math.round(n * 100) / 100;
  if (token.role === 'tint') {
    const hues = rules?.tint?.[theme] ?? {};
    const to = hues[rgb.join(',')];
    if (to === undefined) throw new Error(`${name}: tint hue ${rgb.join(',')} has no ${theme} rule in rules.tint.${theme}; give it an explicit ${theme} value`);
    return withRgb(token.base, rgbOf(to, `rules.tint.${theme}.${rgb.join(',')}`));
  }
  if (theme === 'light' && token.role === 'shadow') return `rgba(15,23,42,${Math.max(0.04, round(alpha / 4))})`;
  if (theme === 'light' && token.role === 'veil') return `rgba(240,246,250,${alpha})`;
  if (PALETTE_ROLES.includes(token.role)) {
    const value = palette[theme]?.[token.role];
    if (value === undefined) throw new Error(`${name}: palette.${theme} has no ${token.role}; give it an explicit ${theme} value`);
    return alpha === 1 && parts(token.base).form === 'hex' ? value : withRgb(token.base, parts(value).rgb);
  }
  throw new Error(`${name}: role ${token.role} has no ${theme} rule; give it an explicit ${theme} value`);
}

export function buildThemeCss({ palette, tokens, rules = {} }, svgTokens) {
  for (const [theme, values] of Object.entries(palette)) {
    if (!THEMES.includes(theme)) throw new Error(`palette.${theme}: the themes are ${THEMES.join(' and ')}`);
    for (const [role, value] of Object.entries(values)) {
      if (!PALETTE_ROLES.includes(role)) throw new Error(`palette.${theme}: ${role} is not a palette role`);
      checkColor(value, `palette.${theme}.${role}`);
    }
  }
  for (const [key, byTheme] of Object.entries(rules)) {
    if (key !== 'tint') throw new Error(`rules.${key}: only rules.tint is read`);
    for (const [theme, hues] of Object.entries(byTheme)) {
      if (!THEMES.includes(theme)) throw new Error(`rules.tint.${theme}: the themes are ${THEMES.join(' and ')}`);
      for (const [from, to] of Object.entries(hues)) { rgbOf(from, `rules.tint.${theme}`); rgbOf(to, `rules.tint.${theme}.${from}`); }
    }
  }
  for (const [name, token] of Object.entries(tokens)) {
    const named = TOKEN_NAME.exec(name)?.[1];
    if (!named) throw new Error(`${name}: not an mx-{ink|paper|fixed}-{role}-{n} token name`);
    if (!ROLES.includes(token.role)) throw new Error(`${name}: unknown role ${token.role}`);
    if (named !== token.role) throw new Error(`${name}: the name says ${named}, the role field says ${token.role}`);
    checkColor(token.base, `${name}.base`);
    const band = name.split('-')[1];
    for (const theme of THEMES) {
      if (token[theme] === undefined) continue;
      checkColor(token[theme], `${name}.${theme}`);
      if (BAND_THEME[band] !== theme)
        throw new Error(`${name}.${theme}: ${band} tokens take ${BAND_THEME[band] ? `only a ${BAND_THEME[band]} value` : 'no themed value'}`);
    }
  }

  const names = Object.keys(tokens).sort();
  const lines = ['/* Generated by scripts/theme-build.mjs from scripts/theme-tokens.json. Do not edit by hand. */', ':root{'];
  for (const name of names) lines.push(`  --${name}:${tokens[name].base};`);
  lines.push('}');
  // A theme re-values one band: light the ink tokens, dark the paper tokens.
  // Without data-theme (no JavaScript) :root alone applies, which is today's design.
  for (const [band, theme] of Object.entries(BAND_THEME)) {
    lines.push(`html[data-theme="${theme}"]{`, `  color-scheme:${theme};`);
    for (const name of names.filter((n) => n.split('-')[1] === band))
      lines.push(`  --${name}:${themedValue(name, tokens[name], theme, palette, rules)};`);
    lines.push('}');
  }
  // SVG color attributes: :where() has no specificity, so every page rule still
  // beats these, as it beats a presentation attribute.
  for (const name of [...new Set(svgTokens)].sort()) {
    if (!Object.hasOwn(tokens, name)) throw new Error(`${name}: used in a data-mx-* attribute but not a token`);
    for (const [attr, property] of [['fill', 'fill'], ['stroke', 'stroke'], ['stop', 'stop-color']])
      lines.push(`:where([data-mx-${attr}="${name}"]){${property}:var(--${name})}`);
  }
  return lines.join('\n') + '\n';
}

// Token names in data-mx-fill|stroke|stop attributes across the site files: the
// tracked pages, styles and scripts, plus the renderers that write page markup.
function svgTokensInSite() {
  const files = execFileSync('git', ['ls-files', '-z', '--', '*.html', '*.css', '*.js', 'scripts/render-specialties.mjs',
    'scripts/render-exams.mjs', 'scripts/render-prices.mjs', 'scripts/render-tracks.mjs', 'scripts/build-sources-page.mjs'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter((file) => file && file !== 'theme.css' && !/^(docs|design-system|\.design-sync)\//.test(file))
    .filter((file) => !file.startsWith('scripts/') || file.endsWith('.mjs'));
  return files.filter((file) => existsSync(join(root, file))).flatMap((file) =>
    [...readFileSync(join(root, file), 'utf8').matchAll(/data-mx-(?:fill|stroke|stop)=["'](mx-[a-z0-9-]+)["']/g)].map((m) => m[1]));
}

function main() {
  const tokens = JSON.parse(readFileSync(join(root, 'scripts/theme-tokens.json'), 'utf8'));
  const css = buildThemeCss(tokens, svgTokensInSite());
  const path = join(root, 'theme.css');
  if (existsSync(path) && readFileSync(path, 'utf8') === css) { console.log('ok       theme.css'); return; }
  if (process.argv.includes('--check')) { console.log('DRIFT    theme.css (run: node scripts/theme-build.mjs)'); process.exit(1); }
  writeFileSync(path, css);
  console.log('written  theme.css');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
