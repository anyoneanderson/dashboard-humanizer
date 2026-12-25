#!/usr/bin/env node
// dashboard-humanizer-check.mjs
// Static & optional browser render checker for HTML dashboard mocks and
// React / Next.js / Astro / Vue / Tailwind admin screens.
// Usage: node dashboard-humanizer-check.mjs [options] <file-or-dir-or-url>
// Exit codes: 0 = no FAIL, 1 = at least one FAIL, 2 = usage or read error,
//             3 = Playwright unavailable (with --render), 4 = page load error (with --render).
// Uses Node.js standard modules only (Playwright loaded dynamically only when --render is used).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const USAGE = `Usage: node dashboard-humanizer-check.mjs [options] <html-or-component-or-dir>

Options:
  --json                    Print findings as JSON.
  --follow-imports          Follow local relative (./, ../) and repo-root (@/, ~/)
                            component and stylesheet (.css, .module.css) imports from
                            scanned .tsx/.jsx/.astro/.vue/.css files (skipping
                            node_modules and .next).
  --allow <rule-ids>        Waive the listed rule IDs (comma-separated, repeatable).
                            Waived findings print as WAIV and do not count toward FAIL,
                            so the exit code is 0 when no other FAIL remains. Use only
                            when the user explicitly asked for the flagged pattern
                            (for example --allow kpi-card-grid,cream-background).
  --render                  Also run headless browser checks (render-check.mjs) at
                            1440x900 and 1024x768 (overflow, clipped controls, contrast,
                            12-Tab :focus-visible rings, and runtime/HTTP >= 400 errors).
  --states <list>           Comma-separated ?state=<name> list for --render
                            (e.g. default,empty,filtered,loading,error,dialog).
  --settle-ms <ms>          Extra settle delay in ms forwarded to --render (default: 180).
  --contact-sheet <out.png> Composite all rendered states into one labelled PNG sheet.
  --slices-dir <dir>        Write native 1:1 1440x900 & 1024x768 PNG slices for visual critique.
  -h, --help                Show this help.`;

function parseArgs(argv) {
  const opts = {
    json: false,
    file: null,
    allow: new Set(),
    followImports: false,
    render: false,
    states: null,
    settleMs: 180,
    contactSheet: null,
    slicesDir: null,
  };
  const addAllow = (value) => {
    if (!value || value.startsWith('-')) throw new Error('--allow needs a rule ID list.');
    for (const id of value.split(',')) if (id.trim()) opts.allow.add(id.trim());
  };
  const parseStates = (value) => {
    if (!value || value.startsWith('-')) throw new Error('--states needs a comma-separated state list.');
    opts.states = value.split(',').map((s) => s.trim()).filter(Boolean);
    opts.render = true;
  };
  const parseSettle = (value) => {
    const n = Number(value);
    if (value === undefined || value === '' || !Number.isFinite(n) || n < 0) {
      throw new Error('--settle-ms needs a non-negative number.');
    }
    opts.settleMs = n;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--follow-imports') opts.followImports = true;
    else if (arg === '--render') opts.render = true;
    else if (arg === '--states') parseStates(argv[++i]);
    else if (arg.startsWith('--states=')) parseStates(arg.slice('--states='.length));
    else if (arg === '--settle-ms') parseSettle(argv[++i]);
    else if (arg.startsWith('--settle-ms=')) parseSettle(arg.slice('--settle-ms='.length));
    else if (arg === '--contact-sheet') {
      const v = argv[++i];
      if (!v || v.startsWith('-')) throw new Error('--contact-sheet needs an output PNG path.');
      opts.contactSheet = v;
      opts.render = true;
    } else if (arg.startsWith('--contact-sheet=')) {
      opts.contactSheet = arg.slice('--contact-sheet='.length);
      opts.render = true;
    } else if (arg === '--slices-dir') {
      const v = argv[++i];
      if (!v || v.startsWith('-')) throw new Error('--slices-dir needs an output directory path.');
      opts.slicesDir = v;
      opts.render = true;
    } else if (arg.startsWith('--slices-dir=')) {
      opts.slicesDir = arg.slice('--slices-dir='.length);
      opts.render = true;
    } else if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '--allow') addAllow(argv[++i]);
    else if (arg.startsWith('--allow=')) addAllow(arg.slice('--allow='.length));
    else if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
    else if (opts.file) throw new Error('Only one target path or URL can be checked at a time.');
    else opts.file = arg;
  }
  return opts;
}

// ---------------------------------------------------------------------------
// Line lookup
// ---------------------------------------------------------------------------

function makeLineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return (offset) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
}

// ---------------------------------------------------------------------------
// Minimal HTML tree builder (enough for static mocks)
// ---------------------------------------------------------------------------

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr',
]);
const RAW_TEXT_TAGS = new Set(['script', 'style', 'textarea', 'title']);
// Tags whose open element is implicitly closed by a following sibling of these tags.
const IMPLIED_END = {
  li: new Set(['li']),
  dt: new Set(['dt', 'dd']),
  dd: new Set(['dt', 'dd']),
  p: new Set(['p', 'div', 'section', 'ul', 'ol', 'table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'form', 'header', 'footer', 'aside', 'nav']),
  tr: new Set(['tr']),
  td: new Set(['td', 'th', 'tr']),
  th: new Set(['td', 'th', 'tr']),
  option: new Set(['option']),
};

function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&rarr;/gi, '→')
    .replace(/&nearr;/gi, '↗')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&');
}

function parseAttributes(src) {
  const attrs = {};
  const re = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(src))) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? '';
    if (!(name in attrs)) attrs[name] = decodeEntities(value);
  }
  return attrs;
}

function parseHtml(html, lineOf) {
  const root = { type: 'element', tag: '#root', attrs: {}, children: [], parent: null, line: 1 };
  const stack = [root];
  const styles = []; // { text, offset, inDemo }
  const top = () => stack[stack.length - 1];
  let i = 0;

  const pushText = (text, offset) => {
    if (!text) return;
    top().children.push({ type: 'text', text: decodeEntities(text), parent: top(), line: lineOf(offset) });
  };

  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      pushText(html.slice(i), i);
      break;
    }
    if (lt > i) pushText(html.slice(i, lt), i);

    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end === -1 ? html.length : end + 3;
      continue;
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      const end = html.indexOf('>', lt);
      i = end === -1 ? html.length : end + 1;
      continue;
    }
    if (html[lt + 1] === '/') {
      const end = html.indexOf('>', lt);
      const name = html.slice(lt + 2, end === -1 ? html.length : end).trim().toLowerCase();
      i = end === -1 ? html.length : end + 1;
      for (let s = stack.length - 1; s > 0; s--) {
        if (stack[s].tag === name) {
          stack.length = s;
          break;
        }
      }
      continue;
    }

    const tagMatch = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(lt, lt + 64));
    if (!tagMatch) {
      pushText('<', lt);
      i = lt + 1;
      continue;
    }
    // Find the end of the start tag while respecting quoted attribute values.
    let j = lt + tagMatch[0].length;
    let quote = null;
    for (; j < html.length; j++) {
      const ch = html[j];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '>') break;
    }
    const tag = tagMatch[1].toLowerCase();
    const rawAttrs = html.slice(lt + tagMatch[0].length, j);
    const selfClosing = /\/\s*$/.test(rawAttrs);
    const el = {
      type: 'element',
      tag,
      attrs: parseAttributes(rawAttrs.replace(/\/\s*$/, '')),
      children: [],
      parent: null,
      line: lineOf(lt),
    };
    i = j + 1;

    const implied = IMPLIED_END[top().tag];
    if (implied && implied.has(tag)) stack.pop();
    el.parent = top();
    top().children.push(el);

    if (RAW_TEXT_TAGS.has(tag)) {
      const closeRe = new RegExp(`</${tag}\\s*>`, 'ig');
      closeRe.lastIndex = i;
      const cm = closeRe.exec(html);
      const end = cm ? cm.index : html.length;
      const content = html.slice(i, end);
      if (tag === 'style') styles.push({ text: content, offset: i, el });
      else if (tag === 'textarea' || tag === 'title') pushRawText(el, content, i);
      el.rawText = content;
      i = cm ? cm.index + cm[0].length : html.length;
      continue;
    }
    if (!VOID_TAGS.has(tag) && !selfClosing) stack.push(el);
  }

  function pushRawText(el, content, offset) {
    el.children.push({ type: 'text', text: decodeEntities(content), parent: el, line: lineOf(offset) });
  }

  return { root, styles };
}

function* walk(node) {
  yield node;
  if (node.children) for (const child of node.children) yield* walk(child);
}

const elementChildren = (el) => el.children.filter((c) => c.type === 'element');
function flatElementChildren(el) {
  const out = [];
  for (const c of el.children) {
    if (c.type !== 'element') continue;
    if (c.tag === 'fragment') out.push(...flatElementChildren(c));
    else out.push(c);
  }
  return out;
}
const classList = (el) => (el.attrs.class || '').split(/\s+/).filter(Boolean);

function textOf(node) {
  if (node.type === 'text') return node.text;
  if (node.tag === 'script' || node.tag === 'style') return '';
  return node.children.map(textOf).join('');
}
const squash = (s) => s.replace(/\s+/g, ' ').trim();

function isDemoControls(el) {
  return el.attrs.id === 'demo-controls' || 'data-demo-controls' in el.attrs;
}
function insideDemo(node) {
  for (let n = node.type === 'text' ? node.parent : node; n; n = n.parent) {
    if (n.type === 'element' && isDemoControls(n)) return true;
  }
  return false;
}
function closest(node, pred) {
  for (let n = node.type === 'text' ? node.parent : node; n; n = n.parent) {
    if (n.type === 'element' && pred(n)) return n;
  }
  return null;
}

// Inline <svg> that is allowed in the product UI: official brand logos (SSO buttons)
// and data charts. Every other inline <svg> is treated as a hand-drawn icon.
function isAllowedSvg(el) {
  return el.tag === 'svg' && ('data-brand-logo' in el.attrs || 'data-chart' in el.attrs);
}
// Text nodes under any <svg> (chart axis labels, logo titles) are not UI copy.
const insideSvg = (node) => closest(node, (n) => n.tag === 'svg') !== null;
// Containers whose text is code, logs, or markup rather than UI copy.
const CODE_TAGS = new Set(['pre', 'code', 'script', 'style', 'template', 'title', 'head', 'textarea']);
const insideCode = (node) => closest(node, (n) => CODE_TAGS.has(n.tag) || n.attrs.role === 'log') !== null;
// Visible text of an element, ignoring <svg> subtrees.
function uiTextOf(node) {
  if (node.type === 'text') return node.text;
  if (node.tag === 'script' || node.tag === 'style' || node.tag === 'svg') return '';
  return node.children.map(uiTextOf).join('');
}

// Candidate rendered visible strings of an element, splitting JSX conditional
// branches (? : / || / ??) instead of concatenating mutually exclusive labels.
function uiTextVariantsOf(node, maxVariants = 8) {
  if (node.type === 'text') return [node.text];
  if (node.tag === 'script' || node.tag === 'style' || node.tag === 'svg') return [''];
  const segments = [];
  for (const child of node.children) {
    if (child.type === 'text') {
      if (child.exprId !== undefined) {
        const prev = segments[segments.length - 1];
        if (prev && prev.kind === 'expr' && prev.exprId === child.exprId) {
          if (child.isAltBranch) {
            if (prev.variants.length < maxVariants) prev.variants.push(child.text);
          } else {
            prev.variants[prev.variants.length - 1] += child.text;
          }
        } else {
          segments.push({ kind: 'expr', exprId: child.exprId, variants: [child.text] });
        }
      } else {
        segments.push({ kind: 'plain', variants: [child.text] });
      }
    } else if (child.type === 'element') {
      const childVars = uiTextVariantsOf(child, maxVariants);
      if (child.exprId !== undefined) {
        const prev = segments[segments.length - 1];
        if (prev && prev.kind === 'expr' && prev.exprId === child.exprId) {
          if (child.isAltBranch) {
            for (const v of childVars) {
              if (prev.variants.length < maxVariants) prev.variants.push(v);
            }
          } else {
            const merged = [];
            for (const a of prev.variants) {
              for (const b of childVars) {
                merged.push(a + b);
                if (merged.length >= maxVariants) break;
              }
              if (merged.length >= maxVariants) break;
            }
            if (merged.length > 0) prev.variants = merged;
          }
        } else {
          segments.push({ kind: 'expr', exprId: child.exprId, variants: [...childVars] });
        }
      } else {
        segments.push({ kind: 'el', variants: childVars });
      }
    }
  }
  let acc = [''];
  for (const seg of segments) {
    const next = [];
    for (const prefix of acc) {
      for (const v of seg.variants) {
        next.push(prefix + v);
        if (next.length >= maxVariants) break;
      }
      if (next.length >= maxVariants) break;
    }
    if (next.length > 0) acc = next;
  }
  return acc;
}

// ---------------------------------------------------------------------------
// Minimal CSS parser
// ---------------------------------------------------------------------------

// Returns [{ selector, decls: [{ prop, value, important, offset }], offset, atRule }]
function parseCss(css, baseOffset) {
  // Blank out comments while keeping offsets stable.
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const rules = [];

  function parseBlock(start, end, atRule) {
    let i = start;
    while (i < end) {
      while (i < end && /\s/.test(text[i])) i++;
      if (i >= end) break;
      const brace = text.indexOf('{', i);
      const semi = text.indexOf(';', i);
      if (brace === -1 || brace >= end) break;
      if (text[i] === '@' && semi !== -1 && semi < brace) {
        i = semi + 1; // @import / @charset
        continue;
      }
      const prelude = text.slice(i, brace).trim();
      const close = matchBrace(brace, end);
      if (prelude.startsWith('@')) {
        const name = prelude.slice(1).split(/[\s(]/)[0].toLowerCase();
        if (['media', 'supports', 'layer', 'container', 'scope', 'document'].includes(name)) {
          parseBlock(brace + 1, close, prelude);
        }
        // @keyframes, @font-face, @page and others are ignored.
      } else {
        rules.push({
          selector: prelude.replace(/\s+/g, ' '),
          decls: parseDecls(text.slice(brace + 1, close), baseOffset + brace + 1),
          offset: baseOffset + i,
          atRule,
        });
      }
      i = close + 1;
    }
  }

  function matchBrace(open, end) {
    let depth = 0;
    let quote = null;
    for (let k = open; k < end; k++) {
      const ch = text[k];
      if (quote) {
        if (ch === quote && text[k - 1] !== '\\') quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) return k;
      }
    }
    return end;
  }

  parseBlock(0, text.length, null);
  return rules;
}

function parseDecls(body, baseOffset) {
  const decls = [];
  let start = 0;
  let depth = 0;
  let quote = null;
  const flush = (end) => {
    const chunk = body.slice(start, end);
    const colon = chunk.indexOf(':');
    if (colon > 0) {
      const prop = chunk.slice(0, colon).trim().toLowerCase();
      let value = chunk.slice(colon + 1).trim();
      const important = /!\s*important\s*$/i.test(value);
      value = value.replace(/!\s*important\s*$/i, '').trim();
      const lead = chunk.length - chunk.trimStart().length;
      if (prop && /^[-a-z]+$/.test(prop)) decls.push({ prop, value, important, offset: baseOffset + start + lead });
    }
    start = end + 1;
  };
  for (let k = 0; k < body.length; k++) {
    const ch = body[k];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ';' && depth === 0) flush(k);
  }
  flush(body.length);
  return decls;
}

const DEMO_SELECTOR_RE = /#demo-controls\b|\[data-demo-controls\]|\.demo-controls\b|\.demo-[\w-]+/;
function selectorIsDemoOnly(selector) {
  return selector.split(',').every((s) => DEMO_SELECTOR_RE.test(s));
}

// ---------------------------------------------------------------------------
// Colors and lengths
// ---------------------------------------------------------------------------

const NAMED_COLORS = {
  transparent: [0, 0, 0, 0],
  white: [255, 255, 255], black: [0, 0, 0], beige: [245, 245, 220], ivory: [255, 255, 240],
  linen: [250, 240, 230], oldlace: [253, 245, 230], floralwhite: [255, 250, 240],
  cornsilk: [255, 248, 220], seashell: [255, 245, 238], antiquewhite: [250, 235, 215],
  wheat: [245, 222, 179], papayawhip: [255, 239, 213], blanchedalmond: [255, 235, 205],
  bisque: [255, 228, 196], lemonchiffon: [255, 250, 205], snow: [255, 250, 250],
  whitesmoke: [245, 245, 245], gray: [128, 128, 128], grey: [128, 128, 128],
  silver: [192, 192, 192], red: [255, 0, 0], blue: [0, 0, 255], green: [0, 128, 0],
  orange: [255, 165, 0], navy: [0, 0, 128], gainsboro: [220, 220, 220],
  lightgray: [211, 211, 211], lightgrey: [211, 211, 211], darkgray: [169, 169, 169],
};

function parseColor(token) {
  if (!token) return null;
  const t = token.trim().toLowerCase();
  let m = /^#([0-9a-f]{3,8})$/.exec(t);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a };
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(t);
  if (m) {
    let a = 1;
    if (m[4] !== undefined) a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return { r: +m[1], g: +m[2], b: +m[3], a };
  }
  if (NAMED_COLORS[t]) {
    const [r, g, b, a = 1] = NAMED_COLORS[t];
    return { r, g, b, a };
  }
  return null;
}

const COLOR_TOKEN_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b[a-zA-Z]+\b/g;
function colorsIn(value) {
  const out = [];
  for (const tok of value.match(COLOR_TOKEN_RE) || []) {
    const c = parseColor(tok);
    if (c) out.push({ token: tok, ...c });
  }
  return out;
}

// High-lightness warm off-white: red >= green >= blue with a visible red-blue gap.
function isCream(c) {
  if (!c || c.a < 0.5) return false;
  const min = Math.min(c.r, c.g, c.b);
  // Cream / beige / ivory: red slightly above green, green slightly above blue.
  // Pink (#FEF2F2) and saturated yellow (#FFFBEB) status tints are excluded.
  return min >= 200 && c.r >= c.g && c.g >= c.b && c.r - c.b >= 4 && c.r - c.b <= 24
    && c.r - c.g <= 8 && c.g - c.b <= 12 && c.g - c.b >= 1;
}
const chroma = (c) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);

function toPx(value) {
  const m = /^(-?[\d.]+)(px|rem|em|pt)?$/.exec(value.trim().toLowerCase());
  if (!m) return null;
  const n = parseFloat(m[1]);
  switch (m[2]) {
    case 'rem':
    case 'em':
      return n * 16;
    case 'pt':
      return (n * 4) / 3;
    case 'px':
      return n;
    default:
      return n === 0 ? 0 : null;
  }
}

// ---------------------------------------------------------------------------
// Style collection with custom-property resolution
// ---------------------------------------------------------------------------

function isRootTokenSelector(selector) {
  return selector.split(',').every((s) => /^(?::root|:host)(?:\[[^\]]+\])?$/.test(s.trim()));
}

function collectCssStyles(cssText, lineOf) {
  const rules = parseCss(cssText, 0).map((r) => ({
    ...r,
    line: lineOf(r.offset),
    decls: r.decls.map((d) => ({ ...d, line: lineOf(d.offset) })),
    demo: selectorIsDemoOnly(r.selector) || isRootTokenSelector(r.selector),
    source: 'style',
  }));
  const vars = new Map();
  for (const r of rules) for (const d of r.decls) if (d.prop.startsWith('--')) vars.set(d.prop, d.value);
  const resolveVars = (value, depth = 0) => {
    if (depth > 8 || !value.includes('var(')) return value;
    return resolveVars(
      value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (_, name, fallback) =>
        vars.has(name) ? vars.get(name) : (fallback ?? '')),
      depth + 1,
    );
  };
  return { rules, vars, resolveVars };
}

function collectStyles(dom, lineOf) {
  const rules = [];
  for (const st of dom.styles) {
    const demo = insideDemo(st.el);
    for (const r of parseCss(st.text, st.offset)) {
      rules.push({ ...r, demo: demo || selectorIsDemoOnly(r.selector), source: 'style' });
    }
  }
  for (const node of walk(dom.root)) {
    if (node.type !== 'element' || !node.attrs.style) continue;
    rules.push({
      selector: `<${node.tag}${node.attrs.class ? '.' + classList(node).join('.') : ''} style>`,
      decls: parseDecls(node.attrs.style, -1).map((d) => ({ ...d, line: node.line })),
      offset: -1,
      line: node.line,
      el: node,
      demo: insideDemo(node),
      source: 'inline',
    });
  }
  for (const r of rules) {
    for (const d of r.decls) if (d.line === undefined) d.line = lineOf(d.offset);
    if (r.line === undefined) r.line = lineOf(r.offset);
  }

  const vars = new Map(); // --name -> value (last definition wins)
  for (const r of rules) for (const d of r.decls) if (d.prop.startsWith('--')) vars.set(d.prop, d.value);

  const resolveVars = (value, depth = 0) => {
    if (depth > 8 || !value.includes('var(')) return value;
    return resolveVars(
      value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (_, name, fallback) =>
        vars.has(name) ? vars.get(name) : (fallback ?? '')),
      depth + 1,
    );
  };
  return { rules, vars, resolveVars };
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

const findings = [];
function report(rule, severity, line, message, excerpt) {
  findings.push({ rule, severity, line, message, excerpt: excerpt ? squash(String(excerpt)).slice(0, 140) : undefined });
}

function checkTinyText(styles) {
  for (const r of styles.rules) {
    if (r.demo) continue;
    for (const d of r.decls) {
      let sizes = [];
      if (d.prop === 'font-size') sizes = [styles.resolveVars(d.value)];
      else if (d.prop === 'font') {
        const m = /(?:^|\s)([\d.]+(?:px|rem|em|pt))(?:\s*\/\s*[\w.%]+)?\s/.exec(styles.resolveVars(d.value) + ' ');
        if (m) sizes = [m[1]];
      } else if (d.prop.startsWith('--') && /(font-size|text-(2?xs|xxs|tiny|micro)|fs-)/.test(d.prop)) {
        sizes = [d.value];
      }
      for (const s of sizes) {
        const px = toPx(s);
        if (px !== null && px > 0 && px < 12) {
          report('tiny-jp-text', 'FAIL', d.line, `font-size ${s} (${+px.toFixed(2)}px) is below the 12px floor for Japanese UI text.`, `${r.selector} { ${d.prop}: ${d.value} }`);
        }
      }
    }
  }
}

const PAGE_SELECTOR_RE = /^(html|body|:root|main)$|^\.([a-z0-9]+-)?(app|shell|layout|page|canvas|main|workspace|wrapper|screen|root)$/i;
const lastCompound = (sel) => sel.trim().split(/[\s>+~]+/).pop().replace(/:(hover|focus|active|focus-visible|focus-within)$/, '');
function checkCream(styles) {
  for (const r of styles.rules) {
    if (r.demo) continue;
    const isPage = r.source === 'inline'
      ? ['html', 'body', 'main'].includes(r.el.tag)
      : r.selector.split(',').some((s) => PAGE_SELECTOR_RE.test(lastCompound(s)));
    for (const d of r.decls) {
      if (d.prop !== 'background' && d.prop !== 'background-color') continue;
      const resolved = styles.resolveVars(d.value);
      const cream = colorsIn(resolved).find(isCream);
      if (!cream) continue;
      if (isPage) {
        report('cream-background', 'FAIL', d.line, `Page background uses warm cream ${cream.token}; use white or a cool off-white such as #F7F8FA.`, `${r.selector} { ${d.prop}: ${d.value} }`);
      } else {
        report('cream-surface', 'WARN', d.line, `Surface background uses warm cream ${cream.token}.`, `${r.selector} { ${d.prop}: ${d.value} }`);
      }
    }
  }
}

