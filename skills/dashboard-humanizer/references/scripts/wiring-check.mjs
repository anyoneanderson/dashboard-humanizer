#!/usr/bin/env node
// wiring-check.mjs
// Verifies that navigation links (including nav arrays and template URLs),
// form actions and fetch('/api/...') submit endpoints, input/register field names,
// data-testid hooks, and section/table headings are preserved across
// in-place polish refactors or HTML-to-framework ports.
//
// Usage:
//   node wiring-check.mjs extract [--json] [--out <manifest.json>] <path1> [path2 ...]
//   node wiring-check.mjs compare --before <path1> [path2 ...] --after <path1> [path2 ...] [--compare-html <mock.html>] [--allow-drop <cat:item,...>] [--json]
// Exit codes: 0 = preserved, 1 = regression detected, 2 = usage or read error.
// Uses Node.js standard modules only.

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';

const USAGE = `Usage:
  node wiring-check.mjs extract [--json] [--out <file.json>] <path1> [path2 ...]
  node wiring-check.mjs compare --before <path1> [path2 ...] --after <path1> [path2 ...] [options]
  node wiring-check.mjs compare --compare-html <mock.html> --after <path1> [path2 ...] [options]

Options:
  --out <file.json>       Write extracted JSON manifest to a file (extract mode).
  --before <path...>      Source file(s), directory(ies), or extracted JSON manifest(s) before changes (repeatable).
  --after <path...>       Source file(s), directory(ies), or extracted JSON manifest(s) after changes (repeatable).
  --compare-html <html>   Approved single-file HTML mock to check headings/columns/fields against
                          (also verifies #demo-controls was stripped from --after).
  --allow-drop <items>    Comma-separated approved removals, e.g. links:/old,testIds:kpi-grid,headings:*
  --json                  Print result as JSON.
  -h, --help              Show this help.

Examples:
  node wiring-check.mjs extract components/shell app/admin/orders --out before.json
  node wiring-check.mjs compare --before before.json --after components/shell app/admin/orders`;

const SUPPORTED_EXTS = new Set(['.html', '.htm', '.tsx', '.jsx', '.astro', '.vue', '.ts', '.js', '.mjs']);
const SKIP_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', '_site', 'coverage']);

export function parseArgs(argv) {
  const cmd = argv[0];
  if (!cmd || cmd === '-h' || cmd === '--help') return { help: true };
  if (cmd !== 'extract' && cmd !== 'compare') throw new Error(`Unknown subcommand: ${cmd}`);
  const opts = {
    cmd,
    json: false,
    out: null,
    targets: [],
    before: [],
    after: [],
    compareHtml: null,
    allowDrop: [],
  };
  let activeList = null;

  const requireVal = (val, flag) => {
    if (!val || val.startsWith('-')) throw new Error(`${flag} requires a path value.`);
    return val;
  };

  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      opts.help = true;
      activeList = null;
    } else if (a === '--json') {
      opts.json = true;
      activeList = null;
    } else if (a === '--out' || a === '-o') {
      opts.out = requireVal(argv[++i], a);
      activeList = null;
    } else if (a.startsWith('--out=')) {
      opts.out = requireVal(a.slice('--out='.length), '--out');
      activeList = null;
    } else if (a === '--before') {
      opts.before.push(requireVal(argv[++i], '--before'));
      activeList = 'before';
    } else if (a.startsWith('--before=')) {
      opts.before.push(requireVal(a.slice('--before='.length), '--before'));
      activeList = 'before';
    } else if (a === '--after') {
      opts.after.push(requireVal(argv[++i], '--after'));
      activeList = 'after';
    } else if (a.startsWith('--after=')) {
      opts.after.push(requireVal(a.slice('--after='.length), '--after'));
      activeList = 'after';
    } else if (a === '--compare-html') {
      opts.compareHtml = requireVal(argv[++i], '--compare-html');
      activeList = null;
    } else if (a.startsWith('--compare-html=')) {
      opts.compareHtml = requireVal(a.slice('--compare-html='.length), '--compare-html');
      activeList = null;
    } else if (a === '--allow-drop') {
      opts.allowDrop.push(...splitList(argv[++i]));
      activeList = null;
    } else if (a.startsWith('--allow-drop=')) {
      opts.allowDrop.push(...splitList(a.slice('--allow-drop='.length)));
      activeList = null;
    } else if (a.startsWith('-')) {
      throw new Error(`Unknown option: ${a}`);
    } else if (cmd === 'extract') {
      opts.targets.push(a);
    } else if (cmd === 'compare' && activeList === 'after') {
      opts.after.push(a);
    } else if (cmd === 'compare' && activeList === 'before') {
      opts.before.push(a);
    } else {
      throw new Error(`Unexpected argument: ${a}`);
    }
  }
  return opts;
}

