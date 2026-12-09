#!/usr/bin/env node
/* Translations without touching JavaScript:  node tools/i18n.mjs  (npm run i18n)
   Every text in the app is written as T('English', 'Nederlands') (js/core/i18n.js). This tool reads every T() call in
   js/** and writes two generated files:
   - locales/en.json  the template: { "English text": "English text" }, one entry per translatable unit, in file order.
                      Weblate (and anyone translating by hand) uses it as the source of every other language.
   - locales/nl.json  the Dutch texts from the code, as context for translators. Dutch stays inline in the code; edit it
                      there, never in this file.
   Every other locales/<lang>.json is a translation, keyed by the exact English text (see docs/translating.md).

   Translatable units are the literal arguments of T(). An expression inside a text becomes a named placeholder:
   T(`${n} solved`) and T(n + ' solved') both give the key "{n} solved"; anything more complex than a name or a
   property path gets a number ({0}, {1}). A ternary between literals gives one key per branch, so
   T(n === 1 ? 'move' : 'moves') gives "move" and "moves". A T() argument that is not built from literals at all
   (a variable) cannot be translated and is reported as dynamic.

   It also builds what the app loads (never committed: tools/build.mjs writes them into dist/ and tools/serve.mjs
   serves them): locales/index.js (the languages with their name and coverage) and locales/<lang>.js (the catalog).

   Run: node tools/i18n.mjs            writes en.json and nl.json, prints coverage, obsolete keys and dynamic calls
        node tools/i18n.mjs --check    changes nothing; exit 1 when en.json or nl.json is out of date
        node tools/i18n.mjs --missing de   lists the English texts German still lacks
        node tools/i18n.mjs --ambiguous    lists English texts the code translates to Dutch in more than one way (one
                                           key can have only one translation per language: make the English clearer) */
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { root } from './version.mjs';

export const LOCALES_DIR = 'locales';
/** Languages written inline in the code; they never get a catalog of their own. */
export const BUILTIN = ['en', 'nl'];
/** A language code as file name: de, pt-BR, zh-Hant. */
export const CODE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
/** The files scanned: every script under js/ except the vendored libraries. */
export function sourceFiles() {
  return walk(join(root, 'js')).filter((f) => f.endsWith('.js') && !/[\\/]vendor[\\/]/.test(f) && !f.endsWith(join('games', 'meta.js'))).sort();
}

/* ---------- a small JavaScript tokenizer: enough to find T( calls and read their arguments ---------- */

const ID = /[A-Za-z0-9_$\u00c0-\uffff]/;
// after these a / starts a regular expression, not a division
const REGEX_AFTER = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^', 'return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', '=>', '&&', '||', '??']);

function unescapeJs(raw) {
  return raw.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|\r\n|[\s\S])/g, (_m, e) => {
    if (e[0] === 'u') return String.fromCodePoint(parseInt(e[1] === '{' ? e.slice(2, -1) : e.slice(1), 16));
    if (e[0] === 'x') return String.fromCharCode(parseInt(e.slice(1), 16));
    return { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0', '\n': '', '\r\n': '' }[e] ?? e;
  });
}