const NAV_TAB_INDICATOR_SEL_RE = /(?:^|[\s>+~.#_-])(?:nav|sidebar|menu|tab|tablist)(?:$|[\s>+~.#_:\[-])|Nav(?:Item|Link)|Tab(?:Item|Trigger)?|\[aria-(?:current|selected)(?:=|\])|\[data-state=["']?active/i;
const CARD_BOX_SEL_RE = /(?:card|callout|alert|banner|panel|box|tile|summary|toast|notice)/i;

function isSideStripeExemptRule(r, styles, width) {
  if (r.source === 'inline') {
    if (r.el.tag === 'blockquote' || closest(r.el, (n) => n.tag === 'blockquote')) return true;
    return false;
  }
  const sels = r.selector.split(',').map((s) => s.trim()).filter(Boolean);
  if (sels.length > 0 && sels.every((s) => /\bblockquote\b/i.test(s))) return true;
  if (sels.length > 0 && sels.every((s) => /:focus(?:-visible|-within)?\b/i.test(s))) return true;
  if (width === 2 && NAV_TAB_INDICATOR_SEL_RE.test(r.selector) && !CARD_BOX_SEL_RE.test(r.selector)) {
    const hasCardRadius = r.decls.some((d) => d.prop === 'border-radius' && (toPx(styles.resolveVars(d.value).split(/\s+/)[0]) ?? 0) > 0);
    const hasBoxBg = r.decls.some((d) => (d.prop === 'background' || d.prop === 'background-color') && !/^(?:transparent|none)$/i.test(styles.resolveVars(d.value).trim()));
    const hasDropShadow = r.decls.some((d) => d.prop === 'box-shadow' && !/^none$/i.test(styles.resolveVars(d.value).trim()) && splitTopLevel(styles.resolveVars(d.value), ',').some((l) => !/\binset\b/.test(l)));
    const hasFullBorder = r.decls.some((d) => (d.prop === 'border' || d.prop === 'border-width') && !/^(?:none|0(?:px)?|hidden)\b/i.test(styles.resolveVars(d.value).trim()));
    if (!(hasCardRadius && hasBoxBg) && !hasDropShadow && !hasFullBorder) return true;
  }
  return false;
}

function checkSideStripe(styles) {
  for (const r of styles.rules) {
    if (r.demo) continue;
    const longhand = {};
    for (const d of r.decls) {
      const side = /^border-(left|right|inline-start|inline-end)(?:-(width|color|style))?$/.exec(d.prop);
      if (side) {
        const key = side[1];
        longhand[key] ??= { line: d.line, parts: {} };
        if (side[2]) longhand[key].parts[side[2]] = d.value;
        else longhand[key].parts.shorthand = d.value;
      }
      if (d.prop === 'box-shadow') {
        const value = styles.resolveVars(d.value);
        for (const layer of splitTopLevel(value, ',')) {
          if (!/\binset\b/.test(layer)) continue;
          const nums = (layer.match(/-?[\d.]+px|\b0\b/g) || []).map((n) => parseFloat(n));
          if (nums.length >= 2 && Math.abs(nums[0]) >= 2 && nums[1] === 0 && (nums[2] ?? 0) === 0) {
            if (isSideStripeExemptRule(r, styles, Math.abs(nums[0]))) continue;
            const c = colorsIn(layer)[0];
            if (!c || (c.a > 0 && chroma(c) >= 24)) {
              report('side-stripe-border', 'FAIL', d.line, 'Inset box-shadow draws a colored side stripe.', `${r.selector} { box-shadow: ${d.value} }`);
            }
          }
        }
      }
    }
    for (const [side, info] of Object.entries(longhand)) {
      const raw = info.parts.shorthand ?? '';
      const value = styles.resolveVars([raw, info.parts.width ?? '', info.parts.style ?? '', info.parts.color ?? ''].join(' '));
      if (/\b(?:none|hidden|transparent)\b/i.test(value) && (!info.parts.color || /\btransparent\b/i.test(styles.resolveVars(info.parts.color)))) continue;
      const widths = (value.match(/(^|\s)[\d.]+(px|rem|em)\b|\b(thin|medium|thick)\b/g) || []).map((w) => {
        w = w.trim();
        if (w === 'thin') return 1;
        if (w === 'medium') return 3;
        if (w === 'thick') return 5;
        return toPx(w) ?? 0;
      });
      const width = widths.length ? Math.max(...widths) : 0;
      if (width < 2) continue;
      if (isSideStripeExemptRule(r, styles, width)) continue;
      const c = colorsIn(value).find((col) => col.token.toLowerCase() !== 'solid');
      if (c && c.a === 0) continue;
      const unresolved = /var\(|currentcolor/i.test(value);
      const isStartSide = side === 'left' || side === 'inline-start';
      if (!isStartSide && c && chroma(c) < 24 && c.a >= 0.5) {
        report('side-stripe-border', 'WARN', info.line, `${width}px neutral border-${side}; keep side rules at 1px.`, `${r.selector} { border-${side}: ${raw || value} }`);
      } else if ((c && c.a > 0) || unresolved || !c) {
        report('side-stripe-border', 'FAIL', info.line, `${width}px border-${side} draws a side accent stripe; remove it and show state with a badge or text color.`, `${r.selector} { border-${side}: ${raw || value} }`);
      }
    }
  }
}

function splitTopLevel(value, sep) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let k = 0; k < value.length; k++) {
    if (value[k] === '(') depth++;
    else if (value[k] === ')') depth--;
    else if (value[k] === sep && depth === 0) {
      out.push(value.slice(start, k));
      start = k + 1;
    }
  }
  out.push(value.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

// Classes styled as a closed box: full border, or a non-inset drop shadow.
function boxedClassSet(styles) {
  const boxed = new Set();
  for (const r of styles.rules) {
    if (r.source !== 'style' || r.demo) continue;
    for (const sel of r.selector.split(',')) {
      const m = /^\.([\w-]+)$/.exec(sel.trim());
      if (!m) continue;
      for (const d of r.decls) {
        const v = styles.resolveVars(d.value);
        if ((d.prop === 'border' || d.prop === 'border-width') && !/^(none|0(px)?|hidden)\b/.test(v.trim()) && /[1-9]/.test(v)) boxed.add(m[1]);
        if (d.prop === 'box-shadow' && !/^none$/i.test(v.trim()) && splitTopLevel(v, ',').some((l) => !/\binset\b/.test(l))) boxed.add(m[1]);
        if ((d.prop === 'border' || d.prop === 'border-width') && /^(none|0)/.test(v.trim())) boxed.delete(m[1]);
      }
    }
    // A fieldset is a bordered box by browser default unless the page resets its border.
    if (r.selector.split(',').some((sel) => /^fieldset$/i.test(sel.trim()))
      && r.decls.some((d) => (d.prop === 'border' || d.prop === 'border-width' || d.prop === 'border-style') && /^(none|0(px)?|hidden)\b/.test(d.value.trim()))) {
      boxed.add(FIELDSET_RESET);
    }
  }
  return boxed;
}

const FIELDSET_RESET = '\u0000fieldset-reset';
const BOX_NAME_RE = /^(.*[-_])?(card|cards|panel|box|tile|well)$/i;
const BOX_TAGS = new Set(['div', 'section', 'article', 'aside', 'li', 'fieldset', 'details', 'figure', 'form']);
const BOX_COMPONENT_TAG_RE = /^(?:Card|StatCard|KpiCard|MetricCard|SummaryCard|Panel)$/;
function isBoxed(el, boxedClasses) {
  if (el.type !== 'element') return false;
  if (el.rawTag && BOX_COMPONENT_TAG_RE.test(el.rawTag)) return true;
  if (!BOX_TAGS.has(el.tag)) return false;
  if (el.tag === 'fieldset' && !boxedClasses.has(FIELDSET_RESET)) return true;
  for (const cls of classList(el)) {
    if (boxedClasses.has(cls)) return true;
    if (cls.includes('__')) continue; // BEM element, not a block
    const block = cls.split('--')[0];
    if (BOX_NAME_RE.test(block)) return true;
  }
  if (el.attrs.style && /(^|;)\s*border\s*:\s*(?!none|0)[^;]*\d/.test(el.attrs.style)) return true;
  return false;
}

function checkNestedBoxes(dom, styles) {
  const boxedClasses = boxedClassSet(styles);
  const reported = new Set();
  const visit = (el, chain) => {
    if (el.type !== 'element' || isDemoControls(el)) return;
    const next = isBoxed(el, boxedClasses) ? [...chain, el] : chain;
    if (next.length >= 3 && !reported.has(next[0])) {
      reported.add(next[0]);
      const path = next.map((n) => `${n.rawTag || n.tag}${classList(n).length ? '.' + classList(n)[0] : ''}`).join(' > ');
      report('nested-boxed-cards', 'FAIL', next[0].line, `${next.length} bordered boxes are nested; separate inner parts with 1px rules and spacing.`, path);
    }
    for (const c of el.children) visit(c, next);
  };
  visit(dom.root, []);
}

const KPI_NAME_RE = /kpi|stat|metric|summary|score|figure|card|tile/i;
const SUMMARY_STRIP_CLASS_RE = /^(?:summary|metrics?|kpi)[-_]strip$/i;
const EXPLICIT_KPI_CARD_RE = /^(?:kpi|stat|metric|summary|score|figure)[-_]?(?:card|tile|box|item)$/i;
const EXPLICIT_KPI_TAG_RE = /^(?:Metric|Kpi|Stat|Summary|Score)(?:Card|Tile|Box)$/;
function checkKpiGrid(dom, styles) {
  const boxedClasses = boxedClassSet(styles);
  const stripCountByScope = new Map();

  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || insideDemo(el)) continue;

    // Distinguish valid single <= 5-cell B10 hairline summary strips from oversized (>= 6 cells) or stacked (>= 2 strips) metric strips.
    const isSummaryStrip = classList(el).some((c) => SUMMARY_STRIP_CLASS_RE.test(c));
    if (isSummaryStrip) {
      if (el.attrs.role === 'tablist') continue;
      const rawCells = flatElementChildren(el).filter((k) => !['script', 'style', 'template'].includes(k.tag));
      const cellCount = rawCells.length > 0 && rawCells.every((k) => k.tag === 'dt' || k.tag === 'dd')
        ? rawCells.filter((k) => k.tag === 'dt').length
        : rawCells.length;
      const viewPanel = closest(el, (n) => 'data-view' in n.attrs && !['button', 'a', 'input', 'option'].includes(n.tag));
      const scopeKey = viewPanel ? `view:${viewPanel.attrs['data-view']}` : 'root';
      const stripCount = (stripCountByScope.get(scopeKey) || 0) + 1;
      stripCountByScope.set(scopeKey, stripCount);

      if (stripCount >= 2) {
        report('kpi-card-grid', 'FAIL', el.line, 'Multiple summary strips are stacked on one screen; keep at most one <= 5-cell B10 strip and fold secondary counts into tabs.', rawCells.slice(0, 5).map((k) => squash(textOf(k)).slice(0, 24)).join(' | '));
      } else if (cellCount >= 6) {
        report('kpi-card-grid', 'FAIL', el.line, `${cellCount} cells sit in one summary strip (limit 5); fold counts into tab labels or cap B10 at <= 5 numeric figures.`, rawCells.slice(0, 6).map((k) => squash(textOf(k)).slice(0, 20)).join(' | '));
      }
      continue;
    }

    if (['ul', 'ol', 'nav', 'table', 'tbody', 'thead', 'tr', 'select', 'menu', 'dl'].includes(el.tag)) continue;
    const kids = flatElementChildren(el).filter((k) => !['script', 'style', 'template'].includes(k.tag));
    if (kids.length < 3 || kids.length > 16) continue;
    const sig = (k) => `${k.rawTag || k.tag}.${classList(k)[0] ?? ''}`;
    if (!kids.every((k) => sig(k) === sig(kids[0]))) continue;
    if (['li', 'tr', 'a', 'button', 'option', 'td', 'th', 'input', 'label', 'span', 'dt', 'dd'].includes(kids[0].tag)) continue;
    const looksKpi = kids.every((k) => {
      const t = squash(textOf(k));
      const hasNumber = /[0-9０-９]/.test(t);
      const explicitKpi = Boolean(k.rawTag && EXPLICIT_KPI_TAG_RE.test(k.rawTag))
        || classList(k).some((c) => EXPLICIT_KPI_CARD_RE.test(c));
      if (explicitKpi && t.length <= 90 && (hasNumber || k.hasJsxExpr || walkSome(k, (n) => n.type === 'element' && Boolean(n.hasJsxExpr)) || Boolean(k.rawTag))) {
        return true;
      }
      const named = classList(k).some((c) => KPI_NAME_RE.test(c));
      return hasNumber && t.length <= 90 && (named || isBoxed(k, boxedClasses));
    });
    if (!looksKpi) continue;
    report('kpi-card-grid', 'FAIL', el.line, `${kids.length} equal number cards sit in one grid; fold counts into tab labels or a one-line summary.`, kids.map((k) => squash(textOf(k)).slice(0, 24) || `<${k.rawTag || k.tag}>`).slice(0, 6).join(' | '));
  }
}

const REDUNDANT_RE = /(を|が)?(確認|表示|管理|閲覧|編集|設定|操作|一覧表示|参照|把握)(でき|し|いた)ます|の一覧です|一覧を表示|画面です|ページです|このページ(では|で)|ここでは|を表示しています/;
function checkRedundantCaption(dom) {
  for (const h of walk(dom.root)) {
    if (h.type !== 'element' || !/^h[1-3]$/.test(h.tag) || insideDemo(h)) continue;
    const candidates = [];
    const sibs = elementChildren(h.parent);
    const idx = sibs.indexOf(h);
    candidates.push(...sibs.slice(idx + 1, idx + 3));
    // Heading wrapped alone (e.g. <div><h1/></div><p/>): also check the wrapper's next siblings.
    const parent = h.parent;
    if (parent && parent.parent && elementChildren(parent).filter((k) => /^h[1-6]$/.test(k.tag)).length === 1) {
      const outer = elementChildren(parent.parent);
      const pIdx = outer.indexOf(parent);
      if (elementChildren(parent).length <= 2) candidates.push(...outer.slice(pIdx + 1, pIdx + 2));
    }
    for (const c of candidates) {
      if (!['p', 'div', 'span', 'small'].includes(c.tag)) continue;
      if (walkSome(c, (n) => n.type === 'element' && ['button', 'input', 'select', 'table', 'a', 'form'].includes(n.tag))) continue;
      const t = squash(textOf(c));
      if (t.length === 0 || t.length > 120) continue;
      if (REDUNDANT_RE.test(t)) {
        report('redundant-heading-caption', 'FAIL', c.line, `Caption under "${squash(textOf(h)).slice(0, 30)}" restates what the screen shows; delete it.`, t);
      }
    }
  }
}
function walkSome(node, pred) {
  for (const n of walk(node)) if (pred(n)) return true;
  return false;
}

const JARGON_PATTERNS = [
  { re: /\b(GET|POST|PUT|PATCH|DELETE)\s+\/[^\s<]*/, label: 'HTTP method and path' },
  { re: /\b[A-Z]{3,}_[A-Z0-9_]+\b/, label: 'environment variable name' },
  { re: /[（(]\s*[a-z]+[A-Z][A-Za-z0-9]*\s*[)）]/, label: 'internal argument name in parentheses' },
  { re: /\b(?:consumer|provider|scope|driver|adapter|runner|worker|binding)\s*:\s*[a-z][a-z0-9_.-]*\b/i, label: 'internal config key:value' },
  { re: /[\u3040-\u30ff\u3400-\u9fff]\s*[（(]\s*(?:app|tenant|user|sandbox|implementation|diagnosis|queued|running|succeeded|failed|unreviewed|confirmed|false_positive|accepted_risk|[a-z]{2,}_[a-z0-9_]+)\s*[)）]/, label: 'internal enum or scope key in parentheses' },
  { re: /\b[a-z][a-z0-9_]*\.[a-z][a-z0-9_.]*\s*\/\s*[a-z][a-z0-9_]*-\d+\.\d+(?:\.\d+)?\b/i, label: 'internal engine/model identifier' },
  { re: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i, label: 'raw 36-char UUID' },
  { re: /ドメイン\s+hd\b/, label: 'internal OAuth parameter name' },
  { re: /モック(確認|用|切り?替え?|操作)|エラー表示プレビュー|(進行|進捗)をシミュレート|シミュレーション(用|ボタン)?|デモ(用|操作)|ダミー(データ)?|再現用|(エラー|状態)を再現/, label: 'demo-only wording' },
];
const JARGON_ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'value'];
function checkJargon(dom, { scanJsStrings = true } = {}) {
  const isExempt = (n) => n.tag === 'pre' || n.tag === 'code' || n.tag === 'svg' || n.attrs.role === 'log' || n.tag === 'script' || n.tag === 'style' || n.tag === 'textarea' || 'data-allow-jargon' in n.attrs || isDemoControls(n) || n.tag === 'title' || n.tag === 'head' || isAllowedSvg(n);
  const seen = new Set();
  const flag = (line, text, label) => {
    const key = `${line}:${label}`;
    if (seen.has(key)) return;
    seen.add(key);
    report('leaked-backend-jargon', 'FAIL', line, `Backend or demo wording (${label}) is visible in the product UI.`, text);
  };
  for (const node of walk(dom.root)) {
    if (closest(node, isExempt)) continue;
    if (node.type === 'text') {
      const t = squash(node.text);
      if (!t) continue;
      for (const p of JARGON_PATTERNS) {
        const m = p.re.exec(t);
        if (m) flag(node.line, t, p.label);
      }
    } else if (node.type === 'element') {
      if (node.tag === 'input' && ['hidden', 'submit', 'button'].includes(node.attrs.type)) continue;
      for (const a of JARGON_ATTRS) {
        if (a === 'value' && node.tag !== 'input') continue;
        const v = node.attrs[a];
        if (!v) continue;
        for (const p of JARGON_PATTERNS) if (p.re.test(v)) flag(node.line, `${a}="${v}"`, p.label);
      }
    }
  }
  if (scanJsStrings && Array.isArray(dom.jsUiStrings)) {
    for (const item of dom.jsUiStrings) {
      const t = squash(item.text);
      if (!t) continue;
      for (const p of JARGON_PATTERNS) {
        if (p.re.test(t)) flag(item.line, t, p.label);
      }
    }
  }
}