function splitList(val) {
  if (!val) throw new Error('--allow-drop requires a value.');
  return val.split(',').map((s) => s.trim()).filter(Boolean);
}

function collectFiles(entryPath) {
  const full = resolve(entryPath);
  if (!existsSync(full)) throw new Error(`Path does not exist: ${full}`);
  const st = statSync(full);
  if (st.isFile()) return [full];
  const out = [];
  const walkDir = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIRS.has(ent.name)) continue;
      const p = join(dir, ent.name);
      if (ent.isDirectory()) walkDir(p);
      else if (ent.isFile() && SUPPORTED_EXTS.has(extname(ent.name).toLowerCase())) out.push(p);
    }
  };
  walkDir(full);
  out.sort();
  return out;
}

// Strip #demo-controls regions and HTML/JS comments so demo-only buttons never count as product wiring.
function stripDemoAndComments(src, ext) {
  let text = src;
  // Strip BLOCK:B19 demo-controls markers or <details id="demo-controls">...</details>
  text = text.replace(/<!--\s*BLOCK:B19:[\s\S]*?BLOCK:B19:[^>]*END\s*-->/gi, '');
  text = text.replace(/<details\b[^>]*(?:id=["']demo-controls["']|data-demo-controls)[^>]*>[\s\S]*?<\/details>/gi, '');
  if (ext === '.html' || ext === '.htm') {
    text = text.replace(/<!--[\s\S]*?-->/g, '');
    text = text.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  } else {
    text = text.replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
    text = text.replace(/\/\*[\s\S]*?\*\//g, '');
    text = text.replace(/(?:^|[^:\\])\/\/.*$/gm, (m) => (m[0] === '/' ? '' : m[0]));
  }
  return text;
}

// Canonicalize ${expr} and URL-encoded $%7Bexpr%7D / %24%7Bexpr%7D template placeholders
// so <a href="/items/$%7Bid%7D">, <a href={`/items/${row.id}`}>, and <Link href={`/items/${id}`}>
// normalize to the exact same "/items/${id}" string.
function canonicalizeTemplateExpr(rawExpr) {
  let expr = rawExpr.trim();
  expr = expr.replace(/^(?:encodeURIComponent|String)\(\s*([\s\S]*?)\s*\)$/, '$1').trim();
  expr = expr.replace(/\?\./g, '.');
  if (/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+$/.test(expr)) {
    return expr.split('.').pop();
  }
  if (/^[A-Za-z_$][\w$]*$/.test(expr)) {
    return expr;
  }
  return 'param';
}

export function normalizeTemplateUrl(rawUrl) {
  if (!rawUrl) return '';
  let s = rawUrl.trim();
  // Decode percent-encoded template delimiters ($%7B...%7D or %24%7B...%7D) emitted by DOM/URL serializers.
  s = s.replace(/(?:\$|%24)%7B([^%/?#]+?)%7D/gi, (_, inner) => {
    try {
      return `\${${decodeURIComponent(inner)}}`;
    } catch {
      return `\${${inner}}`;
    }
  });
  // Normalize Next.js bracket route segments like /invoices/[id] -> /invoices/${id} when used in href={{ pathname }}.
  // Keep literal URLs untouched unless they look like dynamic route segments.
  s = s.replace(/\/\[([A-Za-z_$][\w$]*)\](?=\/|$|\?|#)/g, '/${$1}');
  // Canonicalize ${row.id} / ${encodeURIComponent(invoice.id)} -> ${id}.
  s = s.replace(/\$\{([^}]+)\}/g, (_, expr) => `\${${canonicalizeTemplateExpr(expr)}}`);
  return s;
}

// Strip balanced { ... } JSX expressions (including nested braces in {...map(...)} blocks) while respecting quotes.
function stripBalancedBraces(raw) {
  let out = '';
  let depth = 0;
  let quote = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (ch === quote && raw[i - 1] !== '\\') quote = null;
      if (depth === 0) out += ch;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      if (depth === 0) out += ch;
      continue;
    }
    if (ch === '{') {
      depth++;
      if (depth === 1) out += ' ';
      continue;
    }
    if (ch === '}') {
      if (depth > 0) depth--;
      continue;
    }
    if (depth === 0) out += ch;
  }
  return out;
}

function cleanHeadingText(raw) {
  // Remove sr-only/count badges, balanced JSX expressions (including {...map(...)}), and inner HTML/JSX tags.
  let s = raw
    .replace(/<sr-only\b[^>]*>[\s\S]*?<\/sr-only>/gi, '')
    .replace(/<[^>]+(?:class|className)=["'][^"']*\b(?:sr-only|count|block-id)\b[^"']*["'][^>]*>[\s\S]*?<\/[^>]+>/gi, '');
  s = stripBalancedBraces(s);
  s = s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Guard against malformed residual JSX expressions.
  if (!s || /(?:\.map\s*\(|=>|[{}])/.test(s)) return '';
  return s;
}

// Scan opening tags <Tag ...> accurately even when JSX attributes contain '=>' or comparison '>'.
function findTagOpenEnd(text, openAngleIdx) {
  let braceDepth = 0;
  let quote = null;
  for (let j = openAngleIdx + 1; j < text.length; j++) {
    const ch = text[j];
    if (quote) {
      if (ch === quote && text[j - 1] !== '\\') quote = null;
    } else if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    } else if (ch === '{') {
      braceDepth++;
    } else if (ch === '}') {
      if (braceDepth > 0) braceDepth--;
    } else if (braceDepth === 0 && ch === '>') {
      if (text[j - 1] === '=') continue;
      return j;
    }
  }
  return -1;
}

function* scanOpeningTags(text, tagNamesRe) {
  const re = new RegExp(`<(${tagNamesRe})\\b`, 'g');
  let m;
  while ((m = re.exec(text))) {
    const endIdx = findTagOpenEnd(text, m.index);
    if (endIdx === -1) continue;
    const tagName = m[1];
    const attrs = text.slice(m.index + m[0].length, endIdx);
    const selfClosing = /\/\s*$/.test(attrs);
    yield { tagName, attrs, openStart: m.index, openEnd: endIdx + 1, selfClosing };
  }
}

function extractElementBodies(text, tagNamesRe) {
  const out = [];
  for (const open of scanOpeningTags(text, tagNamesRe)) {
    if (open.selfClosing) continue;
    const closeRe = new RegExp(`</${open.tagName}\\s*>`, 'gi');
    closeRe.lastIndex = open.openEnd;
    const cm = closeRe.exec(text);
    if (!cm) continue;
    out.push(text.slice(open.openEnd, cm.index));
  }
  return out;
}

function isTrackableLink(href) {
  if (!href || href === '#' || href.startsWith('#') || /^javascript:/i.test(href)) return false;
  return true;
}

function extractAttrUrlValues(attrs, attrNamesRe) {
  const urls = [];
  const patterns = [
    new RegExp(`\\b(?:${attrNamesRe})\\s*=\\s*"([^"]+)"`, 'g'),
    new RegExp(`\\b(?:${attrNamesRe})\\s*=\\s*'([^']+)'`, 'g'),
    new RegExp(`\\b(?:${attrNamesRe})\\s*=\\s*\\{\\s*"([^"]+)"\\s*\\}`, 'g'),
    new RegExp(`\\b(?:${attrNamesRe})\\s*=\\s*\\{\\s*'([^']+)'\\s*\\}`, 'g'),
    new RegExp(`\\b(?:${attrNamesRe})\\s*=\\s*\\{\\s*\`([^\`]+)\`\\s*\\}`, 'g'),
    new RegExp(`\\b(?:${attrNamesRe})\\s*=\\s*\\{\\s*\\{[\\s\\S]*?\\bpathname\\s*:\\s*["'\`]([^"'\`]+)["'\`]`, 'g'),
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(attrs))) {
      if (m[1]) urls.push(m[1]);
    }
  }
  return urls;
}

function extractFromSource(src, ext) {
  const hasDemoControls = /\bid\s*=\s*["']demo-controls["']|\bdata-demo-controls\b/.test(src);
  const cleaned = stripDemoAndComments(src, ext);

  const links = new Set();
  const formActions = new Set();
  const fieldNames = new Set();
  const testIds = new Set();
  const headings = new Set();
  const tableHeaders = new Set();

  const addLink = (raw) => {
    const norm = normalizeTemplateUrl(raw);
    if (isTrackableLink(norm)) links.add(norm);
  };

  // 1a. JSX / HTML link tags: <a href=...>, <Link href=...>, <NavLink to=...>
  for (const tag of scanOpeningTags(cleaned, 'a|Link|NavLink')) {
    for (const u of extractAttrUrlValues(tag.attrs, 'href|to')) addLink(u);
  }

  // 1b. Imperative navigation: router.push('...'), router.replace(`...`), router.push({ pathname: '...' })
  const routerPushRe = /\brouter\.(?:push|replace)\(\s*(?:"([^"]+)"|'([^']+)'|`([^`]+)`|\{\s*pathname\s*:\s*["'`]([^"'`]+)["'`])/g;
  let m;
  while ((m = routerPushRe.exec(cleaned))) {
    const target = m[1] ?? m[2] ?? m[3] ?? m[4] ?? '';
    if (target) addLink(target);
  }

  // 1c. Navigation config arrays / item objects: { href: '/admin/...' } or { href: `/admin/${id}` }
  const objHrefRe = /\bhref\s*:\s*(?:"([^"]+)"|'([^']+)'|`([^`]+)`)/g;
  while ((m = objHrefRe.exec(cleaned))) {
    const val = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (/^(?:\/|\.\.?\/|https?:\/\/)/i.test(val)) addLink(val);
  }
  const objToRe = /\bto\s*:\s*(?:"(\/[^"]*)"|'(\/[^']*)'|`(\/[^`]*)`)/g;
  while ((m = objToRe.exec(cleaned))) {
    const val = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (val) addLink(val);
  }

  // 2a. Form actions: <form action="..."> or action={serverActionName}
  for (const tag of scanOpeningTags(cleaned, 'form|Form')) {
    for (const act of extractAttrUrlValues(tag.attrs, 'action')) {
      const norm = normalizeTemplateUrl(act);
      if (norm) formActions.add(norm);
    }
    const actSym = /\baction\s*=\s*\{\s*([A-Za-z_$][\w$.]*)\s*\}/.exec(tag.attrs);
    if (actSym) formActions.add(`fn:${actSym[1]}`);
  }

  // 2b. Client submit / API endpoints: fetch('/api/...') or fetch(`/api/invoices/${id}`, ...)
  const fetchApiRe = /\bfetch\(\s*(?:"(\/api(?:\/[^"]*)?)"|'(\/api(?:\/[^']*)?)'|`(\/api(?:\/[^`]*)?)`)/g;
  while ((m = fetchApiRe.exec(cleaned))) {
    const rawApi = m[1] ?? m[2] ?? m[3] ?? '';
    const norm = normalizeTemplateUrl(rawApi);
    if (norm) formActions.add(norm);
  }

  // 3. Field names: input/select/textarea name="...", register('...'), Controller name="...", formData.get('...')
  for (const tag of scanOpeningTags(cleaned, 'input|select|textarea|Input|Select|Textarea|Controller|FormField')) {
    for (const nm of extractAttrUrlValues(tag.attrs, 'name')) {
      if (nm.trim()) fieldNames.add(nm.trim());
    }
  }
  const registerRe = /\bregister\(\s*["'`]([^"'`$]+)["'`]/g;
  while ((m = registerRe.exec(cleaned))) {
    if (m[1].trim()) fieldNames.add(m[1].trim());
  }
  const formDataRe = /\bformData\.get(?:All)?\(\s*["'`]([^"'`$]+)["'`]\s*\)/g;
  while ((m = formDataRe.exec(cleaned))) {
    if (m[1].trim()) fieldNames.add(m[1].trim());
  }

  // 4. data-testid / data-test-id
  const testIdRe = /\bdata-test-?id\s*=\s*(?:\{\s*)?["'`]([^"'`{}]+)["'`]/g;
  while ((m = testIdRe.exec(cleaned))) {
    if (m[1].trim()) testIds.add(m[1].trim());
  }

  // 5. Section headings (h1-h3) and table headers (th), excluding raw JSX {...map(...)} blocks
  if (['.html', '.htm', '.tsx', '.jsx', '.astro', '.vue'].includes(ext)) {
    for (const body of extractElementBodies(cleaned, 'h[1-3]')) {
      const h = cleanHeadingText(body);
      if (h) headings.add(h);
    }
    for (const body of extractElementBodies(cleaned, 'th')) {
      const h = cleanHeadingText(body);
      if (h) tableHeaders.add(h);
    }
  }

  return {
    hasDemoControls,
    links: [...links].sort(),
    formActions: [...formActions].sort(),
    fieldNames: [...fieldNames].sort(),
    testIds: [...testIds].sort(),
    headings: [...headings].sort(),
    tableHeaders: [...tableHeaders].sort(),
  };
}

const CATEGORIES = ['links', 'formActions', 'fieldNames', 'testIds', 'headings', 'tableHeaders'];

export function extractWiring(targetPaths) {
  const inputs = Array.isArray(targetPaths) ? targetPaths : [targetPaths];
  if (inputs.length === 0) throw new Error('extractWiring requires at least one path.');

  const merged = {
    hasDemoControls: false,
    links: new Set(),
    formActions: new Set(),
    fieldNames: new Set(),
    testIds: new Set(),
    headings: new Set(),
    tableHeaders: new Set(),
  };
  const resolvedSources = [];
  const seenFiles = new Set();
  let totalFileCount = 0;

  for (const targetPath of inputs) {
    const full = resolve(targetPath);
    if (!existsSync(full)) throw new Error(`Path does not exist: ${full}`);
    resolvedSources.push(full);

    if (extname(full).toLowerCase() === '.json') {
      const parsed = JSON.parse(readFileSync(full, 'utf8'));
      const w = parsed.wiring ? parsed.wiring : parsed;
      if (w.hasDemoControls) merged.hasDemoControls = true;
      totalFileCount += w.fileCount ?? 1;
      for (const k of CATEGORIES) {
        for (const v of w[k] || []) {
          merged[k].add(k === 'links' || (k === 'formActions' && !String(v).startsWith('fn:')) ? normalizeTemplateUrl(String(v)) : v);
        }
      }
      continue;
    }

    const files = collectFiles(full);
    if (files.length === 0) throw new Error(`No supported UI files found in ${full}`);

    for (const file of files) {
      if (seenFiles.has(file)) continue;
      seenFiles.add(file);
      totalFileCount++;
      const ext = extname(file).toLowerCase();
      const src = readFileSync(file, 'utf8');
      const item = extractFromSource(src, ext);
      if (item.hasDemoControls) merged.hasDemoControls = true;
      for (const k of CATEGORIES) {
        for (const v of item[k]) merged[k].add(v);
      }
    }
  }

  return {
    source: resolvedSources.length === 1 ? resolvedSources[0] : resolvedSources.join(', '),
    sources: resolvedSources,
    fileCount: totalFileCount,
    hasDemoControls: merged.hasDemoControls,
    links: [...merged.links].sort(),
    formActions: [...merged.formActions].sort(),
    fieldNames: [...merged.fieldNames].sort(),
    testIds: [...merged.testIds].sort(),
    headings: [...merged.headings].sort(),
    tableHeaders: [...merged.tableHeaders].sort(),
  };
}

function isDropAllowed(category, value, allowList) {
  for (const rule of allowList) {
    if (rule === '*' || rule === `${category}:*`) return true;
    if (rule === `${category}:${value}` || rule === value) return true;
  }
  return false;
}

function urlPatternSignature(u) {
  return normalizeTemplateUrl(u)
    .replace(/^\/\$\{(?:locale|lang)\}(?=\/)/, '')
    .replace(/\$\{[^}]+\}/g, '${*}');
}

function matchesAfterItem(cat, item, afterSet, afterSignatures) {
  if (afterSet.has(item)) return true;
  if (cat === 'links' || (cat === 'formActions' && !item.startsWith('fn:'))) {
    const norm = normalizeTemplateUrl(item);
    if (afterSet.has(norm)) return true;
    // Allow next-intl Link migration (/${locale}/admin/... -> /admin/...) and renamed dynamic segment params.
    if (afterSignatures.has(urlPatternSignature(norm))) return true;
  }
  return false;
}

export function compareWiring({ before, after, htmlSpec, allowDrop = [] }) {
  const regressions = [];
  const waivedDrops = [];

  const checkAgainst = (baseline, sourceLabel, categories) => {
    for (const cat of categories) {
      const afterList = after[cat] || [];
      const afterSet = new Set(afterList);
      const afterSignatures = (cat === 'links' || cat === 'formActions')
        ? new Set(afterList.filter((x) => !String(x).startsWith('fn:')).map(urlPatternSignature))
        : new Set();
      for (const item of baseline[cat] || []) {
        if (matchesAfterItem(cat, item, afterSet, afterSignatures)) continue;
        if (isDropAllowed(cat, item, allowDrop)) {
          waivedDrops.push({ category: cat, item, baseline: sourceLabel });
        } else {
          regressions.push({
            category: cat,
            item,
            baseline: sourceLabel,
            message: `Missing ${cat} "${item}" (present in ${sourceLabel}).`,
          });
        }
      }
    }
  };

  if (before) checkAgainst(before, 'before', CATEGORIES);
  if (htmlSpec) {
    checkAgainst(htmlSpec, 'approved-html', ['links', 'formActions', 'fieldNames', 'headings', 'tableHeaders']);
    if (after.hasDemoControls) {
      regressions.push({
        category: 'demoControls',
        item: '#demo-controls',
        baseline: 'approved-html',
        message: '#demo-controls (B19) is still present in --after; strip mock-only controls when porting to production code.',
      });
    }
  }

  return { ok: regressions.length === 0, regressions, waivedDrops };
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`${err.message}\n${USAGE}`);
    process.exit(2);
  }
  if (opts.help) {
    console.log(USAGE);
    process.exit(0);
  }

  if (opts.cmd === 'extract') {
    if (opts.targets.length === 0) {
      console.error(USAGE);
      process.exit(2);
    }
    let wiring;
    try {
      wiring = extractWiring(opts.targets);
    } catch (err) {
      console.error(err.message);
      process.exit(2);
    }
    const jsonText = JSON.stringify(wiring, null, 2);
    if (opts.out) {
      const outPath = resolve(opts.out);
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, `${jsonText}\n`, 'utf8');
    }
    if (opts.json) {
      console.log(jsonText);
    } else if (opts.out) {
      console.log(`Wrote wiring manifest (${wiring.fileCount ?? 1} file(s)) to ${resolve(opts.out)}`);
    } else {
      console.log(`Source: ${wiring.source} (${wiring.fileCount ?? 1} file(s))`);
      for (const cat of CATEGORIES) {
        const items = wiring[cat];
        console.log(`  ${cat} (${items.length}): ${items.length ? items.join(', ') : '—'}`);
      }
    }
    process.exit(0);
  }

  if (opts.cmd === 'compare') {
    if (opts.after.length === 0 || (opts.before.length === 0 && !opts.compareHtml)) {
      console.error('compare requires --after and at least one of --before or --compare-html.\n' + USAGE);
      process.exit(2);
    }
    let before = null;
    let after = null;
    let htmlSpec = null;
    try {
      if (opts.before.length > 0) before = extractWiring(opts.before);
      after = extractWiring(opts.after);
      if (opts.compareHtml) htmlSpec = extractWiring(opts.compareHtml);
    } catch (err) {
      console.error(err.message);
      process.exit(2);
    }

    const result = compareWiring({ before, after, htmlSpec, allowDrop: opts.allowDrop });
    if (opts.json) {
      console.log(JSON.stringify({ ...result, before, after, htmlSpec }, null, 2));
    } else {
      for (const r of result.regressions) {
        console.log(`FAIL ${r.category}: ${r.message}`);
      }
      for (const w of result.waivedDrops) {
        console.log(`WAIV ${w.category}: "${w.item}" (${w.baseline})`);
      }
      console.log(`\nWIRING ${result.ok ? 'PASS' : 'FAIL'} (regressions=${result.regressions.length}, waived=${result.waivedDrops.length})`);
    }
    process.exit(result.ok ? 0 : 1);
  }
}

if (import.meta.url === `file://${resolve(process.argv[1] || '')}`) {
  main();
}
