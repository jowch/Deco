// Every kind of thing on a slide, by everything a person does to it. The two bugs with white boxes came from testing one kind only.
import { check, ok, same, near, edit, undoable, still, inside, show, overlap } from '../lib/check.mjs';

const PRE = '# Opening\n\nOdd  spacing\tand a trailing space \n\n<!-- a remark -->\n\n', POST = '\n## Last one\n\n* star\n+ plus\n';
const slide = body => PRE + '## Things\n\n' + body + '\n' + POST;
const FIG = '{10,24 80x70}\n```figure\na b\n\n[a] paper.png\n    label Control\n    box 10,20 25x20\n    box 55,20 30x18 Day 3\n    field-a.png at 50,50 wide 30\n        label Inset\n[b] group 4:3\n    field-b.png at 0,0 wide 60\n    ridge.png at 45,45 wide 50\n        box 10,10 40x40\n    box 5,75 25x20\n```';
// free: it goes exactly where it is put. q finds it on the slide; kids are what must travel with it.
const FREE = {
  'picture': { note: slide('{12,30 24x40}\n![Field A](field-a.png)\n\n{60,40 20x20}\n![Ridge](ridge.png)'), q: { kind: 'picture', text: 'Field A' } },
  'white box': { note: slide('{box 12,30 20x15}\n\n{60,40 20x20}\n![Ridge](ridge.png)'), q: { kind: 'box', text: '' } },
  'box with words': { note: slide('{box 12,30 24x15}\nSome words\n\n{60,40 20x20}\n![Ridge](ridge.png)'), q: { kind: 'box', text: 'Some words' }, words: true },
  'white box over a picture': { note: slide('{30,24 40x60}\n![Paper](paper.png)\n\n{box 35,30 10x12}'), q: { kind: 'box', text: '' } },
  'text block': { note: slide('{12,30 30x12}\nPlaced words\n\n{60,40 20x20}\n![Ridge](ridge.png)'), q: { kind: 'text', text: 'Placed words' }, words: true },
  'table': { note: slide('{12,30 36x30}\n| Day | Cells |\n| --- | --- |\n| 1 | 20 |\n| 2 | 41 |\n\n{60,40 20x20}\n![Ridge](ridge.png)'), q: { kind: 'table' }, words: true },
  'white box in a figure': { note: slide(FIG), q: { kind: 'box', text: '' }, fig: true },
  'box with words in a figure': { note: slide(FIG), q: { kind: 'box', text: 'Day 3' }, fig: true },
  'picture on a panel': { note: slide(FIG), q: { kind: 'picture', text: 'Inset' }, fig: true, twice: true, kids: t => t.kind === 'text' && t.text === 'Inset' },
  'picture in a group panel': { note: slide(FIG), q: { kind: 'picture', text: 'ridge' }, fig: true, twice: true, kids: (t, all) => t.kind === 'box' && t.z === all.find(q => q.text.includes('ridge')).z + 1 },
  'white box in a group panel': { note: slide(FIG), q: { kind: 'box', text: '', nth: 2 }, fig: true },
  'white box on a layered picture': { note: slide(FIG), q: { kind: 'box', text: '', nth: 1 }, fig: true },
};
const grab = async (d, t) => { const over = (await d.things()).filter(q => q.z > t.z); for (const [u, v] of [[.5, .5], [.15, .5], [.5, .15], [.85, .5], [.5, .85], [.15, .85], [.85, .85], [.1, .1]]) { const p = [t.x + t.w * u, t.y + t.h * v]; if (!over.some(q => p[0] > q.x - 1 && p[0] < q.x + q.w + 1 && p[1] > q.y - 1 && p[1] < q.y + q.h + 1)) return p; } throw new Error('Nowhere to grab ' + show(t)); };
const pick = async (d, it) => { const t = await d.find(it.q), at = await grab(d, t); await d.click(at); if (it.twice) { await new Promise(r => setTimeout(r, 420)); await d.click(at); } return { t, at }; };
const outlined = async (d, t, what) => { const s = await d.selected(); ok(s.length === 1, `One thing should be outlined after clicking the ${what}, but ${s.length} are`); for (const k of ['x', 'y', 'w', 'h']) near(s[0][k], t[k], 1.5, `The outline should fit the ${what} (${k})`); };
const outside = async (d, note) => { const t = await d.text(); ok(t.startsWith(PRE) && t.endsWith(POST), 'The other slides must not change by a single character'); return t; };