function checkHeavyWeight(styles) {
  const hits = [];
  for (const r of styles.rules) {
    if (r.demo) continue;
    for (const d of r.decls) {
      if (d.prop !== 'font-weight' && !(d.prop === 'font' )) continue;
      const v = styles.resolveVars(d.value).trim().toLowerCase();
      const heavy = d.prop === 'font-weight'
        ? /^(bold|bolder|[7-9]00)$/.test(v)
        : /(^|\s)(bold|bolder|[7-9]00)(\s|$)/.test(v);
      if (heavy) hits.push({ r, d });
    }
  }
  if (hits.length === 0) return;
  const severity = hits.length > 5 ? 'FAIL' : 'WARN';
  const message = hits.length > 5
    ? `font-weight 700+ appears ${hits.length} times (limit 5); cap Japanese headings and labels at 600.`
    : `font-weight 700+ appears ${hits.length} time(s); prefer 600 for Japanese headings and labels.`;
  report('heavy-jp-heading', severity, hits[0].d.line, message, hits.slice(0, 6).map((h) => h.r.selector).join(' | '));
}

// Inline <svg> icons drawn by hand instead of using the icon library.
// Brand logos (data-brand-logo) and data charts (data-chart) are allowed.
function checkHandDrawnSvg(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || el.tag !== 'svg') continue;
    if (insideDemo(el) || isAllowedSvg(el)) continue;
    // Only the outermost <svg> counts; nested <svg> belongs to its parent drawing.
    if (closest(el.parent, (n) => n.tag === 'svg')) continue;
    // Icon-library output pasted as markup (class="lucide ...") is not hand-drawn.
    if (classList(el).some((c) => /^lucide\b/.test(c))) continue;
    report('hand-drawn-svg-icon', 'FAIL', el.line, 'Inline <svg> is a hand-drawn icon; use the icon library, or mark official logos with data-brand-logo and charts with data-chart.', `<svg ${Object.keys(el.attrs).join(' ')}>`);
  }
}

// Metric tokens: currency amounts, counts with a Japanese counter, percentages, ratios.
const METRIC_RE = /\b[0-9]+\s*\/\s*[0-9]+\b|[¥￥][0-9][0-9,]*(?:\.[0-9]+)?|[0-9][0-9,]*\s*(?:件|行|人|社|回)|[+\-−±]?[0-9][0-9.]*\s*%/g;
const distinctMetrics = (text) => new Set((text.replace(/\b(?:19|20)\d{2}[/-]\d{1,2}(?:[/-]\d{1,2})?\b/g, ' ').match(METRIC_RE) || []).map((m) => m.replace(/\s+/g, ''))).size;
const NO_COPY_ANCESTOR = (n) => n.tag === 'table' || n.tag === 'dl' || n.tag === 'svg' || CODE_TAGS.has(n.tag) || n.attrs.role === 'log';

const SUMMARY_FIGURE_RE = /\b\d+\s*\/\s*\d+\b|[¥￥$€]\s*\d[\d,]*(?:\.\d+)?|[+\-−±]?\d[\d,]*(?:\.\d+)?\s*(?:%|％|pt|ポイント|倍|割)|(?:\d[\d,]*(?:\.\d+)?)\s*(?:(?:万|億|千)?(?:円|件|行|人|名|社|回|本|枚|台|点|か所|ヶ所|箇所|拠点|店舗|項目|カテゴリ|時間|分|秒|日|週間|か月|ヶ月|カ月))|\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b|\b\d{2,}(?:\.\d+)?\b/gu;

function stripDatesAndIdsForFigures(rawText) {
  return rawText
    .normalize('NFKC')
    .replace(/\b(?:19|20)\d{2}[./-]\d{1,2}(?:[./-]\d{1,2})?\b/g, ' ')
    .replace(/(?:19|20)\d{2}年(?:\s*\d{1,2}月(?:\s*\d{1,2}日)?)?/g, ' ')
    .replace(/(?:19|20)\d{2}年度/g, ' ')
    .replace(/\d{1,2}月\s*\d{1,2}日/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\b[A-Za-z]{1,6}-\d[\w-]*\b/g, ' ');
}

function extractSummaryFigures(rawText) {
  const cleaned = stripDatesAndIdsForFigures(rawText);
  const byKey = new Map();
  let m;
  SUMMARY_FIGURE_RE.lastIndex = 0;
  while ((m = SUMMARY_FIGURE_RE.exec(cleaned))) {
    const clean = m[0].replace(/\s+/g, '');
    const key = clean.replace(/^[+]/, '');
    if (byKey.has(key)) continue;
    const unitMatch = /^(\d[\d,]*(?:\.\d+)?)([^\d.,/%]+)$/.exec(key);
    byKey.set(key, {
      raw: m[0].trim(),
      clean,
      key,
      numPart: unitMatch ? unitMatch[1] : null,
      unitPart: unitMatch ? unitMatch[2] : null,
    });
  }
  return [...byKey.values()];
}

const DATA_STRIP_CLASS_RE = /(?:^|[-_])(?:metric|summary|kpi|stats?)(?:$|[-_])/i;
function isStructuredDataDisplay(el) {
  if (!el || el.type !== 'element' || 'hidden' in el.attrs || insideDemo(el)) return false;
  if (el.tag === 'table' || el.tag === 'dl') return true;
  if (classList(el).some((c) => DATA_STRIP_CLASS_RE.test(c))) return true;
  const kids = elementChildren(el);
  if (kids.some((k) =>
    k.tag === 'table'
    || k.tag === 'dl'
    || classList(k).some((c) => /table-(?:wrap|scroll)|(?:metric|summary|kpi)-(?:strip|header|grid|row)/i.test(c))
    || elementChildren(k).some((kk) => kk.tag === 'table' || kk.tag === 'dl'))) {
    return true;
  }
  if (
    kids.length >= 2 && kids.length <= 6
    && classList(el).some((c) => /^(?:grid|flex)$|divide-x/.test(c))
    && !walkSome(el, (n) => n.type === 'element' && ['input', 'select', 'textarea', 'form'].includes(n.tag))
    && extractSummaryFigures(uiTextOf(el)).length >= 2
    && kids.every((k) => extractSummaryFigures(uiTextOf(k)).length >= 1)
  ) {
    return true;
  }
  return false;
}

function findFollowingDataDisplay(el) {
  if (!el.parent) return null;
  const sibs = elementChildren(el.parent);
  const idx = sibs.indexOf(el);
  if (idx !== -1 && idx + 1 < sibs.length && isStructuredDataDisplay(sibs[idx + 1])) {
    return sibs[idx + 1];
  }
  if (idx === sibs.length - 1 && sibs.length <= 3 && el.parent.parent) {
    const outerSibs = elementChildren(el.parent.parent);
    const pIdx = outerSibs.indexOf(el.parent);
    if (pIdx !== -1 && pIdx + 1 < outerSibs.length && isStructuredDataDisplay(outerSibs[pIdx + 1])) {
      return outerSibs[pIdx + 1];
    }
  }
  return null;
}

