#!/usr/bin/env node
/* audit-html-sinks.js: lists every value that is put into an HTML string without going through an escaping helper.
 *
 * Why: the page builds most of its screens with string concatenation and template literals, so a value that comes from the user
 * (an item name, a note, a goal, an event title, a pet name, a shared bank message) must pass through esc() before it is joined into HTML.
 * This reads the JavaScript of the page (the modules and the inline script of index.html) as a syntax tree, finds every string that looks like
 * HTML, and prints each joined-in value that is not a literal, not wrapped in an escaping helper and not obviously a number.
 * A finding is not necessarily a bug (a loop index is fine); it is the list a person has to read. Run with --json for a machine-readable list.
 *
 *   node tools/audit-html-sinks.js [--json] [folder-with-the-page]        (default: assets/www)
 *   exit code 0 = nothing to review, 1 = findings printed
 *
 * It needs the "acorn" package (any copy on NODE_PATH or in /opt/npm-tools/node_modules). It changes nothing.
 */
'use strict';
const fs = require('fs');
const path = require('path');

function loadAcorn() {
  const tries = ['acorn', '/opt/npm-tools/node_modules/acorn', '/opt/node-tools/node_modules/acorn'];
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  console.error('acorn not found: set NODE_PATH to a folder that has it');
  process.exit(2);
}
const acorn = loadAcorn();

const args = process.argv.slice(2);
const AS_JSON = args.includes('--json');
const ROOT = path.resolve(args.filter(a => !a.startsWith('--'))[0] || path.join(__dirname, '..', 'assets', 'www'));

/* helpers that return text that is already escaped, a number, or markup built from escaped parts */
const SAFE_CALLS = new Set(['esc', 'fm', 'ic', 'Number', 'parseInt', 'parseFloat', 'String.fromCharCode', 'encodeURIComponent', 'Math.round', 'Math.floor',
  'Math.ceil', 'Math.max', 'Math.min', 'Math.abs', 'Math.trunc']);
/* member calls that give numbers or escaped text */
const SAFE_METHODS = new Set(['toFixed', 'toLocaleString', 'getFullYear', 'getMonth', 'getDate', 'getDay', 'getTime']);