for (const [name, it] of Object.entries(FREE)) {
  const id = a => 'things/' + name.replace(/ /g, '-') + '/' + a, start = async d => { await d.open(it.note); await d.go(2); return d.things(); };
  const moved = (before, after, t, by, what, tol = .7) => {
    const mine = q => q === t || it.kids?.(q, before) || q.z === t.z, now = after.find(q => q.z === t.z && q.kind === t.kind) || after.find(q => q.kind === t.kind && q.text === t.text);
    ok(now, `The ${name} is gone after ${what}`); near(now.x - t.x, by[0], tol, `${what} should carry it sideways as far as the hand went`); near(now.y - t.y, by[1], tol, `${what} should carry it down as far as the hand went`); near(now.w, t.w, .6, `${what} must not resize it`); near(now.h, t.h, .8, `${what} must not resize it`);
    still(before, after, mine); for (const k of before.filter(q => it.kids?.(q, before))) { const m = after.find(q => q.z === k.z); near(m.x - k.x, by[0], tol, `What sits on the ${name} should travel with it`); near(m.y - k.y, by[1], tol, `What sits on the ${name} should travel with it`); }
  };
  check(id('select'), 'select', `Clicking a ${name} selects it, not what is under it`, async d => { await start(d); const { t } = await pick(d, it); await outlined(d, t, name); same(await d.text(), it.note, 'Selecting must not change the note'); });
  if (!it.twice) check(id('drag'), 'move', `A ${name} can be dragged straight away, without selecting it first`, async d => {
    const before = await start(d), t = await d.find(it.q), at = await grab(d, t), by = it.fig ? [4, 5] : [9, 8]; await d.drag(at, by, { alt: true }); moved(before, await d.things(), t, by, 'A drag');
    const e = edit(it.note, await outside(d)); ok(e.out.length === 1 && e.in.length === 1, `Moving it should change one line of the note, not ${e.out.length} into ${e.in.length}: ${JSON.stringify(e)}`); await undoable(d, it.note);
  });
  check(id('drag-selected'), 'move', `A selected ${name} moves when dragged by its middle`, async d => {
    const before = await start(d), { t, at } = await pick(d, it), by = it.fig ? [-3, 4] : [7, -5]; await d.drag(at, by, { alt: true }); moved(before, await d.things(), t, by, 'A drag'); await outside(d); await undoable(d, it.note);
  });
  check(id('snap'), 'move', `A ${name} lands within a snap of where it is dropped`, async d => { const before = await start(d), { t, at } = await pick(d, it), by = it.fig ? [4, 4] : [9, 8]; await d.drag(at, by); moved(before, await d.things(), t, by, 'A drag', 1.8); });
  check(id('resize'), 'resize', `A ${name} is resized by its handle and its corner stays put`, async d => {
    const before = await start(d), { t } = await pick(d, it), h = await d.handle(), by = [5, 6]; await d.drag(h, by); const after = await d.things(), now = after.find(q => q.z === t.z);
    near(now.x, t.x, .6, 'The top left corner should stay where it is'); near(now.y, t.y, .6, 'The top left corner should stay where it is');
    if (it.words && name !== 'box with words') { const s = (await d.selected())[0]; ok(s && s.w > t.w - 1, 'It should get wider'); ok((await d.text()) !== it.note, 'Resizing changed nothing'); } else { near(now.w, t.w + by[0], 1.3, 'Its width should follow the hand'); if (t.kind === 'picture') near(now.w / now.h / (t.w / t.h), 1, .04, 'A picture keeps its proportions'); else near(now.h, t.h + by[1], 1.6, 'Its height should follow the hand'); }
    still(before, after, q => q.z === t.z || it.kids?.(q, before)); await outside(d); await undoable(d, it.note);
  });
  check(id('nudge'), 'move', `Arrow keys nudge a ${name}`, async d => {
    const before = await start(d), { t } = await pick(d, it); for (let i = 0; i < 3; i++) await d.press('ArrowRight'); await d.press('ArrowDown'); const now = (await d.things()).find(q => q.z === t.z);
    ok(now.x - t.x > .3 && now.x - t.x < 4, `Three presses right should move it a little right, not by ${now.x - t.x}`); ok(now.y - t.y > .1 && now.y - t.y < 1.6, `One press down should move it a little down, not by ${now.y - t.y}`); await outside(d); for (let i = 0; i < 4; i++) await d.undo(); same(await d.text(), it.note, 'Four undos should take back four nudges');
  });
  for (const key of ['Delete', 'Backspace']) check(id(key.toLowerCase()), 'delete', `${key} removes a ${name} and nothing else`, async d => {
    const before = await start(d), { t } = await pick(d, it); await d.press(key); const after = await d.things(), mine = q => q.z === t.z || it.kids?.(q, before); same(after.length, before.length - before.filter(mine).length, 'Only that thing should go'); still(before, after, mine); await outside(d); await undoable(d, it.note);
  });
  check(id('duplicate'), 'copy', `Duplicating a ${name} adds one copy and leaves the original alone`, async d => {
    const before = await start(d), { t } = await pick(d, it); await d.press('Control+d'); const after = await d.things(), n = before.filter(q => q.z === t.z || it.kids?.(q, before)).length; same(after.length, before.length + n, 'There should be exactly one more'); still(before, after); await outside(d);
    const s = await d.selected(); ok(s.length === 1, 'The copy should be selected, ready to be dragged'); await undoable(d, it.note);
  });
  if (['picture', 'white box', 'white box in a figure'].includes(name)) check(id('cancel'), 'move', `Escape during a drag leaves the ${name} where it was`, async d => { await start(d); const t = await d.find(it.q); await d.drag(await grab(d, t), it.fig ? [4, 5] : [9, 8], { cancel: true }); same(await d.text(), it.note, 'A cancelled drag must not change the note'); }, { later: true });
}