function findRepeatedFiguresInDisplay(calloutText, targetEl) {
  const calloutFigs = extractSummaryFigures(calloutText);
  if (calloutFigs.length < 2) return [];
  const targetText = uiTextOf(targetEl);
  const targetFigs = extractSummaryFigures(targetText);
  if (targetFigs.length < 2) return [];
  const targetKeys = new Set(targetFigs.map((f) => f.key));
  const targetNums = new Set(targetFigs.map((f) => f.numPart || f.key));
  const targetCompact = stripDatesAndIdsForFigures(targetText).replace(/\s+/g, '');
  const repeated = [];
  for (const fig of calloutFigs) {
    if (targetKeys.has(fig.key)) {
      repeated.push(fig.raw);
    } else if (fig.numPart && fig.unitPart && targetNums.has(fig.numPart) && targetCompact.includes(fig.unitPart)) {
      repeated.push(fig.raw);
    }
  }
  return repeated;
}

function checkInlineMetricDump(dom) {
  const reportedCalloutTargets = new Set();
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || insideDemo(el)) continue;
    if (el.tag === 'p' || el.tag === 'div' || el.tag === 'aside') {
      if (!closest(el, NO_COPY_ANCESTOR)
        && !closest(el, (n) => ['dialog', 'nav', 'form', 'footer'].includes(n.tag) || n.attrs.role === 'tablist' || n.attrs.role === 'toolbar' || classList(n).some((c) => /^(?:toolbar|tabs)$/i.test(c)))
        && !isStructuredDataDisplay(el)
        && !walkSome(el, (n) => n !== el && n.type === 'element' && (['table', 'dl', 'button', 'input', 'select', 'textarea', 'form'].includes(n.tag) || n.attrs.role === 'tab'))) {
        const t = squash(uiTextOf(el));
        if (t.length >= 8 && t.length <= 260) {
          const target = findFollowingDataDisplay(el);
          if (target && !reportedCalloutTargets.has(target)) {
            const repeated = findRepeatedFiguresInDisplay(t, target);
            if (repeated.length >= 2) {
              reportedCalloutTargets.add(target);
              report('inline-metric-dump', 'FAIL', el.line, `Summary callout repeats ${repeated.length} figures (${repeated.slice(0, 3).join(', ')}) shown immediately below in the metric strip, <dl> or <table>; delete the redundant summary block.`, t);
              continue;
            }
          }
        }
      }
    }
    if (el.tag === 'p') {
      if (closest(el, NO_COPY_ANCESTOR)) continue;
      const t = squash(uiTextOf(el));
      for (const sent of t.split(/[。！？!?]+/)) {
        const s = sent.trim();
        if (!s) continue;
        const n = distinctMetrics(s);
        if (n >= 3) {
          report('inline-metric-dump', 'FAIL', el.line, `${n} metrics are dumped into one sentence; put them in table columns or a labeled summary strip.`, s);
          break;
        }
      }
      continue;
    }
    // Heading row: <div class="...head..."><h2/h3>…</h2><span>8件・月額合計 ¥2,068,000</span></div>
    // or grouped wrapper: <div class="section__head"><div><h2>…</h2><span class="section__meta">3 件登録済み</span></div>…</div>
    if ((el.tag === 'div' || el.tag === 'header') && classList(el).some((c) => /head|title-row/i.test(c))) {
      const kids = flatElementChildren(el);
      const hasDirectHeading = kids.some((k) => /^h[1-3]$/.test(k.tag));
      const headingWrappers = kids.filter((k) => k.tag === 'div' && flatElementChildren(k).some((gk) => /^h[1-3]$/.test(gk.tag)));
      if (!hasDirectHeading && headingWrappers.length === 0) continue;
      const candidateSpans = [...kids.filter((k) => k.tag === 'span')];
      for (const wrap of headingWrappers) {
        candidateSpans.push(...flatElementChildren(wrap).filter((k) => k.tag === 'span'));
      }
      for (const span of candidateSpans) {
        const t = squash(uiTextOf(span));
        const hasCount = /[0-9][0-9,]*\s*(?:件|行|人|社|回)/.test(t);
        const hasCurrency = /[¥￥][0-9]|[0-9][0-9,]*\s*円/.test(t);
        if (/[・･·]/.test(t) && hasCount && hasCurrency) {
          report('inline-metric-dump', 'FAIL', span.line, 'Heading row chains a count and a currency total with a middle dot; show the total in its own labeled cell or a table footer.', t);
        } else if ((/[・･·]/.test(t) && HEADING_COMMENTARY_RE.test(t)) || RECENT_COUNT_RE.test(t) || HEADING_SIDE_COUNT_RE.test(t)) {
          report('inline-metric-dump', 'FAIL', span.line, 'Heading row carries a count or status caption next to the heading; delete it and let the table, tabs, or pagination show the numbers.', t);
        }
      }
      continue;
    }
    // Toolbar end: <div class="toolbar">…<span>全 12件・期限超過 2件</span></div>
    if (el.tag === 'span' && closest(el.parent, (n) => classList(n).some((c) => /^toolbar$/i.test(c)))) {
      if (closest(el, (n) => INTERACTIVE_TAGS.has(n.tag))) continue;
      const t = squash(uiTextOf(el));
      if (TOOLBAR_COUNT_CHAIN_RE.test(t)) {
        report('inline-metric-dump', 'FAIL', el.line, 'Toolbar end chains several counts with a middle dot; drop the caption and put counts in tab labels or the table pager.', t);
      }
    }
  }
}
const HEADING_COMMENTARY_RE = /\d+\s*(?:件|カテゴリ|行|名|社|契約)|完了|実行済み/;
const RECENT_COUNT_RE = /^直近\s*\d+\s*件$/;
const HEADING_SIDE_COUNT_RE = /(?:^|\s)(?:全\s*(?:\d+|\$?\{[^}]*\})?\s*件中\s*(?:\d+|\$?\{[^}]*\})?\s*件を表示|(?:\d+|\$?\{[^}]*\})?\s*件登録済み|登録版数\s*[:：])/u;
const TOOLBAR_COUNT_CHAIN_RE = /\d+\s*(?:件|行|名).*[・･·].*\d+\s*(?:件|行|名)/;
const INTERACTIVE_TAGS = new Set(['button', 'a', 'label', 'select', 'option', 'summary']);

// Text buttons without a border read as plain text. Ghost styling is for icon-only buttons.
const GHOST_CLASS_RE = /(?:^|[-_])ghost(?:$|[-_])/i;
function checkInvisibleGhostButton(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || el.tag !== 'button' || insideDemo(el)) continue;
    const isGhost = classList(el).some((c) => GHOST_CLASS_RE.test(c))
      || (el.attrs.variant || '').toLowerCase() === 'ghost';
    if (!isGhost) continue;
    const t = squash(uiTextOf(el));
    if (t.length > 0) {
      report('invisible-ghost-button', 'FAIL', el.line, 'Borderless ghost buttons look unclickable for text actions; add a 1px border (.btn) and reserve ghost buttons for icon-only controls (.btn--icon).', t);
    }
  }
}

const BADGE_BASE_CLASS_RE = /(?:^|[-_])(?:badge|tag|pill|chip)$/i;
const BADGE_EXCLUDE_BASE_RE = /^(?:toggle-chip|filter-chip)$/i;
const BADGE_COMPONENT_RE = /^[A-Z][A-Za-z0-9]*(?:Badge|Tag|Pill)$/;
function isBadgeLike(el) {
  if (!el || el.type !== 'element') return false;
  if (el.rawTag && BADGE_COMPONENT_RE.test(el.rawTag)) return true;
  if (['button', 'label', 'input', 'select', 'a'].includes(el.tag)) return false;
  if (closest(el, (n) => classList(n).some((c) => /^(?:toggle-chip|filter-chip)\b/i.test(c)))) return false;
  for (const cls of classList(el)) {
    if (cls.includes('__')) continue; // skip .tab__count, .nav__count, .detail__badges
    const base = cls.split('--')[0];
    if (BADGE_EXCLUDE_BASE_RE.test(base)) continue;
    if (BADGE_BASE_CLASS_RE.test(base)) return true;
  }
  return false;
}

// A second caption line or count + badge pair stacked inside a table cell bloats row height.
const CELL_SUB_RE = /^(?:cell[-_]?sub|sub[-_]?line|row[-_]?sub)$/i;
const PLAIN_CELL_COUNT_RE = /^(?:\d[\d,]*|\$?\{[^}]*\})\s*(?:件|行|人|名|社|回|点)$/;
const JSX_COUNTER_SUFFIX_RE = /^(?:件|行|人|名|社|回|点)$/;
function checkTwoLineTableCell(dom) {
  const reportedCells = new Set();
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || insideDemo(el)) continue;
    if (classList(el).some((c) => CELL_SUB_RE.test(c))) {
      const td = closest(el.parent, (n) => n.tag === 'td' || n.tag === 'tablecell');
      if (td && closest(el, (n) => n.tag === 'table')) {
        reportedCells.add(td);
        report('two-line-table-cell', 'FAIL', el.line, 'Stacking a second caption line inside a table cell bloats row height; keep 1 row = 1 line and move secondary notes to a column, drawer, or ? tooltip.', squash(uiTextOf(el)) || `<${el.tag} class="${el.attrs.class}">`);
      }
      continue;
    }
    const isCellOrWrapper = el.tag === 'td' || el.tag === 'tablecell'
      || (el.tag === 'div' && closest(el.parent, (n) => n.tag === 'td' || n.tag === 'tablecell'));
    if (!isCellOrWrapper || !closest(el, (n) => n.tag === 'table')) continue;
    const hostTd = el.tag === 'td' || el.tag === 'tablecell'
      ? el
      : closest(el.parent, (n) => n.tag === 'td' || n.tag === 'tablecell');
    if (!hostTd || reportedCells.has(hostTd)) continue;
    const kids = flatElementChildren(el);
    if (kids.length < 2) continue;
    const countKid = kids.find((k) => {
      if (isBadgeLike(k)) return false;
      const kt = squash(uiTextOf(k));
      return PLAIN_CELL_COUNT_RE.test(kt) || (Boolean(k.hasJsxExpr) && JSX_COUNTER_SUFFIX_RE.test(kt));
    });
    const badgeKid = kids.find((k) => k !== countKid && isBadgeLike(k));
    if (countKid && badgeKid) {
      reportedCells.add(hostTd);
      report('two-line-table-cell', 'FAIL', el.line, 'Table cell pairs a plain count with a sibling status/count badge; split total count and actionable count into separate tabular-nums columns or keep one single-line representation with white-space: nowrap.', `${squash(uiTextOf(countKid))} + ${squash(uiTextOf(badgeKid)) || `<${badgeKid.rawTag || badgeKid.tag}>`}`);
    }
  }
}

const META_BAR_RE = /(?:^|[-_])(?:meta[-_]?bar|run[-_]?meta|status[-_]?strip|meta[-_]?strip|meta[-_]?row|header[-_]?meta)(?:$|[-_])|__(?:meta|meta-row|meta-bar)$/i;
const ITEM_META_EXCLUDE_RE = /^(?:list-item|ticket|role|palette|finding-row)__/i;
const OVERVIEW_BOX_RE = /(?:^|[-_])(?:report-overview|summary-overview|overview-box|overview-card)(?:$|[-_])/i;
function checkOverloadedMetaBar(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || insideDemo(el)) continue;
    const cls = classList(el);
    if (cls.some((c) => OVERVIEW_BOX_RE.test(c))) {
      const subBlocks = flatElementChildren(el);
      const hasProse = subBlocks.some((k) => k.tag === 'p' || walkSome(k, (n) => n.type === 'element' && n.tag === 'p'));
      const hasMetaSub = subBlocks.some((k) => classList(k).some((c) => META_BAR_RE.test(c)));
      const hasPillStripSub = subBlocks.some((k) => classList(k).some((c) => /(?:strip|pills?|badges?|tags?)/i.test(c)) || walkSome(k, (n) => n !== k && isBadgeLike(n)));
      if (subBlocks.length >= 3 && hasProse && hasMetaSub && hasPillStripSub) {
        report('overloaded-meta-bar', 'FAIL', el.line, `Overview container packs prose, metadata items, and a pill/status strip (${subBlocks.length} sub-blocks) into one box; separate summary prose from structured metadata.`, `<${el.rawTag || el.tag} class="${el.attrs.class}">`);
      }
    }
    if (!cls.some((c) => META_BAR_RE.test(c) && !ITEM_META_EXCLUDE_RE.test(c))) continue;
    const items = flatElementChildren(el).filter((k) => k.tag === 'span' || k.tag === 'div');
    if (items.length >= 4) {
      report('overloaded-meta-bar', 'FAIL', el.line, `${items.length} metadata items are packed into one horizontal bar (limit 3); move secondary identifiers into a details list.`, items.map((k) => squash(uiTextOf(k)).slice(0, 24)).join(' | '));
    }
  }
}

const BADGE_ROW_CONTAINER_RE = /(?:^|[-_])(?:finding-row|list-item|master-row)$/i;
const BADGE_HEAD_GROUP_RE = /^(?:skill-card__title|card__title-row|detail__badges)$/i;
const CRYPTIC_BADGE_LITERAL_RE = /^[A-Z]\s+(?:\d[\d,]*|\$?\{[^}]*\})$/;
const ROUTINE_GREEN_HEADER_RE = /網羅率\s*[:：]?\s*完全|100%\s*完了|正常稼働|^完了$/;
function checkBadgeFlood(dom) {
  const isPageHeader = (n) => classList(n).some((c) => /^page-header$/i.test(c))
    || (n.tag === 'header' && walkSome(n, (k) => k.type === 'element' && k.tag === 'h1'));
  const isOverloadContainer = (n) => n.attrs.role === 'option'
    || n.tag === 'td'
    || classList(n).some((c) => BADGE_ROW_CONTAINER_RE.test(c.split('--')[0]) || BADGE_HEAD_GROUP_RE.test(c));

  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || insideDemo(el)) continue;

    // Check A: >= 4 badges/tags crammed into one row, table cell, or header badge group.
    if (isOverloadContainer(el) && !closest(el.parent, isOverloadContainer)) {
      const badges = [];
      for (const n of walk(el)) {
        if (n === el || n.type !== 'element' || insideDemo(n)) continue;
        if (!isBadgeLike(n)) continue;
        if (closest(n.parent, (anc) => anc !== el && isBadgeLike(anc))) continue;
        badges.push(n);
      }
      if (badges.length >= 4) {
        report('badge-flood', 'FAIL', el.line, `${badges.length} badges/tags are crammed into one row or cell (limit 3); keep filled badges for actionable states only and move attributes to columns or the detail pane.`, badges.slice(0, 5).map((b) => squash(uiTextOf(b)) || `<${b.rawTag || b.tag}>`).join(' | '));
      }
    }

    // Check B: Cryptic 1-letter badge abbreviation (e.g. "C 1", "H 10", "C {counts.critical}").
    if (isBadgeLike(el)) {
      const variants = uiTextVariantsOf(el).map(squash).filter(Boolean);
      const hit = variants.find((v) => CRYPTIC_BADGE_LITERAL_RE.test(v) || (Boolean(el.hasJsxExpr) && /^[A-Z]$/.test(v)));
      if (hit) {
        const display = Boolean(el.hasJsxExpr) && /^[A-Z]$/.test(hit) ? `${hit} {…}` : hit;
        report('badge-flood', 'FAIL', el.line, `Cryptic 1-letter badge abbreviation "${display}"; use concise Japanese labels (重大 1 / 高 10) or dedicated table columns.`, display);
      }
    }

    // Check C: Routine green completion badge or StatusDot inside .page-header.
    const pageHeader = closest(el, isPageHeader);
    if (pageHeader) {
      const cls = classList(el);
      const t = squash(uiTextOf(el));
      const h1El = [...walk(pageHeader)].find((n) => n.type === 'element' && n.tag === 'h1');
      const h1Variants = h1El ? uiTextVariantsOf(h1El).map(squash).filter(Boolean) : [];
      const isLiveOrFailedOnlyHeader = h1Variants.length > 0
        && h1Variants.every((hv) => /(?:を実行中|処理中|に失敗しました)$/.test(hv));
      const isRoutineGreenBadge = cls.includes('badge--success')
        && (ROUTINE_GREEN_HEADER_RE.test(t) || (Boolean(el.hasJsxExpr) && /^網羅率\s*[:：]?$/.test(t)));
      const isHeaderStatusDot = (!isLiveOrFailedOnlyHeader && el.rawTag === 'StatusDot')
        || cls.some((c) => /^status-dot--(?:succeeded|complete|ok|success)$/i.test(c))
        || (cls.includes('status-dot') && /^完了$/.test(t));
      if (isRoutineGreenBadge || isHeaderStatusDot) {
        report('badge-flood', 'FAIL', el.line, 'Page header displays a routine green completion badge/dot; reserve header badges for degraded/actionable states (e.g. partial coverage or failure).', t || `<${el.rawTag || el.tag} class="${el.attrs.class || ''}">`);
      }
    }
  }
}

