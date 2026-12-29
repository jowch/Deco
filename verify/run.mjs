// npm run verify                       every check, against the code as it stands
// npm run verify -- --only crop        checks whose name contains "crop"
// npm run verify -- --day-one          only what day-one use needs
// npm run verify -- --build <commit>   against an older version
// npm run verify -- --self             are the checks any good? Runs them on builds that are broken on purpose
// Results: verify/out/report.md, with a screenshot of every failure beside it.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { start, ROOT } from './lib/app.mjs';
import { DeckDriver } from './lib/deck.mjs';
import { checks } from './lib/check.mjs';

process.setMaxListeners(0);
const { values: A } = parseArgs({ options: { only: { type: 'string', multiple: true }, 'day-one': { type: 'boolean' }, build: { type: 'string' }, self: { type: 'boolean' }, jobs: { type: 'string', default: String(Math.min(4, Math.max(1, os.availableParallelism()))) }, list: { type: 'boolean' } } });
for (const f of fs.readdirSync(path.join(ROOT, 'verify/checks')).sort()) await import('./checks/' + f);
const known = JSON.parse(fs.readFileSync(path.join(ROOT, 'verify/known.json'), 'utf8')), OUT = path.join(ROOT, 'verify/out');
// The target is a document people read; the checks hang from its bold words
const TASKS = Object.fromEntries([...fs.readFileSync(path.join(ROOT, 'verify/TARGET.md'), 'utf8').split('## Later')[0].matchAll(/^- \*\*(\w+)\*\*: (.+)$/gm)].map(m => [m[1], m[2]]));
for (const t of Object.keys(TASKS)) if (!checks.some(c => c.task === t && !c.later)) throw new Error('TARGET.md promises something no check looks at: ' + t);
for (const c of checks) if (!TASKS[c.task]) throw new Error(`${c.id} belongs to nothing in TARGET.md: ${c.task}`);
for (const k of Object.keys(known)) if (!checks.some(c => c.id === k)) throw new Error('known.json names a check that does not exist: ' + k);

export function build(ref, patch) { // a plugin folder, from the working copy or from a commit, optionally with one deliberate fault
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deco-build-')); process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
  if (ref) execFileSync('sh', ['-c', 'git archive "$1" | tar x -C "$2"', '-', ref, dir], { cwd: ROOT }); else for (const f of ['src', 'build.mjs', 'manifest.json', 'package.json']) fs.cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  if (patch) { const f = path.join(dir, 'src', patch.file), s = fs.readFileSync(f, 'utf8'); if (s.split(patch.from).length !== 2) throw new Error(`The fault "${patch.name}" no longer fits src/${patch.file}. Update verify/faults.mjs.`); let out = s.replace(patch.from, () => patch.to); for (const [x, y] of patch.more || []) { if (!out.includes(x)) throw new Error('The second half of the fault "' + patch.name + '" no longer fits'); out = out.replace(x, () => y); } fs.writeFileSync(f, out); }
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules')); execFileSync('node', ['build.mjs'], { cwd: dir, stdio: ['ignore', 'ignore', 'pipe'] }); return dir;
}
export async function run(list, plugin, { jobs, shots, onDone } = {}) {
  const todo = [...list], done = [];
  await Promise.all(Array.from({ length: Math.min(jobs, list.length) }, async () => {
    let app = await start(plugin), d = new DeckDriver(app), c; app.out = shots;
    while ((c = todo.shift())) {
      const t0 = Date.now(), r = { id: c.id, task: c.task, title: c.title, pass: true }; app.errors.length = 0; let timer;
      try { await Promise.race([c.run(d, app), new Promise((_, no) => { timer = setTimeout(() => no(new Error('Took longer than ' + (c.timeout || 30) + ' s')), (c.timeout || 30) * 1000); })]); if (app.errors.length) throw new Error('The plugin threw an error: ' + app.errors[0]); }
      catch (e) { Object.assign(r, { pass: false, why: e.message.split('\nCall log')[0].trim() + (app.errors.length && !e.message.includes(app.errors[0]) ? ' (also threw: ' + app.errors[0] + ')' : ''), broken: e.code !== 'ERR_ASSERTION' }); if (shots) { r.shot = c.id.replace(/\W+/g, '-') + '.png'; await d.shot(path.join(shots, r.shot)).catch(() => { delete r.shot; }); } }
      clearTimeout(timer); r.ms = Date.now() - t0; done.push(r); onDone?.(r);
      const well = await app.page.evaluate(() => { document.querySelectorAll('.modal-close-button').forEach(b => b.click()); return !!app.plugins.plugins.deco; }).catch(() => false);
      if (c.fresh || !well || r.why?.startsWith('Took longer')) { await app.stop(); app = await start(plugin); d = new DeckDriver(app); app.out = shots; }
    }
    await app.stop();
  }));
  return done.sort((a, b) => list.findIndex(c => c.id === a.id) - list.findIndex(c => c.id === b.id));
}
if (A.list) { for (const c of checks) console.log(c.id.padEnd(60), c.title); process.exit(); }
if (A.self) { const { self } = await import('./self.mjs'); process.exit(await self({ build, run, checks, jobs: +A.jobs, only: A.only })); }

const list = checks.filter(c => (!A.only || A.only.some(o => c.id.includes(o))) && (!A['day-one'] || !c.later)); if (!list.length) { console.error('No check matches'); process.exit(2); }
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now(), done = await run(list, path.join(build(A.build), 'dist'), { jobs: +A.jobs, shots: OUT, onDone: r => { if (!r.pass) console.log((known[r.id] ? 'known ' : 'FAIL  ') + r.id + '\n      ' + r.why); } });
const { report } = await import('./lib/report.mjs'); process.exit(report(done, { known, checks, TASKS, OUT, build: A.build, secs: (Date.now() - t0) / 1000 }));
