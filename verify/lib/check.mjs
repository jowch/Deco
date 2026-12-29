// A check is one thing that must be true for a person using Deco. `task` is the line in TARGET.md it belongs to. `later: true` means day one does not need it.
import { AssertionError } from 'node:assert';
export const checks = [];
export function check(id, task, title, run, o = {}) { if (checks.some(c => c.id === id)) throw new Error('Two checks are called ' + id); checks.push({ id, task, title, run, ...o }); }
const fail = m => { throw new AssertionError({ message: m }); };
export const show = t => `${t.kind}${t.text ? ` "${t.text.slice(0, 24)}"` : ''} at ${r1(t.x)},${r1(t.y)} ${r1(t.w)}x${r1(t.h)}`;
export const r1 = v => Math.round(v * 10) / 10;
export const ok = (v, m) => v || fail(m);
export const same = (got, want, m) => { if (got !== want) { let i = 0; while (got?.[i] === want?.[i] && i < (got?.length || 0)) i++; fail(typeof got === 'string' && typeof want === 'string' && want.length > 40 ? `${m}. They part at: got ${JSON.stringify(got.slice(Math.max(0, i - 20), i + 60))}, wanted ${JSON.stringify(want.slice(Math.max(0, i - 20), i + 60))}` : `${m}. Got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); } };
export const near = (got, want, by, m) => Math.abs(got - want) <= by || fail(`${m}. Got ${r1(got)}, wanted ${r1(want)} (give or take ${by})`);

// The lines an edit took out and put in, once what is the same at both ends is set aside
export function edit(a, b) { const A = a.split('\n'), B = b.split('\n'); let i = 0, j = 0; while (i < A.length && i < B.length && A[i] === B[i]) i++; while (j < A.length - i && j < B.length - i && A[A.length - 1 - j] === B[B.length - 1 - j]) j++; return { out: A.slice(i, A.length - j), in: B.slice(i, B.length - j) }; }
// Undo gives back the very same text, and redo the very same edit
export async function undoable(d, before) { const after = await d.text(); await d.undo(); same(await d.text(), before, 'One undo should bring the note back exactly'); await d.redo(); same(await d.text(), after, 'Redo should repeat the edit exactly'); }
const inside = (a, b) => a.x >= b.x - .5 && a.y >= b.y - .5 && a.x + a.w <= b.x + b.w + .5 && a.y + a.h <= b.y + b.h + .5;
export const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
// Everything but the pieces named in `except` stands where it stood
export function still(before, after, except = () => false) {
  const rest = [...after]; for (const t of before) { if (except(t)) continue; const i = rest.findIndex(q => q.kind === t.kind && q.text === t.text && Math.abs(q.x - t.x) < .3 && Math.abs(q.y - t.y) < .3 && Math.abs(q.w - t.w) < .3 && Math.abs(q.h - t.h) < .3); if (i < 0) fail(`${show(t)} should have stayed put. Now: ${after.filter(q => q.kind === t.kind && q.text === t.text).map(show).join('; ') || 'gone'}`); rest.splice(i, 1); }
}
export { inside, fail };
