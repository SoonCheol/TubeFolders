'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const manifestPath = path.join(root, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const refs = [
  manifest.action?.default_popup,
  manifest.options_page,
  manifest.background?.service_worker,
  ...Object.values(manifest.icons || {}),
  ...Object.values(manifest.action?.default_icon || {}),
  ...(manifest.content_scripts || []).flatMap((cs) => [...(cs.js || []), ...(cs.css || [])])
].filter(Boolean);

for (const rel of refs) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    throw new Error('Missing manifest reference: ' + rel);
  }
}

const localesDir = path.join(root, '_locales');
const localeDirs = fs.readdirSync(localesDir);
for (const loc of localeDirs) {
  JSON.parse(fs.readFileSync(path.join(localesDir, loc, 'messages.json'), 'utf8'));
}

const jsFiles = [
  ...walk(path.join(root, 'src')),
  ...walk(path.join(root, 'tests')),
  ...walk(path.join(root, 'scripts'))
].filter((f) => f.endsWith('.js'));

for (const f of jsFiles) {
  execFileSync(process.execPath, ['--check', f], { stdio: 'inherit' });
}

for (const f of walk(path.join(root, 'src', 'content')).filter((p) => p.endsWith('.js'))) {
  const txt = fs.readFileSync(f, 'utf8');
  if (/(innerHTML|outerHTML|insertAdjacentHTML|document\.write)/.test(txt)) {
    throw new Error('Unsafe HTML sink in content script: ' + path.relative(root, f));
  }
}

const contentCss = fs.readFileSync(path.join(root, 'src', 'content', 'content.css'), 'utf8');
if (/\drem\b/i.test(contentCss)) {
  throw new Error('Found rem unit in src/content/content.css');
}

for (const f of walk(path.join(root, 'src')).filter((p) => p.endsWith('.html'))) {
  const html = fs.readFileSync(f, 'utf8');
  if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html) || /\son[a-z]+=/i.test(html)) {
    throw new Error('Inline script/handler in HTML: ' + path.relative(root, f));
  }
}

for (const f of walk(path.join(root, 'src')).filter((p) => p.endsWith('.js'))) {
  const txt = fs.readFileSync(f, 'utf8');
  if (/[^a-zA-Z0-9_]on:\s*(?:\(|function|[a-zA-Z_$][a-zA-Z0-9_$]*\s*=>)/.test(txt)) {
    throw new Error('Bare function passed to on: in ' + path.relative(root, f));
  }
}

console.log(
  `Validation OK: ${refs.length} manifest refs, ${localeDirs.length} locales, ${jsFiles.length} JS files.`
);