/** Tokens of src: { t: 'str', v } · { t: 'tpl', parts: [string], exprs: [{ src, toks }] } · { t: 'id', v } · { t: 'p', v } · { t: 'other' }. */
export function tokenize(src) {
  const out = [];
  let i = 0;
  const prevSig = () => { const p = out[out.length - 1]; return p ? (p.t === 'p' || p.t === 'id' ? p.v : p.t) : '('; };
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2); if (i < 0) break; i += 2; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      out.push({ t: 'str', v: unescapeJs(src.slice(i + 1, j)), at: i });
      i = j + 1; continue;
    }
    if (c === '`') {
      const parts = [], exprs = [];
      let j = i + 1, buf = '';
      while (j < src.length && src[j] !== '`') {
        if (src[j] === '\\') { buf += src.slice(j, j + 2); j += 2; continue; }
        if (src[j] === '$' && src[j + 1] === '{') {
          parts.push(unescapeJs(buf)); buf = '';
          const end = matchBrace(src, j + 1);
          const inner = src.slice(j + 2, end);
          exprs.push({ src: inner.trim(), toks: tokenize(inner) });
          j = end + 1; continue;
        }
        buf += src[j++];
      }
      parts.push(unescapeJs(buf));
      out.push({ t: 'tpl', parts, exprs, at: i });
      i = j + 1; continue;
    }
    if (c === '/' && REGEX_AFTER.has(prevSig())) {
      let j = i + 1, cls = false;
      while (j < src.length && (cls || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; else if (src[j] === '\n') break; j++; }
      j++;
      while (ID.test(src[j] || '')) j++;
      out.push({ t: 'other', at: i });
      i = j; continue;
    }
    if (ID.test(c)) {
      let j = i;
      while (j < src.length && ID.test(src[j])) j++;
      const v = src.slice(i, j);
      out.push(/^[0-9]/.test(v) ? { t: 'other', at: i } : { t: 'id', v, at: i });
      i = j; continue;
    }
    const three = src.slice(i, i + 3), two = src.slice(i, i + 2);
    const op = ['===', '!==', '...', '??='].includes(three) ? three : ['=>', '&&', '||', '??', '==', '!=', '<=', '>=', '?.', '++', '--', '+=', '-='].includes(two) ? two : c;
    out.push({ t: 'p', v: op, at: i });
    i += op.length;
  }
  return out;
}

/** Index of the } that closes the { at src[open], skipping strings, templates and comments. */
function matchBrace(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "'" || c === '"') { i++; while (i < src.length && src[i] !== c) i += src[i] === '\\' ? 2 : 1; continue; }
    if (c === '`') {
      i++;
      while (i < src.length && src[i] !== '`') { if (src[i] === '\\') i += 2; else if (src[i] === '$' && src[i + 1] === '{') i = matchBrace(src, i + 1) + 1; else i++; }
      continue;
    }
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) return src.length; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 1; continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return src.length;
}

const OPEN = { '(': ')', '[': ']', '{': '}' };
/** Splits tokens at top-level occurrences of sep. */
function splitTop(toks, sep) {
  const out = [[]];
  let depth = 0;
  for (const k of toks) {
    if (k.t === 'p' && OPEN[k.v]) depth++;
    else if (k.t === 'p' && (k.v === ')' || k.v === ']' || k.v === '}')) depth--;
    if (depth === 0 && k.t === 'p' && k.v === sep) out.push([]);
    else out[out.length - 1].push(k);
  }
  return out;
}

/** Index of the token that closes the bracket at toks[i]. */
function closing(toks, i) {
  let depth = 0;
  for (let j = i; j < toks.length; j++) {
    const k = toks[j];
    if (k.t === 'p' && OPEN[k.v]) depth++;
    else if (k.t === 'p' && (k.v === ')' || k.v === ']' || k.v === '}') && --depth === 0) return j;
  }
  return toks.length;
}

/* ---------- from a T() argument to its keys ---------- */

const MAX_VARIANTS = 8;
const SIMPLE = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/;
/** A piece of a key: literal text or a placeholder. */
const lit = (s) => ({ lit: s });
const ph = (src) => ({ ph: src });

function stripParens(toks) {
  while (toks.length > 1 && toks[0].t === 'p' && toks[0].v === '(' && closing(toks, 0) === toks.length - 1) toks = toks.slice(1, -1);
  return toks;
}

/** Top-level ternary: [then, else] token lists, or null. */
function ternary(toks) {
  let depth = 0, q = -1, nested = 0;
  for (let i = 0; i < toks.length; i++) {
    const k = toks[i];
    if (k.t !== 'p') continue;
    if (OPEN[k.v]) depth++;
    else if (k.v === ')' || k.v === ']' || k.v === '}') depth--;
    else if (depth === 0 && k.v === '?') { if (q < 0) q = i; else nested++; }
    else if (depth === 0 && k.v === ':' && q >= 0) { if (nested) nested--; else return [toks.slice(q + 1, i), toks.slice(i + 1)]; }
  }
  return null;
}