const DISABLED_REASON_TITLE_RE = /(?:のみ|ありません|できません|対応|有効な|権限|モード|不可|必要|disabled|cannot|unavailable|only\s+when|requires)/i;
function checkHiddenDisabledReason(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || el.tag !== 'button' || insideDemo(el)) continue;
    if (!('disabled' in el.attrs)) continue;
    const title = squash(el.attrs.title || '');
    if (!title) continue;
    if (DISABLED_REASON_TITLE_RE.test(title)) {
      report('hidden-disabled-reason', 'FAIL', el.line, 'Disabled button hides its reason inside a title tooltip (unreachable by keyboard Tab and touch); display a concise inline reason beside the control.', `title="${title}"`);
    }
  }
}

const ACTION_COL_HEADER_RE = /^(?:操作|詳細|アクション|編集|actions?|details?)$/i;
function checkMisalignedTableAction(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || el.tag !== 'th' || insideDemo(el)) continue;
    const cls = classList(el);
    const isRightAligned = cls.some((c) => /^(?:num|(?:[a-z0-9-]+:)?text-(?:right|end))$/i.test(c))
      || /(?:^|;)\s*text-align\s*:\s*(?:right|end)\b/i.test(el.attrs.style || '');
    if (!isRightAligned) continue;
    const t = squash(uiTextOf(el));
    if (ACTION_COL_HEADER_RE.test(t)) {
      report('misaligned-table-action', 'FAIL', el.line, `Action column header "${t}" uses right-aligned .num styling; reserve .num (tabular-nums right alignment) for numeric quantities and align action headers with their controls.`, `<th class="${el.attrs.class || ''}">${t}</th>`);
    }
  }
}

// Action buttons only: text, icons, and at most one plain label <span>.
// Buttons that wrap a card or list row (several spans, strong, div, …) are skipped.
const ICON_TAGS = new Set(['i', 'svg', 'img']);
function isIconElement(el) {
  if (ICON_TAGS.has(el.tag)) return true;
  // Self-closing PascalCase component in JSX with no children (e.g. <Search className="w-4 h-4" />).
  if (el.rawTag && /^[A-Z]/.test(el.rawTag) && el.selfClosing && el.children.length === 0) return true;
  return false;
}
function isActionButton(btn) {
  const isBtnClass = classList(btn).some((c) => /^btn(\b|-|_)/.test(c) || c === 'button');
  const inner = [];
  const collect = (n) => {
    for (const c of n.children) {
      if (c.type !== 'element') continue;
      if (isIconElement(c)) continue; // icon subtree is not counted
      inner.push(c);
      collect(c);
    }
  };
  collect(btn);
  if (inner.length === 0) return true;
  const blocky = inner.some((c) => !['span', 'kbd', 'b', 'em'].includes(c.tag) || classList(c).some((k) => /card|row|item|title|meta/i.test(k)));
  if (blocky) return false;
  if (inner.length === 1 && inner[0].tag === 'span') return true;
  return isBtnClass && inner.length <= 2;
}
const MAX_BUTTON_UNITS = 18;
function buttonVisualUnits(text) {
  let units = 0;
  for (const ch of text) {
    units += ch.codePointAt(0) <= 0x7e ? 0.55 : 1;
  }
  return Math.round(units * 10) / 10;
}
const REMAINING_COUNT_BUTTON_RE = /[（(]\s*(?:(?:残り|あと|他|ほか)\s*(?:\$?\{[^}]*\}|[0-9０-９,]+|[…‥.]+)?\s*(?:件|行|人|名|社|回|項目|本|枚|点|記事)?|(?:(?:\$?\{[^}]*\}|[0-9,]+|[…‥.]+)\s+)?(?:more\s+)?(?:items?\s+|rows?\s+|records?\s+|results?\s+)?(?:remaining|left)|remaining\s*[:：]?\s*(?:\$?\{[^}]*\}|[0-9,]+)?)\s*[)）]/i;

function checkVerboseButton(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || insideDemo(el)) continue;
    const isBtnLike = el.tag === 'button'
      || (ARROW_LINK_TAGS.has(el.tag) && classList(el).some((c) => /^btn(\b|-|_)/.test(c) || c === 'button'));
    if (!isBtnLike) continue;
    const variants = uiTextVariantsOf(el).map(squash).filter(Boolean);
    const remHit = variants.find((v) => REMAINING_COUNT_BUTTON_RE.test(v));
    if (remHit) {
      report('verbose-action-button', 'FAIL', el.line, 'Button label stuffs a parenthetical remaining count; keep the button to "さらに表示" (the action alone) and leave total counts in the pager or tab count.', remHit);
      continue;
    }
    if (el.tag !== 'button' || !isActionButton(el)) continue;
    for (const v of variants) {
      const units = buttonVisualUnits(v);
      if (units > MAX_BUTTON_UNITS) {
        report('verbose-action-button', 'FAIL', el.line, `Button label width is ${units} full-width units (limit ${MAX_BUTTON_UNITS}); name the action with a short verb phrase and move the detail next to the button.`, v);
        break;
      }
    }
  }
}

const TUTORIAL_PATTERNS = [
  { re: /(押すと|クリックすると|タップすると).{0,24}(開きます|表示されます|切り替わります|移動します)/, label: 'click tutorial' },
  { re: /(行|項目|カード|予定)を選ぶと.{0,30}(切り替わります|表示されます|開きます)/, label: 'selection tutorial' },
  { re: /絞り込み中の条件\s*[:：]/, label: 'filter restatement in empty state' },
  { re: /保存した時点で全(メンバー|ユーザー|利用者)に反映されます/, label: 'boilerplate permission disclaimer' },
  { re: /正常な行は先頭の\s*\d+\s*件だけ|残り\s*\d+\s*件は取り込み時にそのまま/, label: 'mock truncation excuse' },
  { re: /を診断しました。.*(?:優先度の高い課題|人の目での確認が必要)/, label: 'AI report narration' },
  { re: /何でも聞いてください|[🤖✨]/u, label: 'AI chat greeting or emoji' },
];
function checkTutorialCopy(dom) {
  const matchOf = (el) => {
    const t = squash(uiTextOf(el));
    return TUTORIAL_PATTERNS.find((p) => p.re.test(t)) ? t : null;
  };
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || el.tag === '#root' || ['html', 'body'].includes(el.tag)) continue;
    if (insideDemo(el) || insideCode(el) || insideSvg(el)) continue;
    const t = matchOf(el);
    if (!t) continue;
    // Report only the innermost element that still contains the whole phrase.
    if (elementChildren(el).some((k) => !insideDemo(k) && matchOf(k))) continue;
    const label = TUTORIAL_PATTERNS.find((p) => p.re.test(t)).label;
    report('ui-tutorial-copy', 'FAIL', el.line, `Tutorial or boilerplate copy (${label}) is visible in the product UI; delete it and let the layout and state show the behavior.`, t);
  }
}

// Two or more headings each followed by an explanatory subtitle or caption paragraph.
const CAPTION_CLASS_RE = /(?:^|[-_])(caption|subtitle|subhead|description|lead|desc)(?:$|[-_])/i;
const CAPTION_EXEMPT_CLASS_RE = /^(inline-banner|alert|partial-error)$/i;
function checkHeadingCaptionHabit(dom) {
  let count = 0;
  for (const h of walk(dom.root)) {
    if (h.type !== 'element' || !/^h[1-3]$/.test(h.tag) || insideDemo(h)) continue;
    if (closest(h, (n) => n.tag === 'dialog')) continue;
    const sibs = elementChildren(h.parent);
    const next = sibs[sibs.indexOf(h) + 1];
    if (!next || insideDemo(next)) continue;
    if (classList(next).some((c) => CAPTION_EXEMPT_CLASS_RE.test(c)) || next.attrs.role === 'alert') continue;
    if (next.tag !== 'p' && !classList(next).some((c) => CAPTION_CLASS_RE.test(c))) continue;
    if (!squash(uiTextOf(next))) continue;
    count++;
    if (count >= 2) {
      report('heading-caption-habit', 'FAIL', next.line, 'Multiple headings are followed by explanatory subtitle/caption paragraphs; delete heading captions and let tabs, column headers, and controls speak for themselves.', `${squash(textOf(h)).slice(0, 30)} / ${squash(uiTextOf(next))}`);
    }
  }
}

function checkGradientText(styles) {
  for (const r of styles.rules) {
    if (r.demo) continue;
    for (const d of r.decls) {
      if ((d.prop === 'background-clip' || d.prop === '-webkit-background-clip') && /\btext\b/i.test(styles.resolveVars(d.value))) {
        report('gradient-text', 'FAIL', d.line, 'Gradient or image-clipped text is decoration; use a solid --ui-text or --brand-heading color.', `${r.selector} { ${d.prop}: ${d.value} }`);
      }
    }
  }
}

const CHART_SELECTOR_RE = /chart|graph|spark|plot|heatmap|\[data-chart\]/i;
const GRADIENT_RE = /(?:repeating-)?(?:linear|radial)-gradient\(/i;
function checkDecorativeGradient(styles) {
  for (const r of styles.rules) {
    if (r.demo) continue;
    if (r.source === 'inline' ? closest(r.el, (n) => n.tag === 'svg' || 'data-chart' in n.attrs) : CHART_SELECTOR_RE.test(r.selector)) continue;
    for (const d of r.decls) {
      if (d.prop.startsWith('--')) continue;
      const resolved = styles.resolveVars(d.value);
      if (!GRADIENT_RE.test(resolved)) continue;
      const vivid = colorsIn(resolved).filter((c) => chroma(c) >= 18);
      if (vivid.length >= 2) {
        report('decorative-gradient', 'FAIL', d.line, `Decorative color gradient (${vivid.slice(0, 3).map((c) => c.token).join(' → ')}); use a flat surface color. Neutral skeleton shimmer is fine.`, `${r.selector} { ${d.prop}: ${d.value} }`);
      }
    }
  }
}

function checkGlowShadow(styles) {
  for (const r of styles.rules) {
    if (r.demo) continue;
    for (const d of r.decls) {
      if (d.prop !== 'box-shadow') continue;
      const resolved = styles.resolveVars(d.value);
      for (const layer of splitTopLevel(resolved, ',')) {
        if (/\binset\b/i.test(layer)) continue;
        const color = colorsIn(layer)[0];
        if (!color || chroma(color) < 25) continue;
        const lengths = layer
          .replace(/#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)/g, ' ')
          .match(/(?:^|\s)-?[\d.]+(?:px|rem|em)?(?=\s|$)/g);
        if (!lengths || lengths.length < 3) continue;
        const [x, y, blur] = lengths.map((n) => toPx(n.trim()) ?? NaN);
        if (x === 0 && y === 0 && blur >= 8) {
          report('glow-shadow', 'FAIL', d.line, `Colored glow (0 0 ${blur}px ${color.token}); use the token set's neutral --ui-shadow-* or a 1px border.`, `${r.selector} { box-shadow: ${d.value} }`);
          break;
        }
      }
    }
  }
}

// Emoji with default emoji presentation, or any pictograph forced to emoji with U+FE0F.
// Digits, #, *, ©, ™, arrows and ⌘ have text presentation and do not match.
const EMOJI_RE = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/u;
const NOT_UI_TEXT = (n) => CODE_TAGS.has(n.tag) || n.tag === 'svg' || n.attrs.role === 'log';
function checkEmojiInUi(dom) {
  for (const node of walk(dom.root)) {
    if (insideDemo(node) || closest(node, NOT_UI_TEXT)) continue;
    if (node.type === 'text') {
      const t = squash(node.text);
      const m = EMOJI_RE.exec(t);
      if (m) report('emoji-in-ui', 'FAIL', node.line, `Emoji ${m[0]} in product UI text; use a Lucide icon or plain words.`, t);
    } else if (node.type === 'element') {
      for (const attr of ['title', 'placeholder', 'aria-label', 'label']) {
        const v = node.attrs[attr];
        const m = v && EMOJI_RE.exec(v);
        if (m) report('emoji-in-ui', 'FAIL', node.line, `Emoji ${m[0]} in ${attr} attribute; use a Lucide icon or plain words.`, `${attr}="${v}"`);
      }
    }
  }
}

const ARROW_LINK_TAGS = new Set(['button', 'a', 'link', 'navlink', 'nuxtlink', 'routerlink']);
const STANDALONE_ARROW_RE = /^(?:→|↗|->)$/;
const TRAILING_ARROW_RE = /(?:→|↗|->)$/;
const ARROW_ICON_COMPONENT_RE = /^(?:Lucide)?(?:Arrow|Move)(?:Up)?Right(?:Icon)?$/;
const ARROW_ICON_NAME_RE = /^(?:arrow-right|arrow-up-right|move-right|move-up-right)$/i;
const ARROW_ICON_CLASS_RE = /^lucide-(?:arrow-right|arrow-up-right|move-right|move-up-right)$/i;

function visibleInteractiveTextOf(node) {
  if (node.type === 'text') return node.text;
  if (node.tag === 'script' || node.tag === 'style' || node.tag === 'svg') return '';
  if (node.type === 'element' && classList(node).some((c) => /^(?:sr-only|visually-hidden)$/i.test(c))) return '';
  return node.children.map(visibleInteractiveTextOf).join('');
}

function hasStandaloneArrowChild(rootEl) {
  for (const node of walk(rootEl)) {
    if (node === rootEl || node.type !== 'element') continue;
    if (ARROW_LINK_TAGS.has(node.tag)) continue;
    if (closest(node.parent, (n) => ARROW_LINK_TAGS.has(n.tag)) !== rootEl) continue;
    if (STANDALONE_ARROW_RE.test(squash(uiTextOf(node)))) return true;
  }
  return false;
}

function findArrowIconChild(rootEl) {
  for (const node of walk(rootEl)) {
    if (node === rootEl || node.type !== 'element') continue;
    if (ARROW_LINK_TAGS.has(node.tag)) continue;
    if (closest(node.parent, (n) => ARROW_LINK_TAGS.has(n.tag)) !== rootEl) continue;
    if (node.rawTag && ARROW_ICON_COMPONENT_RE.test(node.rawTag)) return `<${node.rawTag}>`;
    const dataLucide = (node.attrs['data-lucide'] || '').trim();
    if (dataLucide && ARROW_ICON_NAME_RE.test(dataLucide)) return `data-lucide="${dataLucide}"`;
    const clsHit = classList(node).find((c) => ARROW_ICON_CLASS_RE.test(c));
    if (clsHit) return `.${clsHit}`;
  }
  return null;
}

function checkArrowSuffix(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || !ARROW_LINK_TAGS.has(el.tag) || insideDemo(el)) continue;
    const t = squash(uiTextOf(el));
    const visText = squash(visibleInteractiveTextOf(el));
    if (TRAILING_ARROW_RE.test(t) || hasStandaloneArrowChild(el)) {
      report('arrow-suffix', 'FAIL', el.line, 'Link or button contains a decorative trailing arrow (→ / ↗); name the destination or action without the arrow.', t);
      continue;
    }
    if (visText.length > 0) {
      const iconHit = findArrowIconChild(el);
      if (iconHit) {
        report('arrow-suffix', 'FAIL', el.line, `Text-bearing link or button contains decorative arrow icon (${iconHit}); name the destination or action without the arrow icon.`, `${visText} ${iconHit}`);
      }
    }
  }
}

const PLACEHOLDER_NAME_RE = /山田\s?太郎|田中\s?花子|サンプル株式会社|株式会社サンプル|株式会社テスト|テスト株式会社|〇〇株式会社|株式会社〇〇|Acme Corp|John Doe/i;
function checkPlaceholderName(dom) {
  for (const node of walk(dom.root)) {
    if (node.type !== 'text' || insideDemo(node) || closest(node, NOT_UI_TEXT)) continue;
    const t = squash(node.text);
    const m = PLACEHOLDER_NAME_RE.exec(t);
    if (m) report('placeholder-name', 'WARN', node.line, `Cliché dummy name "${m[0]}"; use a plausible, varied synthetic name.`, t);
  }
}

// ---------------------------------------------------------------------------
// JSX / TSX / Astro / Vue Component Parser & Tailwind Slop Scanner
// ---------------------------------------------------------------------------