function isHtmlish(s) { return /<[A-Za-z\/!]/.test(s) || /=\s*["']/.test(s) || /["']\s*>/.test(s); }

function calleeName(c) {
  if (c.type === 'Identifier') return c.name;
  if (c.type === 'MemberExpression' && !c.computed && c.object.type === 'Identifier') return c.object.name + '.' + c.property.name;
  return null;
}

function walk(node, fn, parent) {
  if (!node || typeof node.type !== 'string') return;
  fn(node, parent);
  for (const k of Object.keys(node)) {
    if (k === 'loc' || k === 'start' || k === 'end') continue;
    const v = node[k];
    if (Array.isArray(v)) v.forEach(x => walk(x, fn, node)); else if (v && typeof v.type === 'string') walk(v, fn, node);
  }
}

/* the pieces of a "+" chain or a template literal, left to right */
function flatten(n, out) {
  if (n.type === 'BinaryExpression' && n.operator === '+') { flatten(n.left, out); flatten(n.right, out); return out; }
  if (n.type === 'TemplateLiteral') {
    n.quasis.forEach((q, i) => { out.push({ lit: q.value.cooked == null ? q.value.raw : q.value.cooked }); if (i < n.expressions.length) out.push({ expr: n.expressions[i], tpl: true }); });
    return out;
  }
  if (n.type === 'Literal' && typeof n.value === 'string') { out.push({ lit: n.value }); return out; }
  out.push({ expr: n });
  return out;
}

/* 'safe' | 'compose' (joined HTML pieces, checked on their own) | 'review' */
function classify(e) {
  switch (e.type) {
    case 'Literal': return 'safe';
    case 'UnaryExpression': return e.operator === '!' || e.operator === 'typeof' || e.operator === 'void' ? 'safe' : 'safe';
    case 'UpdateExpression': return 'safe';
    case 'TemplateLiteral': return 'compose';
    case 'ConditionalExpression': { const a = classify(e.consequent), b = classify(e.alternate); return a === 'review' || b === 'review' ? 'review' : (a === 'compose' || b === 'compose' ? 'compose' : 'safe'); }
    case 'LogicalExpression': { const a = classify(e.left), b = classify(e.right); return a === 'review' || b === 'review' ? 'review' : (a === 'compose' || b === 'compose' ? 'compose' : 'safe'); }
    case 'BinaryExpression':
      if (e.operator === '+') return (classify(e.left) === 'safe' && classify(e.right) === 'safe') ? 'safe' : ((classify(e.left) === 'review' || classify(e.right) === 'review') ? 'review' : 'compose');
      return 'safe';                                    // - * / % comparisons are numbers or booleans
    case 'CallExpression': {
      const nm = calleeName(e.callee);
      if (nm && SAFE_CALLS.has(nm)) return 'safe';
      if (e.callee.type === 'MemberExpression' && !e.callee.computed && SAFE_METHODS.has(e.callee.property.name)) return 'safe';
      if (e.callee.type === 'MemberExpression' && !e.callee.computed && e.callee.property.name === 'join') return 'compose';
      return 'review';
    }
    case 'MemberExpression':
      if (!e.computed && ['length', 'size'].includes(e.property.name)) return 'safe';
      return 'review';
    case 'SequenceExpression': return classify(e.expressions[e.expressions.length - 1]);
    case 'ParenthesizedExpression': return classify(e.expression);
    default: return 'review';
  }
}

function lineCol(src, pos) { let l = 1, i = 0; while ((i = src.indexOf('\n', i)) !== -1 && i < pos) { l++; i++; } return l; }

function scanSource(file, src, baseLine) {
  let ast;
  try { ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script', locations: true, allowHashBang: true }); } catch (e) { return [{ file, line: 0, snippet: 'PARSE ERROR: ' + e.message, kind: 'parse' }]; }
  const found = [];
  const done = new Set();
  walk(ast, (n, parent) => {
    const isPlus = n.type === 'BinaryExpression' && n.operator === '+';
    if (!(isPlus || n.type === 'TemplateLiteral')) return;
    if (isPlus && parent && parent.type === 'BinaryExpression' && parent.operator === '+') return;   // only the root of a chain
    if (done.has(n)) return;
    const parts = flatten(n, []);
    const lits = parts.filter(p => p.lit != null).map(p => p.lit).join('\u0001');
    if (!isHtmlish(lits)) return;
    parts.forEach(p => {
      if (!p.expr) return;
      const c = classify(p.expr);
      if (c !== 'review') return;
      found.push({ file, line: p.expr.loc.start.line + baseLine, snippet: src.slice(p.expr.start, Math.min(p.expr.end, p.expr.start + 90)).replace(/\s+/g, ' '), kind: p.expr.type });
    });
  });
  return found;
}

function main() {
  const out = [];
  const files = fs.readdirSync(ROOT).filter(f => f.endsWith('.js')).sort();
  files.forEach(f => { out.push(...scanSource(f, fs.readFileSync(path.join(ROOT, f), 'utf8'), 0)); });
  const idx = path.join(ROOT, 'index.html');
  if (fs.existsSync(idx)) {
    const html = fs.readFileSync(idx, 'utf8'), re = /<script>([\s\S]*?)<\/script>/g;
    let m;
    while ((m = re.exec(html))) out.push(...scanSource('index.html', m[1], lineCol(html, m.index + '<script>'.length) - 1));
  }
  if (AS_JSON) { console.log(JSON.stringify(out, null, 1)); } else {
    const by = {};
    out.forEach(o => { (by[o.file] = by[o.file] || []).push(o); });
    Object.keys(by).forEach(f => { console.log('\n' + f + '  (' + by[f].length + ')'); by[f].forEach(o => console.log('  ' + String(o.line).padStart(4) + '  ' + o.snippet)); });
    console.log('\n' + out.length + ' values joined into HTML without esc()/fm()/ic() or a number type, in ' + Object.keys(by).length + ' files');
  }
  process.exit(out.length ? 1 : 0);
}
main();
