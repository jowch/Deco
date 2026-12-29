// The automatic layout, on slides that were not written for it.
import { check, ok, same, overlap, show, r1 } from '../lib/check.mjs';
import { SLIDES, NAMES } from '../decks.mjs';
const REFS = '\n[^x]: Smith A, Jones B. A paper with a long title about folding. *Nature*, 2024.\n[^y]: Lee C. Another one. *Cell*, 2023.\n';
const MARKS = { equation: 'k = A', callout: '[!note]', code: '```', 'highlight and strike': '==' }; // signs that raw markup is showing
for (const n of NAMES) {
  const id = 'layout/' + n.replace(/ /g, '-');
  check(id, 'layout', `"${n}" slide: nothing runs off, overlaps, is cut or is too small to read`, async d => {
    await d.open((n === 'quote' ? '# Before\n\n' : '') + SLIDES[n] + REFS); if (n === 'quote') await d.go(2); const T = (await d.things()).filter(t => t.kind !== 'box' || t.text), warned = await d.warning(), placed = n === 'layers' || n === 'background' || n === 'figure' || n === 'figure and list'; ok(T.length, 'The slide is empty');
    for (const t of T) { ok(t.x > -.3 && t.y > -.3 && t.x + t.w < 100.3 && t.y + t.h < 100.3, `${show(t)} runs off the slide`); if (t.text && t.kind !== 'picture' && !warned) ok(t.over.h <= 3 && t.over.w <= 3, `${show(t)}: its words need ${t.over.w} by ${t.over.h} more than their box`); if (t.kind === 'text') ok(t.font >= 13, `${show(t)} is set in ${t.font} px on a 1280 px slide`); }
    if (!placed) for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const o = overlap(T[i], T[j]); ok(o < .6, `${show(T[i])} and ${show(T[j])} overlap`); }
    if (n === 'too much text') ok(/too much/i.test(warned), 'It should say there is too much text'); else ok(!warned, 'It should fit without a warning, but says: ' + warned);
  });
  if (MARKS[n]) check('layout/raw/' + n.replace(/ /g, '-'), 'layout', `"${n}" slide: no raw Markdown signs show on the slide`, async d => { await d.open(SLIDES[n]); const all = (await d.things()).map(t => t.text).join(' '); ok(!all.includes(MARKS[n]), `The slide shows ${MARKS[n]} as plain text`); }, { later: true });
}
check('layout/words-arrive', 'layout', 'Every word of every slide is on the slide', async d => { const lost = []; for (const n of NAMES.filter(n => !['equation', 'code', 'callout'].includes(n))) { await d.open((n === 'quote' ? '# Before\n\n' : '') + SLIDES[n] + REFS); if (n === 'quote') await d.go(2); const all = (await d.things()).map(t => t.text).join(' ').replace(/\s+/g, ' '); for (const w of SLIDES[n].replace(/%%.*?%%/gs, '').replace(/```figure[\s\S]*?```/g, m => (m.match(/(?:label|x\d+) (.+)/g) || []).map(q => q.replace(/^\S+ /, '')).join(' ')).replace(/\{[^}]*\}|!\[[^\]]*\]\([^)]*\)|\]\([^)]*\)|\[\^\w\]|[*`#>|[\]~^=-]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !/^\d+\.$/.test(w))) if (!all.replace(/[~^=-]/g, ' ').includes(w)) lost.push(`${n}: ${w}`); } ok(!lost.length, 'Missing from the slides: ' + lost.slice(0, 8).join(', ')); }, { timeout: 60 });
check('layout/steady', 'layout', 'Adding a word to a slide does not reshuffle it', async d => { await d.open(SLIDES['picture and text']); const a = await d.find({ kind: 'picture' }); await d.cursorIn('beside it'); await d.type(' and more'); const b = await d.find({ kind: 'picture' }); ok(Math.abs(a.x - b.x) < 4 && Math.abs(a.w - b.w) < 4, `The picture jumped from ${show(a)} to ${show(b)}`); });