// Things the layout places. They move by joining, reordering, or being lifted out of the layout.
const AUTO = {
  'title': { note: slide('Body words here.\n\n![Field A](field-a.png)'), q: { kind: 'text', text: 'Things' } },
  'paragraph': { note: slide('Body words here.\n\n![Field A](field-a.png)'), q: { kind: 'text', text: 'Body words' } },
  'list': { note: slide('- One thing\n- Another thing\n\n![Field A](field-a.png)'), q: { kind: 'text', text: 'One thing' } },
  'laid out picture': { note: slide('Body words here.\n\n![Field A](field-a.png)'), q: { kind: 'picture', text: 'Field A' } },
  'picture in a row': { note: slide('![Field A](field-a.png) ![Ridge](ridge.png)'), q: { kind: 'picture', text: 'Ridge' } },
  'laid out table': { note: slide('| Day | Cells |\n| --- | --- |\n| 1 | 20 |\n| 2 | 41 |'), q: { kind: 'table' } },
  'footer': { note: slide('Body words here.\n\n{footer}\nSmall print'), q: { kind: 'text', text: 'Small print' } },
};
for (const [name, it] of Object.entries(AUTO)) {
  const id = a => 'things/' + name.replace(/ /g, '-') + '/' + a, start = async d => { await d.open(it.note); await d.go(2); return d.things(); };
  check(id('select'), 'select', `Clicking a ${name} selects it`, async d => { await start(d); const { t } = await pick(d, it); await outlined(d, t, name); same(await d.text(), it.note, 'Selecting must not change the note'); });
  check(id('delete'), 'delete', `Delete removes a ${name} and nothing else`, async d => { const before = await start(d); await pick(d, it); await d.press('Delete'); const after = await d.things(); same(after.length, before.length - 1, 'Only that thing should go'); ok(!after.some(q => q.kind === it.q.kind && q.text.includes(it.q.text || '')), `The ${name} is still there`); await undoable(d, it.note); });
  if (name !== 'title') /* a second heading is a second slide */ check(id('duplicate'), 'copy', `Duplicating a ${name} adds one copy`, async d => { const before = await start(d); await pick(d, it); await d.press('Control+d'); const after = await d.things(), n = l => l.filter(q => q.kind === it.q.kind && q.text.includes(it.q.text || '')).length; same(n(after), n(before) + 1, 'There should be exactly one more on this slide'); await undoable(d, it.note); });
  if (name !== 'footer') check(id('lift'), 'move', `A ${name} dropped on empty space stays where it is dropped`, async d => {
    await start(d); const t = await d.find(it.q), at = d.mid(t), to = [Math.min(80, Math.max(20, at[0] + (at[0] > 50 ? -12 : 14))), at[1] > 50 ? at[1] - 9 : at[1] + 9]; await d.dragTo(at, to, { alt: true }); const now = await d.find(it.q);
    ok(await d.text() !== it.note, 'The drag did nothing'); near(now.x - t.x, to[0] - at[0], 1.5, 'It should land where it was dropped (across)'); near(now.y - t.y, to[1] - at[1], 1.5, 'It should land where it was dropped (down)'); near(now.w / t.w, 1, .06, 'It must not change size'); await outside(d); await undoable(d, it.note);
  });
}