const CSS_EXTS = new Set(['.css']);
const COMPONENT_EXTS = new Set(['.tsx', '.jsx', '.astro', '.vue']);
const ALL_UI_EXTS = new Set(['.html', '.htm', '.tsx', '.jsx', '.astro', '.vue', '.css']);
const SKIP_SCAN_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', '_site', 'coverage']);

function blankKeepNewlines(s) {
  return s.replace(/[^\n]/g, ' ');
}

function extractStringLiterals(expr, constStrings = null) {
  const chunks = [];
  const re = /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|`([^`\\]*(?:\\.[^`\\]*)*)`/g;
  let m;
  while ((m = re.exec(expr))) {
    let val = m[1] ?? m[2] ?? m[3] ?? '';
    // Strip ${...} interpolations inside template strings while keeping static class tokens.
    if (m[3] !== undefined) val = val.replace(/\$\{[^}]*\}/g, ' ');
    if (val.trim()) chunks.push(val);
  }
  if (constStrings && constStrings.size > 0) {
    const withoutStrings = expr.replace(re, ' ');
    for (const ident of withoutStrings.match(/\b[A-Za-z_$][\w$]*\b/g) || []) {
      if (constStrings.has(ident)) chunks.push(constStrings.get(ident));
    }
  }
  return chunks;
}

function collectTopLevelStringConsts(text) {
  const map = new Map();
  const re = /\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*(?:"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|`([^`\\$]*(?:\\.[^`\\$]*)*)`)/g;
  let m;
  while ((m = re.exec(text))) {
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    if (val) map.set(m[1], decodeEntities(val));
  }
  return map;
}

function jsxInlineStyleToCss(expr) {
  // Converts simple JSX style={{ fontSize: '10px', borderLeft: '4px solid #0077c7', fontWeight: 700 }} to CSS text.
  const decls = [];
  const re = /([A-Za-z_$][\w$]*|'[-\w]+'|"[-\w]+")\s*:\s*(?:"([^"]*)"|'([^']*)'|`([^`$]*)`|(-?\d+(?:\.\d+)?))/g;
  let m;
  while ((m = re.exec(expr))) {
    let prop = m[1].replace(/^['"]|['"]$/g, '');
    if (!prop.startsWith('--')) prop = prop.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
    let val = m[2] ?? m[3] ?? m[4] ?? m[5] ?? '';
    if (m[5] !== undefined && /^(?:font-size|border.*width|padding|margin|gap|width|height|border-radius)/.test(prop) && Number(val) !== 0) {
      val = `${val}px`;
    }
    decls.push(`${prop}: ${val}`);
  }
  return decls.join('; ');
}

function parseJsxAttributes(raw, constStrings = null) {
  const attrs = {};
  const classes = [];
  let i = 0;
  while (i < raw.length) {
    while (i < raw.length && /[\s/]/.test(raw[i])) i++;
    if (i >= raw.length) break;

    // Spread {...props}
    if (raw[i] === '{') {
      let depth = 0;
      let quote = null;
      for (; i < raw.length; i++) {
        const ch = raw[i];
        if (quote) {
          if (ch === quote && raw[i - 1] !== '\\') quote = null;
        } else if (ch === '"' || ch === "'" || ch === '`') quote = ch;
        else if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          if (depth === 0) { i++; break; }
        }
      }
      continue;
    }

    const nameMatch = /^([:@A-Za-z_][:@A-Za-z0-9._-]*)/.exec(raw.slice(i));
    if (!nameMatch) { i++; continue; }
    const rawName = nameMatch[1];
    const name = rawName.toLowerCase();
    i += rawName.length;
    while (i < raw.length && /\s/.test(raw[i])) i++;

    let value = '';
    let isExpr = false;
    let rawExpr = '';
    if (raw[i] === '=') {
      i++;
      while (i < raw.length && /\s/.test(raw[i])) i++;
      if (raw[i] === '"' || raw[i] === "'") {
        const q = raw[i++];
        const start = i;
        while (i < raw.length && !(raw[i] === q && raw[i - 1] !== '\\')) i++;
        value = decodeEntities(raw.slice(start, i));
        i++;
      } else if (raw[i] === '{') {
        isExpr = true;
        const start = i + 1;
        let depth = 0;
        let quote = null;
        for (; i < raw.length; i++) {
          const ch = raw[i];
          if (quote) {
            if (ch === quote && raw[i - 1] !== '\\') quote = null;
          } else if (ch === '"' || ch === "'" || ch === '`') quote = ch;
          else if (ch === '{') depth++;
          else if (ch === '}') {
            depth--;
            if (depth === 0) {
              rawExpr = raw.slice(start, i);
              i++;
              break;
            }
          }
        }
        const resolveConsts = name === 'title' || name === 'aria-label' || name === 'placeholder' ? constStrings : null;
        value = extractStringLiterals(rawExpr, resolveConsts).join(' ');
      }
    }

    if (name === 'class' || name === 'classname' || name === ':class' || name === 'v-bind:class') {
      if (value) classes.push(value);
    } else if (name === 'style' && isExpr && rawExpr) {
      const css = jsxInlineStyleToCss(rawExpr);
      if (css) attrs.style = css;
    } else if (!(name in attrs)) {
      attrs[name] = value;
    }
  }
  if (classes.length) attrs.class = classes.join(' ');
  return attrs;
}

function preprocessComponentSource(source, ext) {
  let text = source;
  const styles = [];
  if (ext === '.astro') {
    // Blank out leading --- frontmatter --- while keeping exact line numbers.
    const fm = /^---\r?\n[\s\S]*?\r?\n---/.exec(text);
    if (fm) text = blankKeepNewlines(fm[0]) + text.slice(fm[0].length);
  }
  if (ext === '.astro' || ext === '.vue') {
    const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
    let m;
    while ((m = styleRe.exec(text))) {
      const bodyStart = m.index + m[0].indexOf('>') + 1;
      styles.push({ text: m[1], offset: bodyStart, el: { type: 'element', tag: 'style', attrs: {}, parent: null } });
    }
    text = text.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, blankKeepNewlines);
    text = text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, blankKeepNewlines);
  }
  if (ext === '.vue') {
    // Blank outside <template>...</template> if present.
    const tplOpen = text.search(/<template\b[^>]*>/i);
    const tplClose = text.lastIndexOf('</template>');
    if (tplOpen !== -1 && tplClose > tplOpen) {
      const openEnd = text.indexOf('>', tplOpen) + 1;
      text = blankKeepNewlines(text.slice(0, openEnd))
        + text.slice(openEnd, tplClose)
        + blankKeepNewlines(text.slice(tplClose));
    }
  }
  return { text, styles };
}

function parseComponent(source, ext, lineOf) {
  const { text, styles } = preprocessComponentSource(source, ext);
  const constStrings = collectTopLevelStringConsts(text);
  const jsUiStrings = [];
  const startInJs = ext === '.tsx' || ext === '.jsx';
  const root = {
    type: 'element',
    tag: '#root',
    rawTag: '#root',
    attrs: {},
    children: [],
    parent: null,
    line: 1,
    entryBraceDepth: startInJs ? -1 : 0,
  };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  let braceDepth = 0;
  let exprSeq = 0;
  const exprStack = []; // [{ id, owner, baseDepth, hasBranchItem, lastItemEnd }]
  const curExpr = () => (exprStack.length > 0 ? exprStack[exprStack.length - 1] : null);
  let i = 0;

  const pushText = (chunk, offset, exprMeta = null) => {
    if (!chunk || !chunk.trim()) return;
    const node = { type: 'text', text: decodeEntities(chunk), parent: top(), line: lineOf(offset) };
    if (exprMeta) {
      node.exprId = exprMeta.exprId;
      node.isAltBranch = exprMeta.isAltBranch;
    }
    top().children.push(node);
  };

  // Try matching a JSX/HTML open or close tag at position pos.
  const tryReadTag = (pos) => {
    if (text[pos] !== '<') return null;
    if (text.startsWith('<!--', pos)) {
      const end = text.indexOf('-->', pos + 4);
      return { kind: 'comment', next: end === -1 ? text.length : end + 3 };
    }
    // Fragment <> or </>
    if (text.startsWith('<>', pos)) return { kind: 'open', rawTag: 'fragment', tag: 'fragment', attrs: {}, selfClosing: false, next: pos + 2 };
    if (text.startsWith('</>', pos)) return { kind: 'close', tag: 'fragment', next: pos + 3 };

    // Close tag </Tag>
    const closeMatch = /^<\/([A-Za-z][A-Za-z0-9.:_-]*)\s*>/.exec(text.slice(pos, pos + 80));
    if (closeMatch) {
      return { kind: 'close', tag: closeMatch[1].toLowerCase(), next: pos + closeMatch[0].length };
    }

    // In JS mode, foo<Bar> immediately after an identifier/dot/closing-paren-type is a TS generic or comparison, not JSX.
    const inMarkup = top().entryBraceDepth === braceDepth;
    if (!inMarkup && pos > 0 && /[A-Za-z0-9_$.]/.test(text[pos - 1])) return null;

    const openMatch = /^<([A-Za-z][A-Za-z0-9.:_-]*)(?=[\s/>])/.exec(text.slice(pos, pos + 80));
    if (!openMatch) return null;
    const rawTag = openMatch[1];

    // Scan until matching '>' at brace depth 0.
    let j = pos + openMatch[0].length;
    let attrBrace = 0;
    let quote = null;
    for (; j < text.length; j++) {
      const ch = text[j];
      if (quote) {
        if (ch === quote && text[j - 1] !== '\\') quote = null;
      } else if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
      } else if (ch === '{') {
        attrBrace++;
      } else if (ch === '}') {
        if (attrBrace > 0) attrBrace--;
        else return null; // Unbalanced '}' means '<' was a comparison operator!
      } else if (attrBrace === 0 && ch === ';') {
        return null; // Semicolon before '>' at depth 0 means '<' was a comparison!
      } else if (attrBrace === 0 && ch === '<') {
        return null; // Another '<' at depth 0 means TypeScript nested generic!
      } else if (attrBrace === 0 && ch === '>') {
        // Beware arrow '=>' inside unbraced comparison!
        if (text[j - 1] === '=') continue;
        break;
      }
    }
    if (j >= text.length) return null;

    const rawAttrs = text.slice(pos + openMatch[0].length, j);
    const selfClosing = /\/\s*$/.test(rawAttrs) || (!/^[A-Z]/.test(rawTag) && VOID_TAGS.has(rawTag.toLowerCase()));
    return {
      kind: 'open',
      rawTag,
      tag: rawTag.toLowerCase(),
      attrs: parseJsxAttributes(rawAttrs.replace(/\/\s*$/, ''), constStrings),
      selfClosing,
      next: j + 1,
    };
  };

  while (i < text.length) {
    const inMarkup = top().entryBraceDepth === braceDepth;

    if (inMarkup) {
      if (text[i] === '{') {
        // Vue {{ mustache }} or JSX { expr }
        top().hasJsxExpr = true;
        braceDepth++;
        exprStack.push({
          id: ++exprSeq,
          owner: top(),
          baseDepth: braceDepth,
          hasBranchItem: false,
          lastItemEnd: i + 1,
        });
        i++;
        continue;
      }
      if (text[i] === '<') {
        const parsed = tryReadTag(i);
        if (parsed) {
          if (parsed.kind === 'comment') {
            i = parsed.next;
            continue;
          }
          if (parsed.kind === 'close') {
            for (let s = stack.length - 1; s > 0; s--) {
              if (stack[s].tag === parsed.tag) {
                const closedEl = stack[s];
                braceDepth = closedEl.entryBraceDepth;
                stack.length = s;
                while (exprStack.length > 0 && exprStack[exprStack.length - 1].baseDepth > braceDepth) {
                  exprStack.pop();
                }
                const activeExpr = curExpr();
                if (activeExpr && activeExpr.owner === top() && closedEl.exprId === activeExpr.id) {
                  activeExpr.lastItemEnd = parsed.next;
                }
                break;
              }
            }
            i = parsed.next;
            continue;
          }
          if (parsed.kind === 'open') {
            const el = {
              type: 'element',
              tag: parsed.tag,
              rawTag: parsed.rawTag,
              attrs: parsed.attrs,
              selfClosing: parsed.selfClosing,
              children: [],
              parent: top(),
              line: lineOf(i),
              entryBraceDepth: braceDepth,
            };
            top().children.push(el);
            if (!parsed.selfClosing) stack.push(el);
            i = parsed.next;
            continue;
          }
        }
      }
      // Consume plain markup text up to next '<' or '{'
      let nextStop = i + 1;
      while (nextStop < text.length && text[nextStop] !== '<' && text[nextStop] !== '{') nextStop++;
      pushText(text.slice(i, nextStop), i);
      i = nextStop;
    } else {
      // JS / expression mode
      const ch = text[i];
      if (text.startsWith('//', i)) {
        const nl = text.indexOf('\n', i + 2);
        i = nl === -1 ? text.length : nl + 1;
        continue;
      }
      if (text.startsWith('/*', i)) {
        const end = text.indexOf('*/', i + 2);
        i = end === -1 ? text.length : end + 2;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        const q = ch;
        const start = i;
        i++;
        while (i < text.length && !(text[i] === q && text[i - 1] !== '\\')) i++;
        const rawLit = text.slice(start + 1, i);
        const lit = q === '`' ? rawLit.replace(/\$\{[^}]*\}/g, '{expr}') : rawLit;
        i++;
        // Top-level / JS-scope Japanese UI string literals (e.g. const SCOPES = [{ label: "アプリ全体（app）" }]).
        if (stack.length === 1 && JP_CHAR_RE.test(lit)) {
          jsUiStrings.push({ text: decodeEntities(lit), line: lineOf(start) });
        }
        // If inside a JSX element's expression child (stack.length > 1), capture UI string literals (Japanese, emoji, arrow, remaining-count button text).
        if (stack.length > 1 && (/[\u3040-\u30ff\u3400-\u9fff]|(?:→|↗|->)$|\b(?:remaining|left)\s*[)）]/i.test(lit) || EMOJI_RE.test(lit))) {
          const before = text.slice(Math.max(0, start - 24), start);
          if (!/(?:===|!==|==|!=|\bcase\s+|get\(|querySelector\(|(?:^|[{,])\s*[A-Za-z_$][\w$]*\s*:)$/.test(before.trimEnd())) {
            const activeExpr = curExpr();
            let exprMeta = null;
            if (activeExpr && activeExpr.owner === top()) {
              let isAltBranch = false;
              if (activeExpr.hasBranchItem) {
                const between = text.slice(activeExpr.lastItemEnd, start);
                isAltBranch = /(?:\?|:|\|\||\?\?)/.test(between);
              }
              exprMeta = { exprId: activeExpr.id, isAltBranch };
              activeExpr.hasBranchItem = true;
              activeExpr.lastItemEnd = i;
            }
            pushText(lit, start, exprMeta);
          }
        }
        continue;
      }
      if (ch === '{') {
        braceDepth++;
        i++;
        continue;
      }
      if (ch === '}') {
        if (exprStack.length > 0 && exprStack[exprStack.length - 1].baseDepth === braceDepth) {
          exprStack.pop();
        }
        if (braceDepth > 0) braceDepth--;
        i++;
        continue;
      }
      // Track .map(...) inside JSX container expressions so KPI grid maps are detected.
      if (stack.length > 1 && text.startsWith('.map(', i)) {
        const before = text.slice(Math.max(0, i - 40), i + 5);
        top().mapExpr = ((top().mapExpr || '') + ' ' + before).trim();
      }
      if (ch === '<') {
        const parsed = tryReadTag(i);
        if (parsed && parsed.kind === 'open') {
          const activeExpr = curExpr();
          let exprId;
          let isAltBranch = false;
          if (activeExpr && activeExpr.owner === top()) {
            exprId = activeExpr.id;
            if (activeExpr.hasBranchItem) {
              const between = text.slice(activeExpr.lastItemEnd, i);
              isAltBranch = /(?:\?|:|\|\||\?\?)/.test(between);
            }
            activeExpr.hasBranchItem = true;
            if (parsed.selfClosing) activeExpr.lastItemEnd = parsed.next;
          }
          const el = {
            type: 'element',
            tag: parsed.tag,
            rawTag: parsed.rawTag,
            attrs: parsed.attrs,
            selfClosing: parsed.selfClosing,
            children: [],
            parent: top(),
            line: lineOf(i),
            entryBraceDepth: braceDepth,
            ...(exprId !== undefined ? { exprId, isAltBranch } : {}),
          };
          top().children.push(el);
          if (!parsed.selfClosing) stack.push(el);
          i = parsed.next;
          continue;
        }
      }
      i++;
    }
  }

  return { root, styles, jsUiStrings };
}

