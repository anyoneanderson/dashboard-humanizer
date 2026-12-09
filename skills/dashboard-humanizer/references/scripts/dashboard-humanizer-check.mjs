#!/usr/bin/env node
// dashboard-humanizer-check.mjs
// Static checker for single-file HTML dashboard mocks.
// Usage: node dashboard-humanizer-check.mjs [--json] [--allow <rule-id[,rule-id]>] <html-file>
// Exit codes: 0 = no FAIL, 1 = at least one FAIL, 2 = usage or read error.
// Uses Node.js standard modules only.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const USAGE = `Usage: node dashboard-humanizer-check.mjs [--json] [--allow <rule-id[,rule-id]>] <html-file>

Options:
  --json                Print findings as JSON.
  --allow <rule-ids>    Waive the listed rule IDs (comma-separated, repeatable).
                        Waived findings print as WAIV and do not count toward FAIL,
                        so the exit code is 0 when no other FAIL remains. Use only
                        when the user explicitly asked for the flagged pattern
                        (for example --allow kpi-card-grid,cream-background).
  -h, --help            Show this help.`;

function parseArgs(argv) {
  const opts = { json: false, file: null, allow: new Set() };
  const addAllow = (value) => {
    if (!value || value.startsWith('-')) throw new Error('--allow needs a rule ID list.');
    for (const id of value.split(',')) if (id.trim()) opts.allow.add(id.trim());
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '--allow') addAllow(argv[++i]);
    else if (arg.startsWith('--allow=')) addAllow(arg.slice('--allow='.length));
    else if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
    else if (opts.file) throw new Error('Only one HTML file can be checked at a time.');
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
    const [r, g, b] = NAMED_COLORS[t];
    return { r, g, b, a: 1 };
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
            const c = colorsIn(layer)[0];
            if (!c || chroma(c) >= 24) {
              report('side-stripe-border', 'FAIL', d.line, 'Inset box-shadow draws a colored side stripe.', `${r.selector} { box-shadow: ${d.value} }`);
            }
          }
        }
      }
    }
    for (const [side, info] of Object.entries(longhand)) {
      const raw = info.parts.shorthand ?? '';
      const value = styles.resolveVars([raw, info.parts.width ?? '', info.parts.style ?? '', info.parts.color ?? ''].join(' '));
      if (/\bnone\b|\bhidden\b/.test(value) && !info.parts.width) continue;
      const widths = (value.match(/(^|\s)[\d.]+(px|rem|em)\b|\b(thin|medium|thick)\b/g) || []).map((w) => {
        w = w.trim();
        if (w === 'thin') return 1;
        if (w === 'medium') return 3;
        if (w === 'thick') return 5;
        return toPx(w) ?? 0;
      });
      const width = widths.length ? Math.max(...widths) : 0;
      if (width < 2) continue;
      const c = colorsIn(value).find((col) => col.token.toLowerCase() !== 'solid');
      const unresolved = /var\(|currentcolor/i.test(value);
      if (c && chroma(c) < 24 && c.a >= 0.5) {
        report('side-stripe-border', 'WARN', info.line, `${width}px neutral border-${side}; keep side rules at 1px.`, `${r.selector} { border-${side}: ${raw || value} }`);
      } else if ((c && c.a > 0) || unresolved || !c) {
        report('side-stripe-border', 'FAIL', info.line, `${width}px colored border-${side} is an accent side stripe.`, `${r.selector} { border-${side}: ${raw || value} }`);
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
function isBoxed(el, boxedClasses) {
  if (el.type !== 'element' || !BOX_TAGS.has(el.tag)) return false;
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
      const path = next.map((n) => `${n.tag}${classList(n).length ? '.' + classList(n)[0] : ''}`).join(' > ');
      report('nested-boxed-cards', 'FAIL', next[0].line, `${next.length} bordered boxes are nested; separate inner parts with 1px rules and spacing.`, path);
    }
    for (const c of el.children) visit(c, next);
  };
  visit(dom.root, []);
}

const KPI_NAME_RE = /kpi|stat|metric|summary|score|figure|card|tile/i;
function checkKpiGrid(dom, styles) {
  const boxedClasses = boxedClassSet(styles);
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || insideDemo(el)) continue;
    if (['ul', 'ol', 'nav', 'table', 'tbody', 'thead', 'tr', 'select', 'menu', 'dl'].includes(el.tag)) continue;
    const kids = elementChildren(el).filter((k) => !['script', 'style', 'template'].includes(k.tag));
    if (kids.length < 3 || kids.length > 5) continue;
    const sig = (k) => `${k.tag}.${classList(k)[0] ?? ''}`;
    if (!kids.every((k) => sig(k) === sig(kids[0]))) continue;
    if (['li', 'tr', 'a', 'button', 'option', 'td', 'th', 'input', 'label', 'span', 'dt', 'dd'].includes(kids[0].tag)) continue;
    const looksKpi = kids.every((k) => {
      const t = squash(textOf(k));
      const hasNumber = /[0-9０-９]/.test(t);
      const named = classList(k).some((c) => KPI_NAME_RE.test(c));
      return hasNumber && t.length <= 90 && (named || isBoxed(k, boxedClasses));
    });
    if (!looksKpi) continue;
    report('kpi-card-grid', 'FAIL', el.line, `${kids.length} equal number cards sit in one grid; fold counts into tab labels or a one-line summary.`, kids.map((k) => squash(textOf(k)).slice(0, 24)).join(' | '));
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
  { re: /モック(確認|用|切り?替え?|操作)|エラー表示プレビュー|(進行|進捗)をシミュレート|シミュレーション(用|ボタン)?|デモ(用|操作)|ダミー(データ)?|再現用|(エラー|状態)を再現/, label: 'demo-only wording' },
];
const JARGON_ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'value'];
function checkJargon(dom) {
  const isExempt = (n) => n.tag === 'pre' || n.attrs.role === 'log' || n.tag === 'script' || n.tag === 'style' || n.tag === 'textarea' || 'data-allow-jargon' in n.attrs || isDemoControls(n) || n.tag === 'title' || n.tag === 'head' || isAllowedSvg(n);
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

// Metric tokens: currency amounts, counts with a Japanese counter, percentages.
const METRIC_RE = /[¥￥][0-9][0-9,]*(?:\.[0-9]+)?|[0-9][0-9,]*\s*(?:件|行|人|社|回)|[+\-−±]?[0-9][0-9.]*\s*%/g;
const distinctMetrics = (text) => new Set((text.match(METRIC_RE) || []).map((m) => m.replace(/\s+/g, ''))).size;
const NO_COPY_ANCESTOR = (n) => n.tag === 'table' || n.tag === 'svg' || CODE_TAGS.has(n.tag) || n.attrs.role === 'log';

function checkInlineMetricDump(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || insideDemo(el)) continue;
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
    if ((el.tag === 'div' || el.tag === 'header') && classList(el).some((c) => /head|title-row/i.test(c))) {
      const kids = elementChildren(el);
      if (!kids.some((k) => /^h[1-3]$/.test(k.tag))) continue;
      for (const span of kids.filter((k) => k.tag === 'span')) {
        const t = squash(uiTextOf(span));
        const hasCount = /[0-9][0-9,]*\s*(?:件|行|人|社|回)/.test(t);
        const hasCurrency = /[¥￥][0-9]|[0-9][0-9,]*\s*円/.test(t);
        if (/[・･·]/.test(t) && hasCount && hasCurrency) {
          report('inline-metric-dump', 'FAIL', span.line, 'Heading row chains a count and a currency total with a middle dot; show the total in its own labeled cell or a table footer.', t);
        } else if ((/[・･·]/.test(t) && HEADING_COMMENTARY_RE.test(t)) || RECENT_COUNT_RE.test(t)) {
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
const TOOLBAR_COUNT_CHAIN_RE = /\d+\s*(?:件|行|名).*[・･·].*\d+\s*(?:件|行|名)/;
const INTERACTIVE_TAGS = new Set(['button', 'a', 'label', 'select', 'option', 'summary']);

// Text buttons without a border read as plain text. Ghost styling is for icon-only buttons.
const GHOST_CLASS_RE = /(?:^|[-_])ghost(?:$|[-_])/i;
function checkInvisibleGhostButton(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || el.tag !== 'button' || insideDemo(el)) continue;
    if (!classList(el).some((c) => GHOST_CLASS_RE.test(c))) continue;
    const t = squash(uiTextOf(el));
    if (t.length > 0) {
      report('invisible-ghost-button', 'FAIL', el.line, 'Borderless ghost buttons look unclickable for text actions; add a 1px border (.btn) and reserve ghost buttons for icon-only controls (.btn--icon).', t);
    }
  }
}

// A second caption line stacked inside a table cell doubles the row height.
const CELL_SUB_RE = /^(?:cell[-_]?sub|sub[-_]?line|row[-_]?sub)$/i;
function checkTwoLineTableCell(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || insideDemo(el)) continue;
    if (!classList(el).some((c) => CELL_SUB_RE.test(c))) continue;
    if (!closest(el.parent, (n) => n.tag === 'td') || !closest(el, (n) => n.tag === 'table')) continue;
    report('two-line-table-cell', 'FAIL', el.line, 'Stacking a second caption line inside a table cell bloats row height; keep 1 row = 1 line and move secondary notes to a column, drawer, or ? tooltip.', squash(uiTextOf(el)) || `<${el.tag} class="${el.attrs.class}">`);
  }
}

const META_BAR_RE = /meta-bar|run-meta|status-strip/i;
function checkOverloadedMetaBar(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || insideDemo(el)) continue;
    if (!classList(el).some((c) => META_BAR_RE.test(c))) continue;
    const items = elementChildren(el).filter((k) => k.tag === 'span' || k.tag === 'div');
    if (items.length >= 5) {
      report('overloaded-meta-bar', 'FAIL', el.line, `${items.length} metadata items are packed into one horizontal bar (limit 4); move the rest into a details list.`, items.map((k) => squash(uiTextOf(k)).slice(0, 20)).join(' | '));
    }
  }
}

// Action buttons only: text, icons, and at most one plain label <span>.
// Buttons that wrap a card or list row (several spans, strong, div, …) are skipped.
const ICON_TAGS = new Set(['i', 'svg', 'img']);
function isActionButton(btn) {
  const isBtnClass = classList(btn).some((c) => /^btn(\b|-|_)/.test(c) || c === 'button');
  const inner = [];
  const collect = (n) => {
    for (const c of n.children) {
      if (c.type !== 'element') continue;
      if (ICON_TAGS.has(c.tag)) continue; // icon subtree is not counted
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
function checkVerboseButton(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || el.tag !== 'button' || insideDemo(el)) continue;
    if (!isActionButton(el)) continue;
    const t = squash(uiTextOf(el));
    const units = buttonVisualUnits(t);
    if (units > MAX_BUTTON_UNITS) {
      report('verbose-action-button', 'FAIL', el.line, `Button label width is ${units} full-width units (limit ${MAX_BUTTON_UNITS}); name the action with a short verb phrase and move the detail next to the button.`, t);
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
    if (node.type !== 'text' || insideDemo(node) || closest(node, NOT_UI_TEXT)) continue;
    const t = squash(node.text);
    const m = EMOJI_RE.exec(t);
    if (m) report('emoji-in-ui', 'FAIL', node.line, `Emoji ${m[0]} in product UI text; use a Lucide icon or plain words.`, t);
  }
}

function checkArrowSuffix(dom) {
  for (const el of walk(dom.root)) {
    if (el.type !== 'element' || (el.tag !== 'button' && el.tag !== 'a') || insideDemo(el)) continue;
    const t = squash(uiTextOf(el));
    if (/(?:→|->|&rarr;)$/.test(t)) {
      report('arrow-suffix', 'FAIL', el.line, 'Link or button text ends with an arrow; name the destination or action without the decorative arrow.', t);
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
// Main
// ---------------------------------------------------------------------------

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
  if (!opts.file) {
    console.error(USAGE);
    process.exit(2);
  }
  const file = resolve(opts.file);
  let html;
  try {
    html = readFileSync(file, 'utf8');
  } catch (err) {
    console.error(`Cannot read ${file}: ${err.message}`);
    process.exit(2);
  }

  const lineOf = makeLineIndex(html);
  const dom = parseHtml(html, lineOf);
  const styles = collectStyles(dom, lineOf);

  checkTinyText(styles);
  checkCream(styles);
  checkSideStripe(styles);
  checkNestedBoxes(dom, styles);
  checkKpiGrid(dom, styles);
  checkRedundantCaption(dom);
  checkJargon(dom);
  checkHeavyWeight(styles);
  checkHandDrawnSvg(dom);
  checkInlineMetricDump(dom);
  checkOverloadedMetaBar(dom);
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

  for (const f of findings) if (opts.allow.has(f.rule)) f.severity = 'WAIV';
  const ORDER = { FAIL: 0, WARN: 1, WAIV: 2 };
  findings.sort((a, b) => (a.severity === b.severity ? a.line - b.line : ORDER[a.severity] - ORDER[b.severity]));
  const fail = findings.filter((f) => f.severity === 'FAIL').length;
  const warn = findings.filter((f) => f.severity === 'WARN').length;
  const waived = findings.filter((f) => f.severity === 'WAIV').length;

  if (opts.json) {
    console.log(JSON.stringify({ file, summary: { fail, warn, waived }, allow: [...opts.allow], findings }, null, 2));
  } else {
    for (const f of findings) {
      console.log(`${f.severity.padEnd(4)} ${f.rule} (line ${f.line}): ${f.message}`);
      if (f.excerpt) console.log(`     ${f.excerpt}`);
    }
    console.log(`\n${file}\nFAIL ${fail} / WARN ${warn}${waived ? ` / WAIV ${waived}` : ''}`);
  }
  process.exit(fail > 0 ? 1 : 0);
}

main();
