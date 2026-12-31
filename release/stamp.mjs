// Turns planner/ into a release: node release/stamp.mjs [folder] [--check]
// Run it after every change to the folder and commit what it writes. --check only says whether that was done.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), check = args.includes('--check');
const here = fileURLToPath(new URL('.', import.meta.url));
const dir = args.find(a => !a.startsWith('--')) ?? join(here, '..', 'planner');
const sha = s => createHash('sha256').update(s).digest('hex').slice(0, 16);
const stop = m => { console.error(m); process.exit(1); };
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);

// 1. The page's own tags. Added when the design files are copied in fresh, left alone when already there.
const TAGS = `<!-- release -->
<meta name="getaway-release" content="">
<meta name="theme-color" content="#dae4d8" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0f1613" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-title" content="Getaway">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icons/icon-180.png">
<link rel="stylesheet" href="shell.css">
<script src="shell.js" defer></script>
<!-- /release -->`;
const page = join(dir, 'index.html'), before = readFileSync(page, 'utf8');
let html = before.replace(/<!-- release -->[\s\S]*?<!-- \/release -->\n?/, '').replace('</head>', TAGS + '\n</head>');
html = html.replace(/(<meta name="viewport" content=")([^"]*)"/, (m, a, b) => a + (b.includes('viewport-fit') ? b : b + ',viewport-fit=cover') + '"');
if (!html.includes('viewport-fit=cover') || !html.includes('getaway-release')) stop('index.html needs a viewport tag and a </head>.');

// 2. Every file, by content.
const skip = /^(download\/|sw\.js$|release\.json$|_headers$|index\.html$)/;
const files = Object.fromEntries(walk(dir).map(f => relative(dir, f).replaceAll('\\', '/')).filter(f => !skip.test(f)).sort().map(f => [f, sha(readFileSync(join(dir, f)))]));
const sw = readFileSync(join(here, 'sw.js'), 'utf8');
const version = sha(JSON.stringify(files) + html + sw);
html = html.replace('name="getaway-release" content=""', `name="getaway-release" content="${version}"`);

// 3. What phones compare against. The Android number is the newest app file on the download page.
const android = Number(readFileSync(join(here, '..', 'android/app/build.gradle'), 'utf8').match(/versionCode (\d+)/)[1]);
const out = {
  'index.html': html,
  'sw.js': sw.replace('__VERSION__', version).replace('__FILES__', JSON.stringify({ './': sha(html), ...files }, null, 1)),
  'release.json': JSON.stringify({ version, android }, null, 1) + '\n',
};
const old = f => existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : '';
const changed = Object.keys(out).filter(f => old(f) !== out[f]);
if (check) changed.length ? stop('Not stamped: run node release/stamp.mjs. Out of date: ' + changed.join(', ')) : console.log('Release ' + version + ' is up to date.');
else { changed.forEach(f => writeFileSync(join(dir, f), out[f])); console.log(changed.length ? 'Stamped release ' + version : 'Nothing changed since release ' + version); }
