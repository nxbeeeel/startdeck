// Builds the two release zips from the files in git. node scripts/build.mjs [output folder]
//   startdeck-<version>.zip  for the Chrome Web Store (manifest.json at the top)
//   startdeck.zip            for people installing from GitHub (one Startdeck folder with START HERE.html)
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.resolve(process.argv[2] || path.join(root, 'dist'));
// Only these go in the package. A new top-level file has to be added here on purpose.
const PACKAGE = ['LICENSE', 'assets', 'engine.css', 'engine.html', 'js', 'manifest.json', 'newtab.html', 'styles.css', 'vendor', 'widgets'];

const { version } = JSON.parse(readFileSync(path.join(root, 'manifest.json'), 'utf8'));
if (!/^\d+(\.\d+){1,3}$/.test(version)) throw new Error(`manifest.json has an odd version: ${version}`);

const files = execFileSync('git', ['ls-files', '-z', '--', ...PACKAGE], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
for (const p of PACKAGE) if (!files.some((f) => f === p || f.startsWith(p + '/'))) throw new Error(`${p} is missing from git`);

const work = mkdtempSync(path.join(tmpdir(), 'startdeck-build-'));
try {
  const folder = path.join(work, 'Startdeck');
  for (const f of files) cpSync(path.join(root, f), path.join(folder, f), { recursive: true });
  mkdirSync(out, { recursive: true });
  const zip = (name, cwd, what) => {
    const file = path.join(out, name);
    if (existsSync(file)) rmSync(file);
    execFileSync('zip', ['-q', '-r', '-X', file, ...what], { cwd });
    console.log(file);
  };
  zip(`startdeck-${version}.zip`, folder, PACKAGE);
  cpSync(path.join(root, 'docs/start-here.html'), path.join(folder, 'START HERE.html'));
  zip('startdeck.zip', work, ['Startdeck']);
} finally { rmSync(work, { recursive: true, force: true }); }
