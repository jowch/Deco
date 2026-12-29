// The exported .pptx: opens cleanly, holds the same things in the same places, and looks the same.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { check, ok, same, near, show, r1 } from '../lib/check.mjs';
import { DECK, NAMES } from '../decks.mjs';
import { readPptx, validate, render } from '../lib/pptx.mjs';
const bare = t => t.replace(/\s+/g, '');
const flat = t => t.replace(/[•\s]+|\d+\./g, ''), at = i => `Slide ${i + 1} (${NAMES[i]}): `;
// The whole awkward deck, exported once per run and then looked at in several ways
const made = new Map();
const deck = (d, app) => { if (!made.has(app.plugin)) made.set(app.plugin, make(d)); return made.get(app.plugin); };
async function make(d) {
  await d.open(DECK, { name: 'awkward.md' }); same(await d.slides(), NAMES.length, 'Slides in the deck'); const seen = [], shots = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deco-export-')); process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
  for (let i = 1; i <= NAMES.length; i++) { await d.go(i); seen.push(await d.things()); const f = path.join(dir, `s${i}.png`); await d.slideShot(f); shots.push(f); }
  const file = path.join(dir, 'awkward.pptx'); fs.copyFileSync(await d.export(), file); return { seen, shots, dir, file, pptx: await readPptx(file) };
}
const each = (m, f) => { const bad = []; m.pptx.slides.forEach((s, i) => { try { f(s, i, m.seen[i]); } catch (e) { bad.push(at(i) + e.message); } }); ok(!bad.length, bad.slice(0, 6).join('\n      ') + (bad.length > 6 ? `\n      and ${bad.length - 6} more` : '')); };
const LIMIT = 22;
const O = { timeout: 110 };
check('export/valid', 'export', "The file passes Microsoft's own validator, so PowerPoint should not offer to repair it", async (d, app) => { const m = await deck(d, app); ok(!m.pptx.broken.length, m.pptx.broken.join('; ')); const e = validate(m.file); ok(!e.length, `${e.length} faults, such as: ${e.slice(0, 3).join(' / ')}`); }, O);
check('export/slides', 'export', 'One slide each, in order', async (d, app) => { const m = await deck(d, app); same(m.pptx.slides.length, NAMES.length, 'Slides in the file'); }, O);
check('export/titles', 'export', 'Each slide with a heading has one title, holding that heading, and no empty boxes', async (d, app) => { const m = await deck(d, app); each(m, (s, i, seen) => { const p = s.shapes.filter(q => q.placeholder), h = NAMES[i] !== 'quote'; same(p.filter(q => q.title).length, h ? 1 : 0, 'Titles'); ok(!p.some(q => !q.text.trim()), 'An empty placeholder, which shows as "Click to add" in PowerPoint'); }); }, O);
check('export/places', 'export', 'Everything stands where it stands on the slide', async (d, app) => { const m = await deck(d, app); each(m, (s, i, seen) => { const rest = s.shapes.filter(q => q.kind !== 'shade'); for (const t of seen) { const j = rest.findIndex(q => (q.kind === t.kind || t.kind === 'table' && q.kind === 'table') && Math.abs(q.x - t.x) < .6 && Math.abs(q.y - t.y) < .8 && Math.abs(q.w - t.w) < .6 && Math.abs(q.h - t.h) < 1.5 && (t.kind === 'picture' || (t.kind === 'table' ? bare(q.text) === bare(t.text) : flat(q.text) === flat(t.text)))); ok(j >= 0, `${show(t)} has no match. The file has ${rest.filter(q => q.kind === t.kind).map(show).join('; ') || 'none of that kind'}`); rest.splice(j, 1); } ok(!rest.length, 'The file has things the slide does not: ' + rest.map(show).join('; ')); }); }, O);
check('export/order', 'export', 'What is on top on the slide is on top in the file', async (d, app) => { const m = await deck(d, app); each(m, (s, i, seen) => { const k = l => l.filter(q => q.kind !== 'shade').map(q => q.kind + Math.round(q.x) + ',' + Math.round(q.y)); const a = k(s.shapes), b = k(seen); if (a.length === b.length) for (let j = 0; j < a.length; j++) ok(a[j].split(/\d/)[0] === b[j].split(/\d/)[0], `Item ${j + 1} from the back is ${a[j]} in the file and ${b[j]} on the slide`); }); }, O);
check('export/looks', 'export', 'Rendered by LibreOffice, every slide looks like the slide in Obsidian', async (d, app) => {
  const m = await deck(d, app), pages = render(m.file, m.dir); same(pages.length, NAMES.length, 'Pages rendered'); const pairs = m.shots.map((s, i) => [fs.readFileSync(s, 'base64'), fs.readFileSync(pages[i], 'base64')]);
  // Compared in tiles, each allowed to sit a pixel or two off, since the two programs draw letters differently
  const diff = await d.j(async pairs => {
    const W = 128, H = 72, T = 8, px = async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.filter = 'blur(1px)'; g.drawImage(await createImageBitmap(i, { resizeWidth: W, resizeHeight: H, resizeQuality: 'high' }), 0, 0); return g.getImageData(0, 0, W, H).data; }, out = [];
    for (const [a, b] of pairs) { const A = await px(a), B = await px(b); let worst = 0;
      for (let ty = 0; ty < H; ty += T) for (let tx = 0; tx < W; tx += T) { let best = 1e9; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { let e = 0; for (let y = ty; y < ty + T; y++) for (let x = tx; x < tx + T; x++) { const p = (y * W + x) * 4, q = (Math.min(H - 1, Math.max(0, y + dy)) * W + Math.min(W - 1, Math.max(0, x + dx))) * 4; e += Math.abs(A[p] - B[q]) + Math.abs(A[p + 1] - B[q + 1]) + Math.abs(A[p + 2] - B[q + 2]); } best = Math.min(best, e / 3 / T / T); } worst = Math.max(worst, best); }
      out.push(worst); }
    return out; }, pairs);
  m.diff = diff; const bad = diff.map((v, i) => [v, i]).filter(([v]) => v > LIMIT).map(([v, i]) => at(i) + `one part of it differs by ${r1(v)} of 255. Compare the two pictures in export-pages`); if (process.env.DECO_VERIFY_DEBUG) console.log(diff.map((v, i) => NAMES[i] + ' ' + r1(v)).join(', ')); if (bad.length) { const keep = path.join(app.out || m.dir, 'export-pages'); fs.mkdirSync(keep, { recursive: true }); for (const [v, i] of diff.map((v, i) => [v, i])) if (v > LIMIT) { fs.copyFileSync(m.shots[i], path.join(keep, `${i + 1}-obsidian.png`)); fs.copyFileSync(pages[i], path.join(keep, `${i + 1}-exported.png`)); } } ok(!bad.length, bad.join('\n      '));
}, O);
check('export/crops', 'export', 'Pictures go in whole, with the trim as a crop that can be undone in PowerPoint', async d => { await d.open('# T\n\n{10,20 60x70}\n{crop 10,20 50x60}\n![P](paper.png)\n'); const p = (await readPptx(await d.export())).slides[0].shapes.find(s => s.kind === 'picture'); [10, 20, 40, 20].forEach((v, i) => near(p.crop[i], v, .1, 'Crop side ' + i)); });
check('export/picture-still-loading', 'export', 'A picture that is still loading when Export is pressed is in the file', async d => {
  await d.open('# T\n\nwords\n'); const src = fs.readFileSync(path.join(d.app.vault, 'figures/red.png')); fs.writeFileSync(path.join(d.app.vault, 'figures/slow.png'), src); await d.until(() => d.j(() => !!app.metadataCache.getFirstLinkpathDest('slow.png', '')), 'The picture should be in the vault');
  await d.j(() => { const v = app.vault, o = v.readBinary; window.__fast = () => { v.readBinary = o; }; v.readBinary = async function (...a) { await new Promise(r => setTimeout(r, 1000)); return o.apply(this, a); }; const e = app.workspace.getLeavesOfType('markdown')[0].view.editor; e.replaceRange('\n![S](slow.png)\n', { line: 3, ch: 0 }); });
  try { ok((await readPptx(await d.export())).slides[0].shapes.some(s => s.kind === 'picture'), 'The picture is missing from the file'); } finally { await d.j(() => window.__fast()); }
});
check('export/notes', 'export', 'Comments become speaker notes', async d => { await d.open('# T\n\nx\n\n%% say hello %%\n\n## U\n\ny\n'); const f = await readPptx(await d.export()); ok(f.slides[0].notes.includes('say hello'), 'Slide 1 notes: ' + f.slides[0].notes); ok(!f.slides[1].notes.includes('say'), 'Slide 2 should have none'); });
check('export/groups', 'export', 'A group on the slide is a group in PowerPoint', async d => { await d.open('# T\n\n{10,24 40x60}\n![P](paper.png)\n{box 12,30 10x10}\n\n{60,24 20x20}\n![R](red.png)\n'); const s = (await readPptx(await d.export())).slides[0].shapes, g = s.filter(q => q.group !== null); same(g.map(q => q.kind).join(), 'picture,box', 'In the group'); });
check('export/again', 'export', 'Exporting twice never overwrites the first file', async d => { await d.open('# T\n\nx\n'); const a = await d.export(), was = fs.statSync(a).mtimeMs; const b = await d.export(); ok(a !== b, 'The same file was written twice'); same(fs.statSync(a).mtimeMs, was, 'The first file was touched'); });
check('export/after-edit', 'export', 'What was just edited is what is exported', async d => { await d.open('# T\n\n{10,24 20x30}\n![R](red.png)\n'); await d.drag(d.mid(await d.find({ kind: 'picture' })), [30, 10], { alt: true }); const p = (await readPptx(await d.export())).slides[0].shapes.find(s => s.kind === 'picture'); near(p.x, 40, .6, 'Across'); near(p.y, 34, .6, 'Down'); });
