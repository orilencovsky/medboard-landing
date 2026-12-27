// Moves the site's color literals into the tokens of scripts/theme-tokens.json,
// and proves that doing so changed no color.
//
//   node scripts/theme-tokenize.mjs scan <file>                 id line group literal snippet
//   node scripts/theme-tokenize.mjs apply <file...>             rewrite by scripts/theme-map.json
//   node scripts/theme-tokenize.mjs verify --base <rev> [file...]
//   node scripts/theme-tokenize.mjs ratchet [--write [--allow-raise]]   raw literals per site file
//
// scripts/theme-map.json is { "<file>": fileMap }, where fileMap is
//   { defaults: { "<group>|<literal>": token }, overrides: { id: token },
//     keep: ["<group>|<literal>" | id] }  or  { extends: "<file>", ... }.
//
// verify turns the working file back into literals and compares it with the file
// at <rev>. It may say "same" only if no color changed, so it undoes exactly what
// apply does and nothing else: everything it does not recognize is compared byte
// for byte. A file is read as CSS only where CSS can be: in a page that is the
// <style> elements, style="" attributes and scripts, never its prose.
//
// Plain Node, no dependencies.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonicalColor } from './theme-build.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const HEX = String.raw`#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])`;
const SIMPLE_RGBA = String.raw`(?<![\w-])[rR][gG][bB][aA]\([^()]*\)`;
// Color syntax canonicalColor cannot spell. An error where a color is expected.
const OTHER_SYNTAX = String.raw`(?<![\w-])(?:[rR][gG][bB][aA](?=\([^()]*\()|(?:rgb|hsla?|hwb|lab|lch|oklab|oklch|color)(?=\())`;
const NAME = String.raw`(?<![\w.#$-])(?:[wW]hite|[bB]lack)(?![\w(-])`;
const COLOR = new RegExp(`${HEX}|${SIMPLE_RGBA}|${OTHER_SYNTAX}|(${NAME})`, 'g');
const VAR = /var\(--(mx-[a-z0-9-]+)\)/g;
// The link added for theme.css: a whole line, or, in a minified page, exactly the tag inside one.
// The pattern is only for ids; what detokenize removes is decided by themeLinks.
const LINE_LINK = /^<link rel="stylesheet" href="\/theme\.css"\s*\/?>$/;
const INLINE_LINK = '<link rel="stylesheet" href="/theme.css">';
const LINK = /^[ \t]*<link rel="stylesheet" href="\/theme\.css"\s*\/?>[ \t]*(?:\r?\n|$)|<link rel="stylesheet" href="\/theme\.css">/gm;
const SVG_PAIR = /(?<=\s)(fill|stroke|stop-color)=(\\?["'])([^"'\\<>]*)\2 data-mx-(fill|stroke|stop)=\2(mx-[a-z0-9-]+)\2/g;
const SVG_ATTRS = ['fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'color'];
const MX_ATTR = { fill: 'fill', stroke: 'stroke', 'stop-color': 'stop' };

// --- What kind of text is where --------------------------------------------

function group(property) {
  if (property.startsWith('--')) return `var:${property}`;
  const name = property.toLowerCase();
  if (['color', '-webkit-text-fill-color', 'caret-color', 'text-decoration-color'].includes(name)) return 'text';
  if (name.startsWith('background') || name === 'scrollbar-color') return 'ground';
  if (/^(border|outline|column-rule)/.test(name)) return 'line';
  if (['box-shadow', '-webkit-box-shadow', 'text-shadow', 'filter', '-webkit-filter'].includes(name)) return 'shadow';
  if (['fill', 'stroke', 'stop-color'].includes(name)) return 'svg';
  if (/^(-webkit-)?mask/.test(name)) return 'mask';
  return null;
}

// 'page', 'css' or 'js'. The file name decides; the text is guessed at only for a
// caller that has no name.
function language(text, file) {
  const extension = /\.(html|css|m?js)$/i.exec(file ?? '')?.[1].toLowerCase();
  if (extension) return { html: 'page', css: 'css' }[extension] ?? 'js';
  if (/^\s*</.test(text)) return 'page';
  return /(^|\n)[ \t]*(import\s|export\s|(const|let|var)\s+[\w$]+\s*=|(async\s+)?function\b|\(function\b)|\.style\./.test(text)
    ? 'js' : 'css';
}

// After one of these words a slash starts a regex, not a division.
const BEFORE_REGEX = new Set(['return', 'typeof', 'instanceof', 'case', 'in', 'of', 'new', 'delete', 'void', 'throw', 'else',
  'do', 'yield', 'await']);

// Marks the comments and strings of a script or stylesheet.
function lex(text, start, end, script, comment, string) {
  const templates = []; // brace depth inside each open ${ }
  let quote = '';
  let last = ''; // last significant character of code, to tell a regex from a division
  let word = ''; // the last name in the code; starts with '.' when it is a property
  for (let i = start; i < end; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (quote) {
      string[i] = 1;
      if (c === '\\') { string[++i] = 1; continue; }
      if (c === quote) { quote = ''; last = c; }
      else if (quote === '`' && c === '$' && next === '{') { string[++i] = 1; templates.push(0); quote = ''; last = '{'; }
      else if (c === '\n' && quote !== '`') quote = '';
      else if (c === '/' && next === '*' && quote === '`') {
        // A CSS comment in a stylesheet held by a template literal.
        const close = text.indexOf('*/', i + 2);
        if (close !== -1 && close < end && !text.slice(i, close).includes('`')) { comment.fill(1, i, close + 2); i = close + 1; }
      }
      continue;
    }
    if (c === '/' && next === '*') {
      const close = text.indexOf('*/', i + 2);
      const stop = close === -1 || close + 2 > end ? end : close + 2;
      comment.fill(1, i, stop);
      i = stop - 1;
    } else if (script && c === '/' && next === '/') {
      let stop = text.indexOf('\n', i);
      if (stop === -1 || stop > end) stop = end;
      comment.fill(1, i, stop);
      i = stop - 1;
    } else if (script && c === '/' && (last === '' || '(,=:[!&|?{};+-*%<>~^'.includes(last)
      ? !/(\+\+|--)\s*$/.test(text.slice(Math.max(start, i - 8), i)) : /[\w$]/.test(last) && BEFORE_REGEX.has(word))) {
      let inClass = false;
      let close = i + 1;
      for (; close < end && text[close] !== '\n'; close++) {
        if (text[close] === '\\') close++;
        else if (text[close] === '[') inClass = true;
        else if (text[close] === ']') inClass = false;
        else if (text[close] === '/' && !inClass) break;
      }
      // No closing slash on the line: it was a division after all.
      if (text[close] === '/') i = close;
      last = '/';
    } else if (c === '"' || c === "'" || (script && c === '`')) {
      quote = c;
      string[i] = 1;
    } else {
      if (templates.length) {
        if (c === '{') templates[templates.length - 1]++;
        else if (c === '}') {
          if (templates[templates.length - 1] === 0) { templates.pop(); quote = '`'; string[i] = 1; continue; }
          templates[templates.length - 1]--;
        }
      }
      if (/[\w$]/.test(c)) word = /[\w$]/.test(text[i - 1] ?? '') ? word + c : (last === '.' ? `.${c}` : c);
      if (!/\s/.test(c)) last = c;
    }
  }
}

// Splits a file into { kind: 'css' | 'js' | 'attr', start, end } and blanks its
// comments. `code` has the same length and line breaks as `text`.
function parse(text, file) {
  const comment = new Uint8Array(text.length);
  const string = new Uint8Array(text.length);
  const regions = [];
  const links = []; // the <link> tags of a page: not those a comment, a script, a style or an attribute holds
  const region = (kind, start, end, extra) => {
    regions.push({ kind, start, end, ...extra });
    if (kind !== 'attr') lex(text, start, end, kind === 'js', comment, string);
  };
  const kind = language(text, file);
  if (kind !== 'page') region(kind, 0, text.length);
  else {
    const markup = /<!--[\s\S]*?(?:-->|$)|<[a-zA-Z!/](?:"[^"]*"|'[^']*'|[^'">])*>/g;
    for (let m; (m = markup.exec(text));) {
      const tag = m[0];
      if (tag.startsWith('<!--')) { comment.fill(1, m.index, m.index + tag.length); continue; }
      const element = /^<([\w-]+)/.exec(tag)?.[1].toLowerCase();
      if (!element) continue;
      if (element === 'link') links.push({ start: m.index, end: m.index + tag.length });
      const attrs = /(?<=[\s"'/])([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/dg;
      for (let a; (a = attrs.exec(tag));) {
        const [from, to] = a.indices[2] ?? a.indices[3] ?? a.indices[4];
        const name = a[1].toLowerCase();
        const at = [m.index + from, m.index + to];
        if (name === 'style') region('css', ...at);
        else if (name.startsWith('on')) region('js', ...at);
        else region('attr', ...at, { name, element, tag });
      }
      if (element === 'script' || element === 'style') {
        const close = new RegExp(`</${element}`, 'ig');
        close.lastIndex = markup.lastIndex;
        const end = close.exec(text)?.index ?? text.length;
        const type = /\stype\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1].toLowerCase();
        if (element === 'style') region('css', markup.lastIndex, end);
        else if (!type || /javascript|module/.test(type)) region('js', markup.lastIndex, end);
        markup.lastIndex = end;
      }
    }
  }
  const chars = text.split('');
  // split('') and the masks both count UTF-16 units.
  for (let i = 0; i < chars.length; i++) if (comment[i] && chars[i] !== '\n') chars[i] = ' ';
  const code = chars.join('');
  return { code, string, regions, links, data: dataUris(code, string) };
}

// Where each data: URI starts and ends. A color inside one belongs to an image,
// which does not see the page's custom properties.
function dataUris(code, string) {
  const found = [];
  for (const match of code.matchAll(/(?<![\w-])data:(?:[\w.+-]+\/[\w.+-]+|(?=[;,]))/gi)) {
    const at = match.index;
    const opener = /(url\(\s*)?(\\?["'`])?$/i.exec(code.slice(Math.max(0, at - 20), at));
    const [, url, quote] = opener;
    let end;
    if (string[at]) {
      // The string around the URI, which in a script is not the url("...") quote
      // inside it, and may go on: 'data:...,' + svg + '...'.
      let from = at;
      while (from > 0 && string[from - 1]) from--;
      const outer = /["'`]/.test(code[from]) ? code[from] : '`';
      end = concatenation(code, closing(code, at, outer) + 1);
    } else if (quote) end = closing(code, at, quote);
    else if (url) {
      let depth = 0;
      for (end = at; end < code.length && !(code[end] === ')' && depth === 0); end++) depth += { '(': 1, ')': -1 }[code[end]] ?? 0;
    } else continue; // "data: ..." in running text
    found.push({ start: at, end, base64: /^[^,"']*;base64,/i.test(code.slice(at, at + 200)) });
  }
  return found;
}

// The index of the quote that closes a string opened by `quote`.
function closing(code, from, quote) {
  for (let i = from; i < code.length; i++) {
    if (code.startsWith(quote, i)) return i;
    if (code[i] === '\\') i++;
  }
  return code.length;
}

// The index where the + chain that follows a string ends.
function concatenation(code, i) {
  const space = () => { while (/\s/.test(code[i] ?? '')) i++; };
  for (space(); code[i] === '+'; space()) {
    i++;
    space();
    for (let depth = 0; i < code.length; i++) {
      const c = code[i];
      if (c === '"' || c === "'" || c === '`') i = closing(code, i + 1, c);
      else if (c === '(' || c === '[' || c === '{') depth++;
      else if (c === ')' || c === ']' || c === '}') { if (!depth) return i; depth--; }
      else if (!depth && (c === '+' || c === ';' || c === ',' || c === '\n')) break;
    }
  }
  return i;
}

// The CSS property whose value holds position `at`, or null.
function declaration(code, start, at, inScript, string) {
  let depth = 0;
  for (let i = at - 1; i >= start; i--) {
    const c = code[i];
    if (c === ')') depth++;
    else if (c === '(') { if (depth) depth--; }
    else if (depth) continue;
    else if (c === ';' || c === '{' || c === '}') return null;
    else if (c === ':') {
      const before = code.slice(Math.max(start, i - 80), i);
      const found = /(?:^|[;{"'`\s(]|\\n)(--[\w-]+|-?[a-zA-Z][\w-]*)\s*$/.exec(before);
      // In a script, `name:` outside a string is an object key, where var() may
      // not work (canvas, chart options).
      if (!found || (inScript && !string[i])) return null;
      return found[1];
    }
  }
  return null;
}

function scriptAssignment(code, start, at) {
  const before = code.slice(Math.max(start, at - 300), at);
  const statement = before.slice(Math.max(...[';', '{', '}', '\n'].map((c) => before.lastIndexOf(c))) + 1);
  const custom = /\.style\.setProperty\(\s*['"]([-\w]+)['"]\s*,[^()]*$/.exec(statement);
  if (custom) return custom[1];
  const assigned = /\.style\.([a-zA-Z]+)\s*(?<![=!<>])=(?!=)/.exec(statement)?.[1];
  return assigned ? assigned.replace(/[A-Z]/g, '-$&').toLowerCase().replace(/^webkit-/, '-webkit-') : null;
}

// What sits at [at, at + length): { group } for a color in CSS, { group, attr }
// for an SVG color attribute, { error } for a color this tool cannot place, or
// null for text that is not a color at all.
function classify(parsed, at, length) {
  const { code, string, regions } = parsed;
  if (code.slice(at, at + length).trim() === '') return null; // a comment
  const region = regions.find((r) => at >= r.start && at + length <= r.end);
  if (!region) return null;
  const uri = parsed.data.find((d) => at >= d.start && at < d.end);
  if (uri) {
    // Base64 can spell "white"; it holds no other color this tool could read.
    return uri.base64 && /^[a-z]+$/i.test(code.slice(at, at + length)) ? null : { group: 'data-uri' };
  }
  if (region.kind === 'attr') {
    const value = code.slice(region.start, region.end);
    if (value.trim() !== code.slice(at, at + length)) return null;
    const { name, element, tag } = region;
    if (SVG_ATTRS.includes(name)) {
      if (!MX_ATTR[name]) return { error: `no data-mx attribute for ${name}=` };
      if (!/["']/.test(code[region.end])) return { error: `quote the ${name}= value` };
      return { group: 'svg', attr: name, quoteEnd: region.end + 1, quote: code[region.end] };
    }
    if (element === 'meta' && /\sname\s*=\s*["']theme-color["']/i.test(tag)) return null;
    if (/^(href|xlink:href|src|id|for|alt|title|value|placeholder|class|name)$|^(data|aria)-/.test(name)) return null;
    return { error: `unknown property: attribute ${name}` };
  }

  const before = code.slice(Math.max(0, at - 40), at);
  const after = code.slice(at + length, at + length + 120);
  if (/(&|https?:\/\/[^\s"'`();{}]*|url\(\s*\\?["']?|href=\\?["']?|(?:querySelector(?:All)?|closest|matches)\(\s*["'`])$/.test(before)) return null;
  if (code[at] === '#' && /^[\w\s.,>+~:()[\]="*#-]*\{(?!\{)/.test(after)) return null; // an id selector

  const inScript = region.kind === 'js';
  let property = declaration(code, region.start, at, inScript, string);
  // An SVG attribute inside markup that a script builds.
  if (inScript) {
    const attribute = /(?<=[\s"'`])(fill|stroke|stop-color)=(\\?["'])$/.exec(before);
    if (attribute && after.startsWith(attribute[2]) && string[at]) {
      return { group: 'svg', attr: attribute[1], quoteEnd: at + length + attribute[2].length, quote: attribute[2] };
    }
    property ??= scriptAssignment(code, region.start, at);
  }
  // A color a script compares or searches for is data: rewriting it changes what
  // the script does, and turning it back would hide that.
  if (inScript && (/(?:[=!]==?|\.[\w$]+\()\s*\\?["'`]$/.test(before) || /^\\?["'`]\s*[=!]==?/.test(after)))
    return { error: 'a color the script compares or searches for' };
  if (!property) return { error: 'unknown property' };
  const kind = group(property);
  if (!kind) return { error: `unknown property: ${property}` };
  // '#22D3EE' + alpha or #22D3EE${alpha}: the color is only half there, and
  // var(--x)80 is not a color.
  if (inScript && (after.startsWith('${') || /^["'`]\s*\+(?!\s*["'`][;\s,)}!])/.test(after)))
    return { error: 'a color joined to what follows it' };
  return { group: kind };
}

// Every color in the text. With strict off, what cannot be classified is left
// alone, so it is compared byte for byte.
function colors(text, strict, file) {
  const parsed = parse(text, file);
  const found = [];
  const fail = (at, what) => {
    throw new Error(`line ${lineOf(text, at)}: ${what}: ${snippet(text, at)}`);
  };
  for (const match of parsed.code.matchAll(COLOR)) {
    const at = match.index;
    const raw = match[0];
    const named = match[1] !== undefined;
    const place = classify(parsed, at, raw.length);
    if (!place) continue;
    // "white" is an ordinary word unless it is the value of a color property.
    if (named && (place.error || (parsed.regions.some((r) => r.kind === 'js' && at >= r.start && at < r.end) && !parsed.string[at]))) continue;
    let literal;
    let error = place.error;
    if (!error) try { literal = canonicalColor(raw); } catch (e) { error = e.message; }
    if (error) { if (strict) fail(at, error); continue; }
    found.push({ ...place, literal, start: at, end: at + raw.length });
  }
  return { found, parsed };
}

function lineOf(text, at) { return text.slice(0, at).split('\n').length; }
function snippet(text, at) {
  const from = Math.max(text.lastIndexOf('\n', at) + 1, at - 50);
  const to = text.indexOf('\n', at);
  return text.slice(from, Math.min(to === -1 ? text.length : to, at + 30)).trim();
}

// --- Exports ----------------------------------------------------------------

const ANY_COLOR = new RegExp(`${HEX}|${SIMPLE_RGBA}|${NAME}`, 'g');

// The 80 characters before a literal plus the literal, spelled the way they were
// before any of the file was tokenized, so an id survives a partial apply.
function idOf(text, { start, literal }, tokens) {
  const before = detokenizeLoose(text.slice(Math.max(0, start - 600), start), tokens)
    .replace(ANY_COLOR, (c) => { try { return canonicalColor(c); } catch { return c; } });
  return createHash('sha1').update(before.slice(-80) + literal).digest('hex').slice(0, 8);
}

function detokenizeLoose(text, tokens) {
  return text.replace(VAR, (all, name) => tokens?.[name]?.base ?? all).replace(/ data-mx-(?:fill|stroke|stop)=\\?["'][\w-]+\\?["']/g, '').replace(LINK, '');
}

export function scan(text, tokens, file) {
  return colors(text, true, file).found.map((o) => ({
    id: idOf(text, o, tokens), line: lineOf(text, o.start), group: o.group, literal: o.literal, snippet: snippet(text, o.start),
  }));
}

function mxAttribute(text, o) {
  if (!o.attr) return null;
  const q = o.quote === '\\' ? '\\\\["\']' : o.quote;
  return new RegExp(`^ data-mx-${MX_ATTR[o.attr]}=${q}(mx-[a-z0-9-]+)${q}`).exec(text.slice(o.quoteEnd, o.quoteEnd + 100))?.[1] ?? null;
}

export function tokenize(text, fileMap, tokens, file) {
  const { defaults = {}, overrides = {}, keep = [] } = fileMap;
  const edits = [];
  const unmapped = [];
  const check = (name, o) => {
    const where = `line ${lineOf(text, o.start)}: ${o.group}|${o.literal}`;
    if (!Object.hasOwn(tokens, name)) throw new Error(`${where}: ${name} is not a token`);
    if (canonicalColor(tokens[name].base) !== o.literal) throw new Error(`${where}: ${name} is ${tokens[name].base}, not ${o.literal}`);
  };
  for (const o of colors(text, true, file).found) {
    const present = mxAttribute(text, o);
    if (present) { check(present, o); continue; }
    const id = idOf(text, o, tokens);
    const key = `${o.group}|${o.literal}`;
    if (o.group === 'data-uri') {
      if (overrides[id] ?? defaults[key]) throw new Error(`line ${lineOf(text, o.start)}: ${key} is inside a data: URI, where var() does not work`);
      continue;
    }
    if (keep.includes(id)) continue;
    let name = overrides[id];
    if (name === undefined) {
      if (keep.includes(key) || o.group === 'mask') continue;
      name = defaults[key];
    }
    if (name === undefined) { unmapped.push(`line ${lineOf(text, o.start)} ${id} ${key}`); continue; }
    check(name, o);
    if (!o.attr) edits.push([o.start, o.end, `var(--${name})`]);
    else {
      const q = o.quote;
      edits.push([o.quoteEnd, o.quoteEnd, ` data-mx-${MX_ATTR[o.attr]}=${q}${name}${q}`]);
    }
  }
  if (unmapped.length) throw new Error(`unmapped colors:\n  ${unmapped.join('\n  ')}`);
  let out = text;
  for (const [start, end, replacement] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, start) + replacement + out.slice(end);
  return out;
}

// The positions of var(--mx-*) that stand where CSS will resolve them.
function varRefs(text, parsed) {
  return [...parsed.code.matchAll(VAR)].filter((m) => {
    const place = classify(parsed, m.index, m[0].length);
    return place && !place.error && !place.attr && place.group !== 'data-uri';
  });
}

// What of the text is there only to load theme.css: a real tag of the page, with
// its line if it has one to itself. In a minified page, exactly the tag.
function themeLinks(text, parsed) {
  return parsed.links.flatMap(({ start, end }) => {
    const tag = text.slice(start, end);
    const from = text.lastIndexOf('\n', start) + 1;
    const rest = /^[ \t]*(?:\r?\n|$)/.exec(text.slice(end));
    if (LINE_LINK.test(tag) && rest && /^[ \t]*$/.test(text.slice(from, start))) return [{ start: from, end: end + rest[0].length }];
    return tag === INLINE_LINK ? [{ start, end }] : [];
  });
}

export function detokenize(text, tokens, file) {
  const parsed = parse(text, file);
  let out = text;
  for (const match of varRefs(text, parsed).reverse()) {
    const base = tokens[match[1]]?.base;
    if (base !== undefined) out = out.slice(0, match.index) + base + out.slice(match.index + match[0].length);
  }
  // A data-mx attribute goes only when its token is the color it stands next to:
  // theme.css makes the token win over the attribute.
  out = out.replace(SVG_PAIR, (all, attr, q, value, kind, name) => {
    let same = false;
    try { same = MX_ATTR[attr] === kind && canonicalColor(value) === tokens[name]?.base; } catch {}
    return same ? `${attr}=${q}${value}${q}` : all;
  });
  for (const { start, end } of themeLinks(out, parse(out, file)).reverse()) out = out.slice(0, start) + out.slice(end);
  return out;
}

function canonicalText(text, file) {
  let out = text;
  // Inside a data: URI every byte counts.
  for (const o of colors(text, false, file).found.filter((c) => c.group !== 'data-uri').reverse()) out = out.slice(0, o.start) + o.literal + out.slice(o.end);
  return out;
}

export function sameColors(a, b, file) { return canonicalText(a, file) === canonicalText(b, file); }

// --- Command line ------------------------------------------------------------

// Pages the renderers write from a source file. They are verified with it.
const SPECIALTIES = ['anesthesia', 'cardiology', 'family-medicine', 'geriatrics', 'nephrology', 'obgyn', 'orthopedics',
  'pediatrics', 'psychiatry'];
const BUILT_SOURCES = ['obgyn', 'pediatrics', 'psychiatry', 'anesthesia', 'orthopedics'].map((id) => `${id}/sources.html`);
const GENERATED = {
  'specialty.template.html': [...SPECIALTIES.map((id) => `${id}.html`), ...BUILT_SOURCES],
  'exams.template.html': ['exams.html'],
  'prices.template.html': ['prices.html'],
  'scripts/build-sources-page.mjs': BUILT_SOURCES,
};

const path = (file) => join(root, file);
const readJson = (file, missing) => (existsSync(path(file)) ? JSON.parse(readFileSync(path(file), 'utf8')) : missing);
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] });
const gitHas = (object) => { try { git('cat-file', '-e', object); return true; } catch { return false; } };

function fileMapFor(map, file, seen = new Set()) {
  const own = map[file];
  if (!own?.extends) return own ?? {};
  if (seen.has(file)) throw new Error(`theme-map.json: ${file} extends itself`);
  seen.add(file);
  if (!map[own.extends]) throw new Error(`theme-map.json: ${file} extends ${own.extends}, which is not mapped`);
  const parent = fileMapFor(map, own.extends, seen);
  return {
    defaults: { ...parent.defaults, ...own.defaults },
    overrides: { ...parent.overrides, ...own.overrides },
    keep: [...(parent.keep ?? []), ...(own.keep ?? [])],
  };
}

// The override and keep ids that name no color in the file. Looked for in the
// file with its tokens turned back, so a second apply still finds them.
function staleIds(text, fileMap, tokens, file) {
  const original = detokenize(text, tokens, file);
  const ids = new Set(scan(original, tokens, file).map((o) => o.id));
  return [
    ...Object.keys(fileMap.overrides ?? {}).map((id) => ['override', id]),
    ...(fileMap.keep ?? []).filter((entry) => !entry.includes('|')).map((id) => ['keep', id]),
  ].filter(([, id]) => !ids.has(id));
}

function siteFiles() {
  return git('ls-files', '-z', '--', '*.html', '*.css', '*.js',
    'scripts/render-specialties.mjs', 'scripts/render-exams.mjs', 'scripts/render-prices.mjs', 'scripts/render-tracks.mjs', 'scripts/build-sources-page.mjs')
    .toString('utf8').split('\0')
    // theme.css holds the token values; theme.js holds the two <meta name="theme-color"> values, which cannot be var().
    .filter((file) => file && file !== 'theme.css' && file !== 'theme.js' && !/^(docs|design-system|\.design-sync)\//.test(file))
    .filter((file) => !file.startsWith('scripts/') || file.endsWith('.mjs'))
    .filter((file) => existsSync(path(file)));
}

// What the round trip cannot see: the text is right but the page does not get
// the color, because theme.css is missing, stale or not linked.
function unserved(file, text, tokens) {
  const parsed = parse(text, file);
  const uses = [
    ...varRefs(text, parsed).map((m) => ({ at: m.index, name: m[1] })),
    ...[...parsed.code.matchAll(/ data-mx-(fill|stroke|stop)=\\?["'](mx-[a-z0-9-]+)/g)].map((m) => ({ at: m.index, name: m[2], kind: m[1] })),
  ].sort((a, b) => a.at - b.at);
  if (!uses.length) return null;
  const css = existsSync(path('theme.css')) ? readFileSync(path('theme.css'), 'utf8') : '';
  const rootBlock = /:root\{([^}]*)\}/.exec(css)?.[1] ?? '';
  // Only a link detokenize removes: a media="print" link loads nothing on screen.
  const linked = !file.endsWith('.html') || themeLinks(text, parsed).length > 0;
  for (const { at, name, kind } of uses) {
    const base = tokens[name]?.base;
    let why = null;
    if (!linked) why = 'the page does not link /theme.css';
    else if (base === undefined || !rootBlock.includes(`--${name}:${base};`)) why = `theme.css does not set --${name} to its base`;
    else if (kind && !css.includes(`:where([data-mx-${kind}="${name}"])`)) why = `theme.css has no data-mx-${kind} rule for ${name}`;
    if (why) return { line: lineOf(text, at), why };
  }
  return null;
}

function verify(rev, files, map) {
  git('rev-parse', '--verify', '--quiet', `${rev}^{commit}`);
  const tokens = readJson('scripts/theme-tokens.json').tokens;
  const baseTokens = gitHas(`${rev}:scripts/theme-tokens.json`)
    ? JSON.parse(git('show', `${rev}:scripts/theme-tokens.json`).toString('utf8')).tokens : {};
  if (!files.length) {
    files = [...new Set(Object.keys(map).flatMap((file) => [file, ...(GENERATED[file] ?? [])]))]
      .filter((file) => existsSync(path(file)) || gitHas(`${rev}:${file}`));
  }
  let differs = false;
  const report = (file, line, why) => {
    differs = true;
    console.log(`DIFFERS  ${file}:${line}${why ? ` (${why})` : ''}`);
  };
  if (!files.length) throw new Error('nothing to verify: scripts/theme-map.json maps no file');
  for (const file of files) {
    if (!gitHas(`${rev}:${file}`)) {
      if (!existsSync(path(file))) throw new Error(`${file}: no such file here or at ${rev}`);
      console.log(`new      ${file}`);
      continue;
    }
    if (!existsSync(path(file))) { report(file, 1, 'deleted'); continue; }
    const before = git('show', `${rev}:${file}`);
    const now = readFileSync(path(file));
    const text = now.toString('utf8');
    // Bytes that are not UTF-8 would all read as the same replacement character.
    if (!Buffer.from(text).equals(now) && !before.equals(now)) { report(file, 1, 'not UTF-8'); continue; }
    const was = canonicalText(detokenize(before.toString('utf8'), baseTokens, file), file).split('\n');
    const is = canonicalText(detokenize(text, tokens, file), file).split('\n');
    let i = 0;
    while (i < was.length && i < is.length && was[i] === is[i]) i++;
    if (i < was.length || i < is.length) {
      // Count back in the theme.css link lines that detokenize removed.
      let line = i + 1;
      for (const { start, end } of themeLinks(text, parse(text, file))) {
        if (text[end - 1] === '\n' && lineOf(text, start) <= line) line++;
      }
      report(file, line);
      continue;
    }
    const problem = unserved(file, text, tokens);
    if (problem) report(file, problem.line, problem.why);
    else console.log(`same     ${file}`);
  }
  return differs ? 1 : 0;
}

function ratchet(write, allowRaise, map) {
  const counts = {};
  for (const file of siteFiles().sort()) {
    const text = readFileSync(path(file), 'utf8');
    const { keep = [] } = fileMapFor(map, file);
    const tokens = readJson('scripts/theme-tokens.json').tokens;
    let found;
    try { found = colors(text, true, file).found; } catch (error) { throw new Error(`${file}: ${error.message}`); }
    const raw = found.filter((o) => o.group !== 'mask' && !mxAttribute(text, o)
      && !keep.includes(`${o.group}|${o.literal}`) && !keep.includes(idOf(text, o, tokens)));
    if (raw.length) counts[file] = raw.length;
  }
  const allowed = readJson('scripts/theme-ratchet.json', {});
  const raised = Object.entries(counts).filter(([file, count]) => count > (allowed[file] ?? 0));
  const tell = ([file, count]) => console.log(`RAW      ${file}: ${count} raw color literals, the ratchet allows ${allowed[file] ?? 0}`);
  if (write) {
    // The first write records today's counts; after that they only go down.
    if (raised.length && !allowRaise && existsSync(path('scripts/theme-ratchet.json'))) {
      raised.forEach(tell);
      console.log('not written: these counts would go up (--allow-raise to accept them)');
      return 1;
    }
    writeFileSync(path('scripts/theme-ratchet.json'), JSON.stringify(counts, null, 2) + '\n');
    console.log('written  scripts/theme-ratchet.json');
    return 0;
  }
  raised.forEach(tell);
  if (!raised.length) console.log('ok       theme ratchet');
  return raised.length ? 1 : 0;
}

function main([command, ...args]) {
  const map = readJson('scripts/theme-map.json', {});
  const inRepo = (file) => relative(root, resolve(file)).startsWith('..') || !existsSync(resolve(file))
    ? file : relative(root, resolve(file));
  if (command === 'scan' && args.length === 1) {
    const tokens = readJson('scripts/theme-tokens.json', {}).tokens;
    const file = inRepo(args[0]);
    for (const o of scan(readFileSync(path(file), 'utf8'), tokens, file))
      console.log(`${o.id} ${o.line} ${o.group} ${o.literal} ${o.snippet}`);
    return 0;
  }
  if (command === 'apply' && args.length) {
    const { tokens } = readJson('scripts/theme-tokens.json');
    // All files are rewritten in memory first: an error leaves every file as it was.
    const out = args.map(inRepo).map((file) => {
      if (!map[file]) throw new Error(`${file}: not in scripts/theme-map.json`);
      const text = readFileSync(path(file), 'utf8');
      try {
        const after = tokenize(text, fileMapFor(map, file), tokens, file);
        // Its own entries only: an inherited id is the business of the file that wrote it.
        return [file, text, after, staleIds(after, map[file], tokens, file)];
      }
      catch (error) { throw new Error(`${file}: ${error.message}`); }
    });
    let status = 0;
    for (const [file, before, after, stale] of out) {
      if (before === after) console.log(`ok       ${file}`);
      else {
        writeFileSync(path(file), after);
        console.log(`written  ${file}`);
      }
      for (const [kind, id] of stale) {
        status = 1;
        console.log(`STALE    ${file}: ${kind} ${id} matched nothing`);
      }
    }
    return status;
  }
  if (command === 'verify' && args[0] === '--base' && args[1]) return verify(args[1], args.slice(2).map(inRepo), map);
  if (command === 'ratchet') return ratchet(args.includes('--write'), args.includes('--allow-raise'), map);
  console.error('usage: theme-tokenize.mjs scan <file> | apply <file...> | verify --base <rev> [file...] | ratchet [--write [--allow-raise]]');
  return 2;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 2; }
}