const srcOf = (file, toks) => (toks.length ? file.slice(toks[0].at, endOf(file, toks[toks.length - 1])).trim() : '');
function endOf(file, k) {
  // the end of a token: good enough for the source of a placeholder (the tokens don't keep their length)
  const rest = file.slice(k.at);
  const m = k.t === 'id' ? /^[\w$\u00c0-\uffff]+/.exec(rest) : k.t === 'p' ? { 0: k.v } : k.t === 'str' ? /^(['"])(?:\\[\s\S]|(?!\1)[^\\])*\1/.exec(rest) : k.t === 'tpl' ? { 0: file.slice(k.at, matchTpl(file, k.at) + 1) } : /^[\w.$]+|^\S/.exec(rest);
  return k.at + (m ? m[0].length : 1);
}
function matchTpl(src, i) {
  for (i++; i < src.length && src[i] !== '`'; i++) { if (src[i] === '\\') i++; else if (src[i] === '$' && src[i + 1] === '{') i = matchBrace(src, i + 1); }
  return i;
}

/** Variants (lists of pieces) of an expression, or null when it is not built from literals. */
function variants(toks, file) {
  toks = stripParens(toks);
  if (!toks.length) return null;
  const tern = ternary(toks);
  if (tern) {
    const a = variants(tern[0], file), b = variants(tern[1], file);
    return a || b ? (a || []).concat(b || []) : null;
  }
  const parts = splitTop(toks, '+');
  if (parts.some((p) => !p.length)) return null; // unary + or ++
  let out = [[]];
  let sawText = false;
  for (const p0 of parts) {
    const p = stripParens(p0);
    let vs;
    if (p.length === 1 && p[0].t === 'str') vs = [[lit(p[0].v)]];
    else if (p.length === 1 && p[0].t === 'tpl') vs = template(p[0], file);
    else if (ternary(p) && (vs = variants(p, file)) && vs.every((v) => v.some((x) => x.lit != null))) { /* a choice between texts */ }
    else vs = [[ph(srcOf(file, p0))]];
    if (vs.some((v) => v.some((x) => x.lit != null))) sawText = true;
    out = out.flatMap((a) => vs.map((b) => a.concat(b)));
    if (out.length > MAX_VARIANTS) return null;
  }
  return sawText ? out : null;
}

function template(tok, file) {
  let out = [[lit(tok.parts[0])]];
  tok.exprs.forEach((e, i) => {
    const tern = ternary(stripParens(e.toks));
    let vs = tern ? variants(e.toks, file) : null;
    if (!vs || !vs.every((v) => v.some((x) => x.lit != null))) vs = [[ph(e.src)]];
    out = out.flatMap((a) => vs.map((b) => a.concat(b, [lit(tok.parts[i + 1])])));
  });
  return out.length > MAX_VARIANTS ? null : out;
}

/** Pieces → a key: literals joined, adjacent placeholders merged, named after a simple expression or numbered. */
function keyOf(pieces) {
  const merged = [];
  for (const x of pieces) {
    if (x.lit === '') continue;
    const last = merged[merged.length - 1];
    if (x.lit != null && last && last.lit != null) last.lit += x.lit;
    else if (x.ph != null && last && last.ph != null) { last.ph = null; last.multi = true; }
    else merged.push(Object.assign({}, x));
  }
  if (!merged.some((x) => x.lit != null && x.lit.trim())) return null; // nothing to translate
  const hasPh = merged.some((x) => x.lit == null);
  if (hasPh && merged.some((x) => x.lit != null && /[{}]/.test(x.lit))) return null; // a literal brace would read as a placeholder
  let n = 0;
  return merged.map((x) => (x.lit != null ? x.lit : `{${x.ph && SIMPLE.test(x.ph) && x.ph.length <= 24 ? x.ph : n++}}`)).join('');
}

/** The items of an array literal, or null. */
function items(toks) {
  toks = stripParens(toks);
  if (!(toks.length > 1 && toks[0].t === 'p' && toks[0].v === '[' && closing(toks, 0) === toks.length - 1)) return null;
  return splitTop(toks.slice(1, -1), ',').filter((x) => x.length);
}

/** Every T() call of one file: [{ en: [key], nl: [key], line, dynamic }]. */
export function callsIn(file) {
  const out = [];
  const scan = (toks) => {
    for (let i = 0; i < toks.length; i++) {
      const k = toks[i];
      if (k.t === 'tpl') { k.exprs.forEach((e) => scan(e.toks)); continue; }
      if (!(k.t === 'id' && k.v === 'T' && toks[i + 1] && toks[i + 1].t === 'p' && toks[i + 1].v === '(')) continue;
      const prev = toks[i - 1];
      if (prev && ((prev.t === 'p' && prev.v === '.' && !(toks[i - 2] && toks[i - 2].t === 'id' && toks[i - 2].v === 'App')) || (prev.t === 'id' && prev.v === 'function'))) continue;
      const end = closing(toks, i + 1);
      const args = splitTop(toks.slice(i + 2, end), ',');
      const line = file.slice(0, k.at).split('\n').length;
      const aEn = items(args[0] || []), aNl = items(args[1] || []);
      // T(['One', 'Two'], ['Een', 'Twee']): every item is a unit of its own
      const pairs = aEn ? aEn.map((x, j) => [x, aNl && aNl.length === aEn.length ? aNl[j] : null]) : [[args[0] || [], args[1] || null]];
      for (const [e, n] of pairs) {
        const vEn = variants(e, file), vNl = n ? variants(n, file) : null;
        out.push({ en: vEn ? vEn.map(keyOf) : [], nl: vNl ? vNl.map(keyOf) : [], line, dynamic: !vEn });
      }
    }
  };
  scan(tokenize(file));
  return out;
}

/* ---------- the template, Dutch context and the catalogs ---------- */

/** { keys: Map(en → { nl, where: [file:line] }), dynamic: [file:line] } over all of js/**. */
export function extract() {
  const keys = new Map(), dynamic = [];
  for (const f of sourceFiles()) {
    const rel = relative(root, f).split('\\').join('/');
    for (const c of callsIn(readFileSync(f, 'utf8'))) {
      if (c.dynamic) { dynamic.push(`${rel}:${c.line}`); continue; }
      c.en.forEach((en, i) => {
        if (en == null) return;
        const nl = c.nl.length === c.en.length ? c.nl[i] : null;
        if (!keys.has(en)) keys.set(en, { nl: {}, where: [] });
        const e = keys.get(en);
        e.where.push(`${rel}:${c.line}`);
        if (nl) e.nl[nl] = (e.nl[nl] || 0) + 1;
      });
    }
  }
  return { keys, dynamic };
}

const json = (obj) => JSON.stringify(obj, null, 2) + '\n';
/** The generated files: { 'locales/en.json': text, 'locales/nl.json': text }. */
export function generated(ex = extract()) {
  const en = {}, nl = {};
  for (const [k, e] of ex.keys) {
    en[k] = k;
    // the same English text with different Dutch texts: the most used one (or the first) as context
    const best = Object.entries(e.nl).sort((a, b) => b[1] - a[1])[0];
    if (best) nl[k] = best[0];
  }
  return { [`${LOCALES_DIR}/en.json`]: json(en), [`${LOCALES_DIR}/nl.json`]: json(nl) };
}

/** Writes locales/en.json and locales/nl.json (tools/new-game.mjs, and npm run i18n). */
export function writeTemplate(ex = extract()) {
  for (const [f, body] of Object.entries(generated(ex))) writeFileSync(join(root, f), body);
}

/** true when locales/en.json and locales/nl.json match the code (tools/check.mjs). */
export function templateIsCurrent() {
  return Object.entries(generated()).every(([f, body]) => existsSync(join(root, f)) && readFileSync(join(root, f), 'utf8') === body);
}

const readJson = (f) => JSON.parse(readFileSync(join(root, f), 'utf8'));
/** The translated languages: every locales/<lang>.json except the generated en.json and nl.json. */
export function languages() {
  const dir = join(root, LOCALES_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((l) => CODE.test(l) && !BUILTIN.includes(l)).sort();
}

const cap = (s) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s);
/** The name of a language in that language (Deutsch, Français), from the ICU data built into Node. */
export function nativeName(code) {
  try { return cap(new Intl.DisplayNames([code], { type: 'language' }).of(code)) || code; } catch { return code; }
}

/** { lang: { name, coverage, strings, obsolete: [keys], translated } } for every translated language. */
export function catalogs() {
  const template = readJson(`${LOCALES_DIR}/en.json`);
  const total = Object.keys(template).length;
  const out = {};
  for (const lang of languages()) {
    const raw = readJson(`${LOCALES_DIR}/${lang}.json`);
    const strings = {}, obsolete = [];
    for (const [k, v] of Object.entries(raw)) {
      if (!Object.hasOwn(template, k)) { obsolete.push(k); continue; }
      if (typeof v === 'string' && v.trim()) strings[k] = v;
    }
    const translated = Object.keys(strings).length;
    out[lang] = { name: nativeName(lang), coverage: total ? Math.floor((100 * translated) / total) : 0, translated, total, strings, obsolete };
  }
  return out;
}

const js = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
/** locales/index.js: the languages there are, for js/boot.js, js/core/i18n.js, Settings and the service worker. */
export function indexSource(c = catalogs()) {
  const list = Object.fromEntries(Object.entries(c).map(([l, x]) => [l, { name: x.name, coverage: x.coverage }]));
  return '/* Generated by tools/i18n.mjs; not in the repository. See docs/translating.md. */\nself.PLAYDECK_LOCALES = ' + js(list) + ';\n';
}
/** locales/<lang>.js: the translations of one language, loaded by js/boot.js before any T() runs. */
export function localeSource(lang, c = catalogs()) {
  if (!c[lang]) return null;
  return '/* Generated by tools/i18n.mjs from locales/' + lang + '.json; not in the repository. */\nself.PLAYDECK_LOCALE = ' + js({ lang, strings: c[lang].strings }) + ';\n';
}
/** Every generated file the app loads: { 'locales/index.js': text, 'locales/de.js': text, ... }. */
export function localeFiles() {
  const c = catalogs();
  const out = { [`${LOCALES_DIR}/index.js`]: indexSource(c) };
  for (const l of Object.keys(c)) out[`${LOCALES_DIR}/${l}.js`] = localeSource(l, c);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const ex = extract();
  const files = generated(ex);
  if (args.includes('--check')) {
    const stale = Object.entries(files).filter(([f, body]) => !existsSync(join(root, f)) || readFileSync(join(root, f), 'utf8') !== body).map(([f]) => f);
    if (stale.length) { console.error(`${stale.join(' and ')} out of date. Run: npm run i18n`); process.exit(1); }
    console.log('locales: template up to date');
    process.exit(0);
  }
  const ambiguous = [...ex.keys].filter(([, e]) => Object.keys(e.nl).length > 1);
  if (args.includes('--ambiguous')) {
    for (const [k, e] of ambiguous) console.log(`${JSON.stringify(k)} → ${Object.keys(e.nl).map((n) => JSON.stringify(n)).join(' / ')}  (${e.where.slice(0, 4).join(', ')})`);
    process.exit(0);
  }
  const mi = args.indexOf('--missing');
  if (mi >= 0) {
    const lang = args[mi + 1];
    const c = catalogs()[lang];
    if (!c) { console.error(`no locales/${lang}.json`); process.exit(1); }
    for (const [k, e] of ex.keys) if (!c.strings[k]) console.log(`${e.where[0]}\t${JSON.stringify(k)}`);
    process.exit(0);
  }
  writeTemplate(ex);
  console.log(`${LOCALES_DIR}/en.json: ${ex.keys.size} texts · ${LOCALES_DIR}/nl.json: Dutch context`);
  for (const [l, c] of Object.entries(catalogs())) {
    console.log(`${l} (${c.name}): ${c.translated}/${c.total} translated, ${c.coverage}%` + (c.obsolete.length ? ` · ${c.obsolete.length} obsolete keys (no longer in the code):` : ''));
    c.obsolete.slice(0, 20).forEach((k) => console.log('  - ' + JSON.stringify(k).slice(0, 100)));
    if (c.obsolete.length > 20) console.log(`  … and ${c.obsolete.length - 20} more`);
  }
  if (ambiguous.length) console.log(`${ambiguous.length} English texts have more than one Dutch translation in the code (npm run i18n -- --ambiguous)`);
  if (ex.dynamic.length) console.log(`${ex.dynamic.length} T() calls without a literal English text (not translatable), e.g. ${ex.dynamic.slice(0, 5).join(', ')}`);
}