const JP_CHAR_RE = /[\u3040-\u30ff\u3400-\u9fff]/;
const TW_GRID_3_4_RE = /(?:^|:)grid-cols-(?:[3-9]|1[0-2])$/;
const TW_SIDE_STRIPE_RE = /(?:^|:)!?border-(?:l|r|s|e)-(?:[2-9]|\d{2,}|\[(?:[2-9](?:\.\d+)?|\d{2,}(?:\.\d+)?)px\]|\[0\.(?:1[2-9]|[2-9]\d*)rem\])$|(?:^|:)!?\[border-(?:left|right|inline-start|inline-end):(?:[2-9]|\d{2,})px_[^\]]+\]$/;
const TW_FULL_BORDER_RE = /^(?:[a-z0-9-]+:)?(?:border|border-[248]|border-\[1px\]|ring-1)$/;
const TW_ROUNDED_MAP = {
  'rounded-none': 0,
  'rounded-sm': 2,
  rounded: 4,
  'rounded-md': 6,
  'rounded-lg': 8,
  'rounded-xl': 12,
  'rounded-2xl': 16,
  'rounded-3xl': 24,
};
const TW_PAD_MAP = {
  'p-0': 0, 'p-0.5': 2, 'p-1': 4, 'p-1.5': 6, 'p-2': 8, 'p-2.5': 10,
  'p-3': 12, 'p-3.5': 14, 'p-4': 16, 'p-5': 20, 'p-6': 24, 'p-7': 28, 'p-8': 32,
};
const TW_NAMED_GLOW_SHADOW_RE = /(?:^|:)shadow-(?:indigo|purple|violet|fuchsia|pink|rose|blue|sky|cyan|teal|emerald|green|lime|amber|yellow|orange|red)-\d{2,3}(?:\/\d+)?$/;
const TW_ARBITRARY_SHADOW_RE = /(?:^|:)(?:drop-)?shadow-\[([^\]]+)\](?:\/\d+)?$/;
const TW_GRADIENT_BG_RE = /(?:^|:)-?bg-(?:gradient-to-(?:r|l|t|b|tr|tl|br|bl)|linear-to-(?:r|l|t|b|tr|tl|br|bl)|linear-(?:\d+|\[[^\]]+\])|radial(?:-\[[^\]]+\])?|conic(?:-\[[^\]]+\])?)(?:\/[a-z0-9-]+)?$/;
const TW_ARBITRARY_GRADIENT_RE = /(?:^|:)(?:bg-\[|\[background(?:-image)?:)(?:repeating-)?(?:linear|radial|conic)-gradient\(([^\]]+)\)\]$/i;
const TW_GRADIENT_STOP_RE = /(?:^|:)(?:from|via|to)-/;
const TW_VIVID_STOP_RE = /(?:^|:)(?:from|via|to)-(?:indigo|purple|violet|fuchsia|pink|rose|blue|sky|cyan|teal|emerald|green|lime|amber|yellow|orange|red)-/;
const TW_ARBITRARY_STOP_RE = /(?:^|:)(?:from|via|to)-\[([^\]]+)\](?:\/\d+)?$/;
const TW_HEAVY_WEIGHT_RE = /(?:^|:)font-(?:bold|extrabold|black|\[[789]00\])$/;
const TW_TINY_TEXT_RE = /(?:^|:)text-(?:\[(?:[1-9]|1[01])(?:\.\d+)?px\]|\[0\.(?:[1-6]\d*|7[0-4]*)rem\]|2xs|xxs)$/;
const TW_ARBITRARY_HEX_RE = /(?:^|:)(?:bg|text|border|ring|fill|stroke|from|via|to|outline|shadow)-\[(#[0-9a-fA-F]{3,8})\](?:\/\d+)?/g;
const TW_ARBITRARY_PX_RE = /(?:^|:)(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y|w|h|min-w|min-h|max-w|max-h|top|right|bottom|left|inset)-\[(\d+)px\]/g;
const TW_HOVER_SCALE_RE = /(?:^|:)(?:(?:group|peer)-hover(?:\/[\w-]+)?|hover):scale-(?!100(?:$|\/))[\w[\]./-]+/;
const TW_GROUP_RE = /(?:^|:)group(?:\/[\w-]+)?$/;
const TW_TRANSITION_RE = /(?:^|:)transition(?:-(?:all|transform))?$/;
const TW_SKELETON_OR_LIVE_RE = /skeleton|shimmer|loading|spinner|pulse-dot|live-dot|status-dot/i;

function isVividTwStop(clsToken) {
  if (TW_VIVID_STOP_RE.test(clsToken)) return true;
  const m = TW_ARBITRARY_STOP_RE.exec(clsToken);
  if (!m) return false;
  const cols = colorsIn(m[1].replace(/_/g, ' '));
  return cols.some((c) => chroma(c) >= 18);
}

function isTwGlowShadow(clsToken) {
  if (TW_NAMED_GLOW_SHADOW_RE.test(clsToken)) return true;
  const m = TW_ARBITRARY_SHADOW_RE.exec(clsToken);
  if (!m) return false;
  const raw = m[1].replace(/_/g, ' ').trim();
  // Pure arbitrary shadow color token: shadow-[#7D4AEA] or shadow-[#7D4AEA]/40
  const directColor = parseColor(raw);
  if (directColor) return chroma(directColor) >= 25;
  for (const layer of splitTopLevel(raw, ',')) {
    if (/\binset\b/i.test(layer)) continue;
    const vivid = colorsIn(layer).find((c) => chroma(c) >= 25);
    if (!vivid) continue;
    const lengths = layer
      .replace(/#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)/g, ' ')
      .match(/(?:^|\s)-?[\d.]+(?:px|rem|em)?(?=\s|$)/g);
    if (!lengths || lengths.length < 3) continue;
    const [x, y, blur] = lengths.map((n) => toPx(n.trim()) ?? NaN);
    if (x === 0 && y === 0 && blur >= 8) return true;
  }
  return false;
}

function twRadiusPx(classes) {
  for (const raw of classes) {
    const c = raw.split(':').pop();
    if (c in TW_ROUNDED_MAP) return TW_ROUNDED_MAP[c];
    const m = /^rounded-\[(\d+(?:\.\d+)?)px\]$/.exec(c);
    if (m) return parseFloat(m[1]);
  }
  return null;
}

function twPaddingPx(classes) {
  for (const raw of classes) {
    const c = raw.split(':').pop();
    if (c in TW_PAD_MAP) return TW_PAD_MAP[c];
    const m = /^p-\[(\d+(?:\.\d+)?)px\]$/.exec(c);
    if (m) return parseFloat(m[1]);
  }
  return null;
}

const NON_CARD_TAGS = new Set([
  '#root', 'fragment', 'html', 'body', 'main', 'header', 'footer', 'nav',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'button', 'a', 'link', 'navlink', 'input', 'select', 'textarea', 'label', 'option',
  'span', 'badge', 'code', 'pre', 'svg', 'path', 'img', 'i', 'dialog', 'ul', 'ol', 'dl', 'dt', 'dd',
]);

function isTailwindCardBox(el) {
  if (el.type !== 'element' || NON_CARD_TAGS.has(el.tag)) return false;
  if (el.rawTag && /^(?:Card|StatCard|KpiCard|MetricCard|SummaryCard)$/.test(el.rawTag)) return true;
  const cls = classList(el);
  if (cls.some((c) => /table-wrap|key-scroll|copilot-table/.test(c))) return false;
  if (elementChildren(el).length === 1 && elementChildren(el)[0].tag === 'table') return false;
  const hasBorder = cls.some((c) => TW_FULL_BORDER_RE.test(c));
  const hasShape = cls.some((c) => /(?:^|:)(?:rounded|shadow|bg-)/.test(c));
  if (hasBorder && hasShape) return true;
  for (const c of cls) {
    if (c.includes('__')) continue;
    if (BOX_NAME_RE.test(c.split('--')[0])) return true;
  }
  return false;
}

function checkTailwindComponentSlop(dom) {
  const nestedReported = new Set();

  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || el.tag === '#root' || insideDemo(el)) continue;
    const cls = classList(el);
    const rawCls = el.attrs.class || '';
    const elTagLabel = `<${el.rawTag || el.tag}${rawCls ? ` class="${rawCls.slice(0, 64)}"` : ''}>`;

    // 1. KPI card grid (grid-cols-3 / grid-cols-4 with 3-4 metric cards or mapped KPI cards)
    if (cls.some((c) => TW_GRID_3_4_RE.test(c))) {
      const kids = elementChildren(el).filter((k) => !['script', 'style', 'template'].includes(k.tag));
      const isFormGrid = kids.length > 0 && kids.every((k) =>
        ['label', 'input', 'select', 'textarea'].includes(k.tag)
        || walkSome(k, (n) => n.type === 'element' && ['input', 'select', 'textarea'].includes(n.tag)));
      if (!isFormGrid) {
        const cardKids = kids.filter((k) =>
          isTailwindCardBox(k)
          || KPI_NAME_RE.test(`${k.rawTag || ''} ${k.attrs.class || ''}`));
        const mappedKpi = Boolean(el.mapExpr) && (
          cardKids.length >= 1
          || /\b(?:kpis?|stats?|metrics?|summaries|summaryCards|overview)\b/i.test(el.mapExpr)
        );
        if ((cardKids.length >= 3 && cardKids.length <= 16) || mappedKpi) {
          report('kpi-card-grid', 'FAIL', el.line, '3+ summary metric cards sit in a multi-column grid; move counts into tab labels or a <= 5-cell 1px B10 summary strip.', elTagLabel);
        }
      }
    }

    // 2. Side stripe border (border-l-2 / border-l-4 / border-l-[2..8px])
    const stripeCls = cls.find((c) => TW_SIDE_STRIPE_RE.test(c) && !/(?:^|:)focus(?:-visible|-within)?:/.test(c));
    if (stripeCls && el.tag !== 'blockquote' && !closest(el, (n) => n.tag === 'blockquote')) {
      const is2pxNavIndicator = /(?:^|:)!?border-(?:l|s)-(?:2|\[2px\])$/.test(stripeCls)
        && (el.attrs.role === 'tab' || 'aria-current' in el.attrs || 'aria-selected' in el.attrs || closest(el, (n) => n.tag === 'nav' || n.attrs.role === 'tablist'))
        && !isTailwindCardBox(el)
        && !(cls.some((c) => /(?:^|:)rounded(?:$|-(?!none$))/.test(c)) && cls.some((c) => /(?:^|:)bg-(?!transparent$)/.test(c)));
      if (!is2pxNavIndicator) {
        report('side-stripe-border', 'FAIL', el.line, `Tailwind side stripe "${stripeCls}" draws an accent bar; show status with a badge or text color.`, elTagLabel);
      }
    }

    // 3. Nested boxed cards & nested radius mismatch (inner > max(4, outer - padding))
    if (isTailwindCardBox(el)) {
      const outerR = twRadiusPx(cls);
      const outerP = twPaddingPx(cls) ?? 16;
      const directBoxKids = [];
      const collectChildCards = (parent, depth) => {
        for (const c of elementChildren(parent)) {
          if (insideDemo(c)) continue;
          if (isTailwindCardBox(c)) {
            directBoxKids.push({ el: c, depth });
          } else if (depth < 2) {
            collectChildCards(c, depth + 1);
          }
        }
      };
      collectChildCards(el, 1);

      if (directBoxKids.length > 0 && !nestedReported.has(el)) {
        const firstInner = directBoxKids[0].el;
        const innerR = twRadiusPx(classList(firstInner));
        const maxAllowedInner = outerR !== null ? Math.max(4, outerR - outerP) : null;
        const radiusMismatch = outerR !== null && innerR !== null && innerR > maxAllowedInner;
        nestedReported.add(el);
        nestedReported.add(firstInner);
        const detail = radiusMismatch
          ? ` (inner radius ${innerR}px > max(4, ${outerR}px - ${outerP}px) = ${maxAllowedInner}px)`
          : '';
        report('nested-boxed-cards', 'FAIL', el.line, `Bordered card wraps bordered child card(s)${detail}; remove inner card borders and separate sections with 1px border-t rules.`, elTagLabel);
      }
    }

    // 4. Gradient text, decorative gradient (including arbitrary hex stops/gradients), colored glow shadow
    if (cls.some((c) => /(?:^|:)bg-clip-text$/.test(c)) && cls.some((c) => /(?:^|:)text-transparent$/.test(c))) {
      report('gradient-text', 'FAIL', el.line, 'Tailwind bg-clip-text text-transparent gradient text; use solid --ui-ink or --brand-heading.', elTagLabel);
    }
    const arbGradCls = cls.find((c) => TW_ARBITRARY_GRADIENT_RE.test(c));
    const vividStops = cls.filter(isVividTwStop);
    const hasGradDir = cls.some((c) => TW_GRADIENT_BG_RE.test(c));
    const hasMultiStopsWithVivid = vividStops.length >= 1 && cls.filter((c) => TW_GRADIENT_STOP_RE.test(c)).length >= 2;
    if (hasGradDir || arbGradCls || hasMultiStopsWithVivid) {
      const inChart = closest(el, (n) => n.tag === 'svg' || 'data-chart' in n.attrs || CHART_SELECTOR_RE.test(`${n.rawTag || ''} ${n.attrs.class || ''}`));
      const arbVivid = arbGradCls
        ? colorsIn(arbGradCls.replace(/_/g, ' ')).filter((c) => chroma(c) >= 18).length >= 2
        : false;
      const hasVivid = vividStops.length > 0 || arbVivid;
      const isSkeleton = closest(el, (n) => TW_SKELETON_OR_LIVE_RE.test(`${n.rawTag || ''} ${n.attrs.class || ''}`)) && !hasVivid;
      if (!inChart && !isSkeleton && (!arbGradCls || arbVivid || hasGradDir || hasMultiStopsWithVivid)) {
        const stopDetail = vividStops.length > 0 ? ` (${vividStops.slice(0, 3).join(' ')})` : arbGradCls ? ` (${arbGradCls})` : '';
        report('decorative-gradient', 'FAIL', el.line, `Tailwind gradient background${stopDetail} outside chart/skeleton; use a flat --ui-* surface.`, elTagLabel);
      }
    }
    const glowCls = cls.find(isTwGlowShadow);
    if (glowCls) {
      report('glow-shadow', 'FAIL', el.line, `Colored glow shadow "${glowCls}"; use neutral --ui-shadow-* or a 1px border.`, elTagLabel);
    }

    // 5. Heavy Japanese heading (font-bold / font-extrabold / font-black on h1-h3 with Japanese text)
    if ((/^h[1-3]$/.test(el.tag) || el.tag === 'cardtitle') && cls.some((c) => TW_HEAVY_WEIGHT_RE.test(c))) {
      const t = squash(uiTextOf(el));
      if (JP_CHAR_RE.test(t)) {
        report('heavy-jp-heading', 'FAIL', el.line, 'Japanese heading uses font-bold (700+); cap Japanese headings at font-semibold (600) so kanji strokes do not merge.', `${elTagLabel} ${t}`);
      }
    }

    // 6. Tiny Japanese text (text-[10px] / text-[11px] with Japanese text)
    const tinyCls = cls.find((c) => TW_TINY_TEXT_RE.test(c));
    if (tinyCls) {
      const t = squash(uiTextOf(el));
      if (JP_CHAR_RE.test(t)) {
        report('tiny-jp-text', 'FAIL', el.line, `Tailwind "${tinyCls}" is below the 12px floor for Japanese UI text; use text-xs (12px) or var(--ui-text-xs).`, `${elTagLabel} ${t}`);
      }
    }

    // 7. Arbitrary hardcoded hex colors & off-grid odd pixel spacing outside tokens (WARN)
    if (!isAllowedSvg(el) && !closest(el, isAllowedSvg)) {
      TW_ARBITRARY_HEX_RE.lastIndex = 0;
      let hm;
      while ((hm = TW_ARBITRARY_HEX_RE.exec(rawCls))) {
        const hexVal = hm[1];
        const parsed = parseColor(hexVal);
        const isRootBg = hm[0].includes('bg-[') && ['main', 'body', 'html', 'div'].includes(el.tag)
          && (el.parent?.tag === '#root' || cls.some((c) => /min-h-screen|app|shell|page/.test(c)));
        if (isRootBg && isCream(parsed)) {
          report('cream-background', 'FAIL', el.line, `Page background uses warm cream ${hexVal}; use var(--ui-bg) cool off-white or white.`, elTagLabel);
        }
        report('hardcoded-hex-outside-tokens', 'WARN', el.line, `Hardcoded hex utility "${hm[0]}" bypasses --ui-* / --brand-* tokens.`, elTagLabel);
      }

      TW_ARBITRARY_PX_RE.lastIndex = 0;
      let pm;
      while ((pm = TW_ARBITRARY_PX_RE.exec(rawCls))) {
        const px = Number(pm[1]);
        if (px > 1 && px % 2 !== 0) {
          report('hardcoded-hex-outside-tokens', 'WARN', el.line, `Off-grid odd pixel utility "${pm[0]}"; align spacing and control heights to --ui-space-* / --density-row-h.`, elTagLabel);
        }
      }
    }

    // 8. Excessive motion (hover:scale-*, split parent group transition-all + child group-hover:scale-*, or non-skeleton animate-pulse)
    const scaleCls = cls.find((c) => TW_HOVER_SCALE_RE.test(c));
    if (scaleCls || cls.includes('animate-bounce')) {
      const splitGroupParent = scaleCls && scaleCls.includes('group-hover')
        ? closest(el.parent, (n) => {
            const pCls = classList(n);
            return pCls.some((c) => TW_GROUP_RE.test(c)) && pCls.some((c) => TW_TRANSITION_RE.test(c));
          })
        : null;
      const splitNote = splitGroupParent ? ' (paired with parent group transition)' : '';
      report('excessive-motion', 'FAIL', el.line, `Decorative motion "${scaleCls || 'animate-bounce'}"${splitNote} on admin UI; remove hover scale/bounce transitions.`, elTagLabel);
    } else if (cls.some((c) => /(?:^|:)animate-pulse$/.test(c))) {
      const allowedPulse = el.attrs['aria-busy'] === 'true'
        || closest(el, (n) => n.attrs['aria-busy'] === 'true' || TW_SKELETON_OR_LIVE_RE.test(`${n.rawTag || ''} ${n.attrs.class || ''}`));
      if (!allowedPulse) {
        report('excessive-motion', 'FAIL', el.line, 'animate-pulse used outside a loading skeleton or live status dot; remove continuous pulsing.', elTagLabel);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// File / Directory Check Runner & Main
// ---------------------------------------------------------------------------

function checkSingleSource(sourceText, ext, filePath = '') {
  findings.length = 0;
  const lineOf = makeLineIndex(sourceText);
  if (CSS_EXTS.has(ext)) {
    const styles = collectCssStyles(sourceText, lineOf);
    checkTinyText(styles);
    checkCream(styles);
    checkSideStripe(styles);
    checkHeavyWeight(styles);
    checkGradientText(styles);
    checkDecorativeGradient(styles);
    checkGlowShadow(styles);
    return findings.map((f) => ({ ...f }));
  }
  const isComponent = COMPONENT_EXTS.has(ext);
  const isTestFile = /\.(?:test|spec)\.[A-Za-z]+$/i.test(filePath);
  const dom = isComponent ? parseComponent(sourceText, ext, lineOf) : parseHtml(sourceText, lineOf);
  const styles = collectStyles(dom, lineOf);

  checkTinyText(styles);
  checkCream(styles);
  checkSideStripe(styles);
  checkNestedBoxes(dom, styles);
  checkKpiGrid(dom, styles);
  checkRedundantCaption(dom);
  checkJargon(dom, { scanJsStrings: !isTestFile });
  checkHeavyWeight(styles);
  checkHandDrawnSvg(dom);
  checkInlineMetricDump(dom);
  checkOverloadedMetaBar(dom);
  checkBadgeFlood(dom);
  checkHiddenDisabledReason(dom);
  checkMisalignedTableAction(dom);
  checkVerboseButton(dom);
  checkTutorialCopy(dom);
  checkInvisibleGhostButton(dom);
  checkTwoLineTableCell(dom);
  checkHeadingCaptionHabit(dom);
  checkGradientText(styles);
  checkDecorativeGradient(styles);
  checkGlowShadow(styles);
  checkEmojiInUi(dom);
  checkArrowSuffix(dom);
  checkPlaceholderName(dom);

  // Run Tailwind/JSX rules on components AND on HTML files that use Tailwind utilities.
  if (isComponent || /(?:grid-cols-[34]|border-[lrse]-(?:[2-9]|\d{2,}|\[)|\[border-(?:left|right|inline-start|inline-end):|bg-clip-text|bg-gradient-to-|bg-linear-|linear-gradient\(|shadow-\[|(?:group-|peer-)?hover:scale-|animate-(?:pulse|bounce)|font-(?:bold|extrabold|black)|text-\[1[01]px\]|\[#[0-9a-fA-F]{3,8}\])/.test(sourceText)) {
    // Deduplicate same rule + line if CSS check already fired on the exact line.
    const existingKeys = new Set(findings.map((f) => `${f.rule}:${f.line}`));
    const beforeLen = findings.length;
    checkTailwindComponentSlop(dom);
    for (let idx = findings.length - 1; idx >= beforeLen; idx--) {
      const key = `${findings[idx].rule}:${findings[idx].line}`;
      if (existingKeys.has(key)) findings.splice(idx, 1);
      else existingKeys.add(key);
    }
  }

  return findings.map((f) => ({ ...f }));
}

const IMPORT_TRAVERSE_EXTS = ['.tsx', '.jsx', '.astro', '.vue', '.ts', '.js', '.mjs', '.css'];

function hasSkippedSegment(filePath, stopDir) {
  const rel = stopDir && filePath.startsWith(stopDir + '/')
    ? filePath.slice(stopDir.length + 1)
    : filePath;
  return rel.split('/').some((seg) => SKIP_SCAN_DIRS.has(seg));
}

function stripJsCommentsForImports(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(?:^|[^:\\])\/\/.*$/gm, ' ');
}

function parseLocalImportSpecifiers(src) {
  const cleaned = stripJsCommentsForImports(src);
  const specs = new Set();
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,$]+\s+from\s+)['"]([^'"]+)['"]/g,
    /\bimport\s+['"]([^'"]+)['"]/g,
    /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
    /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(cleaned))) {
      const spec = m[1].trim();
      if (spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('@/') || spec.startsWith('~/')) {
        specs.add(spec);
      }
    }
  }
  return [...specs];
}

function findProjectAncestors(startDir) {
  const ancestors = [];
  let dir = resolve(startDir);
  let projectRoot = null;
  for (let depth = 0; depth < 12; depth++) {
    ancestors.push(dir);
    if (
      existsSync(join(dir, 'tsconfig.json'))
      || existsSync(join(dir, 'jsconfig.json'))
      || existsSync(join(dir, 'package.json'))
      || existsSync(join(dir, '.git'))
    ) {
      projectRoot = dir;
      break;
    }
    const parent = dirname(dir);
    if (parent === dir || parent === '/' || parent === '/tmp' || parent === '/private/tmp') break;
    dir = parent;
  }
  return { projectRoot, ancestors: projectRoot ? [projectRoot] : ancestors };
}

function loadTsConfigPathAliases(projectRoot) {
  if (!projectRoot) return [];
  for (const cfgName of ['tsconfig.json', 'jsconfig.json']) {
    const cfgPath = join(projectRoot, cfgName);
    if (!existsSync(cfgPath)) continue;
    try {
      const raw = readFileSync(cfgPath, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
        .replace(/,\s*([}\]])/g, '$1');
      const parsed = JSON.parse(raw);
      const baseUrl = resolve(projectRoot, parsed?.compilerOptions?.baseUrl || '.');
      const paths = parsed?.compilerOptions?.paths || {};
      const out = [];
      for (const [pattern, targets] of Object.entries(paths)) {
        if (!pattern.endsWith('/*') || !Array.isArray(targets)) continue;
        const prefix = pattern.slice(0, -1); // e.g. "@/" or "~/"
        for (const t of targets) {
          if (typeof t === 'string') out.push({ prefix, dir: resolve(baseUrl, t.replace(/\/\*$/, '')) });
        }
      }
      return out;
    } catch {
      return [];
    }
  }
  return [];
}

function resolveImportCandidate(baseCandidate) {
  const tryFile = (p) => {
    try {
      return existsSync(p) && statSync(p).isFile() ? p : null;
    } catch {
      return null;
    }
  };
  const direct = tryFile(baseCandidate);
  if (direct && IMPORT_TRAVERSE_EXTS.includes(extname(direct).toLowerCase())) return direct;
  if (/\.(?:mjs|js|jsx)$/i.test(baseCandidate)) {
    const stem = baseCandidate.replace(/\.(?:mjs|js|jsx)$/i, '');
    for (const ext of ['.tsx', '.ts', '.jsx', '.js']) {
      const hit = tryFile(stem + ext);
      if (hit) return hit;
    }
  }
  for (const ext of IMPORT_TRAVERSE_EXTS) {
    const hit = tryFile(baseCandidate + ext);
    if (hit) return hit;
  }
  for (const ext of IMPORT_TRAVERSE_EXTS) {
    const hit = tryFile(join(baseCandidate, `index${ext}`));
    if (hit) return hit;
  }
  return null;
}

function resolveLocalImport(spec, fromFile, aliasCache) {
  const fromDir = dirname(fromFile);
  if (spec.startsWith('./') || spec.startsWith('../')) {
    const resolved = resolveImportCandidate(resolve(fromDir, spec));
    if (resolved && !hasSkippedSegment(resolved, null)) return resolved;
    return null;
  }
  if (spec.startsWith('@/') || spec.startsWith('~/')) {
    const rest = spec.slice(2);
    if (!aliasCache.has(fromDir)) {
      const info = findProjectAncestors(fromDir);
      aliasCache.set(fromDir, { ...info, aliases: loadTsConfigPathAliases(info.projectRoot) });
    }
    const { projectRoot, ancestors, aliases } = aliasCache.get(fromDir);
    for (const al of aliases) {
      if (spec.startsWith(al.prefix)) {
        const hit = resolveImportCandidate(resolve(al.dir, spec.slice(al.prefix.length)));
        if (hit && !hasSkippedSegment(hit, projectRoot)) return hit;
      }
    }
    for (const anc of ancestors) {
      for (const candidateBase of [join(anc, 'src', rest), join(anc, rest)]) {
        const hit = resolveImportCandidate(candidateBase);
        if (hit && !hasSkippedSegment(hit, anc)) return hit;
      }
    }
  }
  return null;
}

function expandFollowedImports(seedFiles) {
  const queue = [...seedFiles];
  const visited = new Set(seedFiles);
  const uiFiles = new Set(seedFiles.filter((f) => ALL_UI_EXTS.has(extname(f).toLowerCase())));
  const aliasCache = new Map();

  while (queue.length > 0) {
    const current = queue.shift();
    const ext = extname(current).toLowerCase();
    if (ext === '.html' || ext === '.htm') continue;
    let src;
    try {
      src = readFileSync(current, 'utf8');
    } catch {
      continue;
    }
    for (const spec of parseLocalImportSpecifiers(src)) {
      const target = resolveLocalImport(spec, current, aliasCache);
      if (!target || visited.has(target)) continue;
      visited.add(target);
      queue.push(target);
      if (ALL_UI_EXTS.has(extname(target).toLowerCase())) {
        uiFiles.add(target);
      }
    }
  }

  return [...uiFiles].sort();
}

function collectTargetFiles(targetPath, { followImports = false } = {}) {
  const full = resolve(targetPath);
  if (!existsSync(full)) throw new Error(`Cannot read ${full}: file or directory does not exist`);
  const st = statSync(full);
  if (st.isFile()) {
    const seeds = [full];
    if (followImports && /^page\.(?:tsx|jsx)$/i.test(basename(full))) {
      for (const sibName of ['layout.tsx', 'layout.jsx']) {
        const sibPath = join(dirname(full), sibName);
        if (existsSync(sibPath) && statSync(sibPath).isFile()) seeds.push(sibPath);
      }
    }
    const files = followImports ? expandFollowedImports(seeds) : [full];
    return { isDir: false, root: full, files };
  }
  const files = [];
  const walkDir = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_SCAN_DIRS.has(ent.name)) continue;
      const p = join(dir, ent.name);
      if (ent.isDirectory()) walkDir(p);
      else if (ent.isFile() && ALL_UI_EXTS.has(extname(ent.name).toLowerCase())) files.push(p);
    }
  };
  walkDir(full);
  files.sort();
  if (files.length === 0) throw new Error(`No .html/.tsx/.jsx/.astro/.vue/.css files found in ${full}`);
  return { isDir: true, root: full, files: followImports ? expandFollowedImports(files) : files };
}

async function main() {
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
  if (!opts.file) {
    console.error(USAGE);
    process.exit(2);
  }

  const isUrl = /^https?:\/\//i.test(opts.file) || /^[a-z][a-z0-9+.-]*:\/\//i.test(opts.file);
  const allFindings = [];
  let displayTarget = opts.file;
  let isDir = false;
  let renderInfo = null;

  if (isUrl) {
    if (!opts.render) {
      console.error('Checking a live URL directly requires --render (or snapshot it first with snapshot-url.mjs).');
      process.exit(2);
    }
  } else {
    let collected;
    try {
      collected = collectTargetFiles(opts.file, { followImports: opts.followImports });
    } catch (err) {
      console.error(err.message);
      process.exit(2);
    }
    displayTarget = collected.root;
    isDir = collected.isDir;
    const includeFileLoc = isDir || collected.files.length > 1;

    for (const fPath of collected.files) {
      let src;
      try {
        src = readFileSync(fPath, 'utf8');
      } catch (err) {
        console.error(`Cannot read ${fPath}: ${err.message}`);
        process.exit(2);
      }
      const ext = extname(fPath).toLowerCase();
      const fileFindings = checkSingleSource(src, ext, fPath);
      for (const item of fileFindings) {
        allFindings.push(includeFileLoc ? { ...item, file: fPath } : item);
      }
    }

    if (opts.render) {
      if (isDir || !['.html', '.htm'].includes(extname(displayTarget).toLowerCase())) {
        console.error('--render requires a single .html file or an http(s):// URL.');
        process.exit(2);
      }
    }
  }

  if (opts.render) {
    const scriptDir = dirname(fileURLToPath(import.meta.url));
    const renderModUrl = pathToFileURL(join(scriptDir, 'render-check.mjs')).href;
    const { runRenderCheck } = await import(renderModUrl);
    try {
      renderInfo = await runRenderCheck({
        target: isUrl ? opts.file : displayTarget,
        states: opts.states,
        view: null,
        contactSheet: opts.contactSheet,
        slicesDir: opts.slicesDir,
        settleMs: opts.settleMs,
        wait: opts.settleMs,
        allow: opts.allow,
        allowPrivate: false,
      });
      for (const rf of renderInfo.findings) {
        allFindings.push({
          rule: rf.rule,
          severity: rf.severity,
          line: rf.line || 1,
          state: rf.state,
          message: rf.message,
          excerpt: rf.excerpt,
        });
      }
    } catch (err) {
      console.error(err.message);
      process.exit(err.exitCode || 2);
    }
  }

  for (const f of allFindings) if (opts.allow.has(f.rule)) f.severity = 'WAIV';
  const ORDER = { FAIL: 0, WARN: 1, WAIV: 2 };
  allFindings.sort((a, b) => (a.severity === b.severity ? (a.line - b.line) : ORDER[a.severity] - ORDER[b.severity]));
  const fail = allFindings.filter((f) => f.severity === 'FAIL').length;
  const warn = allFindings.filter((f) => f.severity === 'WARN').length;
  const waived = allFindings.filter((f) => f.severity === 'WAIV').length;

  if (opts.json) {
    const payload = {
      file: displayTarget,
      summary: { fail, warn, waived },
      allow: [...opts.allow],
      ...(renderInfo ? { render: { states: renderInfo.states, contactSheet: renderInfo.contactSheet } } : {}),
      findings: allFindings,
    };
    console.log(JSON.stringify(payload, null, 2));
  } else {
    for (const f of allFindings) {
      const loc = f.file ? `${f.file}:${f.line}` : `line ${f.line}`;
      console.log(`${f.severity.padEnd(4)} ${f.rule} (${loc}): ${f.message}`);
      if (f.excerpt) console.log(`     ${f.excerpt}`);
    }
    if (renderInfo?.contactSheet) {
      console.log(`Contact sheet: ${renderInfo.contactSheet}`);
    }
    console.log(`\n${displayTarget}\nFAIL ${fail} / WARN ${warn}${waived ? ` / WAIV ${waived}` : ''}`);
  }
  process.exit(fail > 0 ? 1 : 0);
}

await main();
