// What a person can do to a deck, and what they can see. Checks use only this file to reach the editor:
// real mouse and keyboard events in, and out come the note's text and what is on the screen.
// All places and distances are in percent of the slide, as in the markup.
import fs from 'node:fs';
import path from 'node:path';
import { sleep } from './app.mjs';
import { fail } from './check.mjs';
const V = '.deco-view ';

export class DeckDriver {
  constructor(app) { this.app = app; this.n = 0; }
  get page() { return this.app.page; }
  j(f, a) { return this.page.evaluate(f, a); }

  // ---------- opening ----------
  // Every check gets a new note, so nothing leaks from one to the next.
  async open(text, { mode = 'source', name } = {}) {
    this.name = name || `check-${++this.n}.md`; this.start = text;
    await this.j(async ([name, text, mode]) => {
      const { workspace: w, vault } = app; w.getLeavesOfType('deco').forEach(l => l.detach()); for (const t of ['markdown', 'graph']) w.getLeavesOfType(t).forEach(l => l.detach()); /* a used editor also leaves behind the browser's own undo history */
      document.querySelectorAll('.notice').forEach(n => n.remove()); // "Exported" stays for ten seconds, over the corner of the slide
      const old = vault.getAbstractFileByPath(name); if (old) await vault.delete(old);
      const f = await vault.create(name, text), leaf = w.getLeaf(); await leaf.openFile(f, { state: { mode } }); w.setActiveLeaf(leaf, { focus: true });
      app.commands.executeCommandById('deco:open');
    }, [this.name, text, mode]);
    await this.page.waitForFunction(n => { const v = app.workspace.getLeavesOfType('deco')[0]?.view; return v?.file?.path === n && v.root?.querySelector('#stage .slide'); }, this.name);
    await this.settle();
  }
  async settle() { // two frames, then until the picture on the stage stops changing
    let was = null; for (let i = 0; i < 20; i++) { const now = await this.j(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok(app.workspace.getLeavesOfType('deco')[0]?.view.root?.querySelector('#stage')?.innerHTML.length))))); if (now === was) return; was = now; await sleep(30); }
  }

  sleep(ms) { return sleep(ms); }
  async until(f, what, ms = 4000) { const t = Date.now(); while (!await f()) { if (Date.now() - t > ms) fail(what); await sleep(60); } }
  async closeNote() { await this.j(() => app.workspace.getLeavesOfType('markdown').forEach(l => l.detach())); await this.settle(); }
  async saved(test, what = 'The file on disk should have the change') { await this.until(() => test(this.disk()), what); }

  // ---------- reading ----------
  async text() { // what the note says, checked against what the slide view thinks it says
    const [note, view] = await this.j(n => { const m = app.workspace.getLeavesOfType('markdown').map(l => l.view).find(v => v.file?.path === n && v.getMode() === 'source'); return [m?.editor.getValue() ?? null, app.workspace.getLeavesOfType('deco')[0]?.view.text]; }, this.name);
    if (note !== null && view !== undefined && note !== view) throw new Error('The note and the slide view hold different text');
    return note ?? view;
  }
  disk() { return fs.readFileSync(path.join(this.app.vault, this.name), 'utf8'); }
  async slideNo() { return this.page.locator(V + '#thumbs button').evaluateAll(b => b.findIndex(x => x.getAttribute('aria-current') === 'true') + 1); }
  slides() { return this.page.locator(V + '#thumbs button').count(); }
  seen(s) { return this.page.locator(V + s).evaluate(e => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 5 ? e.textContent : ''; }); } // only what is really on the screen
  warning() { return this.seen('#warn'); }
  message() { return this.seen('#diff'); }
  // Everything drawn on the slide, back to front, as a person would list it
  async things() {
    return this.j(() => {
      const stage = app.workspace.getLeavesOfType('deco')[0].view.root.getElementById('stage'), S = stage.getBoundingClientRect(), pc = r => ({ x: (r.left - S.left) / S.width * 100, y: (r.top - S.top) / S.height * 100, w: r.width / S.width * 100, h: r.height / S.height * 100 });
      return [...stage.querySelectorAll('.slide > .n')].flatMap((e, z) => { const c = e.querySelector('canvas'), t = e.textContent.trim(), bg = getComputedStyle(e).backgroundColor, white = bg === 'rgb(255, 255, 255)';
        const kind = c ? 'picture' : e.querySelector(':scope > div > p') ? 'table' : t ? white ? 'box' : 'text' : white ? 'box' : null; if (!kind) return [];
        const p = [...e.querySelectorAll('p')], s = p[0] && getComputedStyle(p[0]);
        return [{ kind, z, text: c ? c.getAttribute('aria-label') : t, font: s ? parseFloat(s.fontSize) : 0, over: { w: e.scrollWidth - e.clientWidth, h: e.scrollHeight - e.clientHeight }, turned: !!e.style.writingMode, ...pc(e.getBoundingClientRect()) }]; });
    });
  }
  async find(q) { // q: { kind, text (a part of it), nth }
    const all = (await this.things()).filter(t => (!q.kind || t.kind === q.kind) && (q.text == null || (q.text === '' ? !t.text : t.text.includes(q.text)))), hit = all[q.nth || 0];
    if (!hit) fail(`Nothing on the slide matches ${JSON.stringify(q)}. It shows: ${(await this.things()).map(t => t.kind + ' "' + t.text.slice(0, 24) + '"').join(', ') || 'nothing'}`); return hit;
  }
  // The blue outlines: what the editor says is selected
  async selected() {
    return this.j(() => { const stage = app.workspace.getLeavesOfType('deco')[0].view.root.getElementById('stage'), S = stage.getBoundingClientRect(); return [...stage.querySelectorAll('.sel, .pickd')].map(e => { const r = e.getBoundingClientRect(); return { x: (r.left - S.left) / S.width * 100, y: (r.top - S.top) / S.height * 100, w: r.width / S.width * 100, h: r.height / S.height * 100 }; }); });
  }
  // The colour a person sees at a spot, from a real screenshot
  async colours(spots) {
    const s = await this.stage(), png = (await this.page.screenshot({ clip: s })).toString('base64');
    return this.j(async ([png, spots]) => { const i = new Image(); i.src = 'data:image/png;base64,' + png; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return spots.map(([x, y]) => [...g.getImageData(Math.min(i.width - 1, x / 100 * i.width), Math.min(i.height - 1, y / 100 * i.height), 1, 1).data].slice(0, 3)); }, [png, spots]);
  }
  async shot(file) { await this.page.screenshot({ path: file }); }
  async slideShot(file) { await this.deselect(); await this.j(() => app.workspace.getLeavesOfType('deco')[0].view.contentEl.blur()); await this.page.screenshot({ path: file, clip: await this.stage() }); await this.j(() => app.workspace.getLeavesOfType('deco')[0].view.contentEl.focus({ preventScroll: true })); }
  // What can be done to the selection right now, from the toolbar and from the menu behind its last button, plus adding text and boxes
  async buttons() {
    const bar = await this.page.locator(V + '.tools button:not([hidden]):not([disabled])').evaluateAll(b => b.map(x => x.getAttribute('aria-label')).filter(n => !/^(New slide|Add pictures|Export|More)/.test(n)));
    return [...new Set([...bar, ...await this.menu()])];
  }
  async menu() { const m = this.page.locator(V + '#more'); if (!await m.count() || await m.isDisabled()) return []; await m.click(); const L = await this.items(); await this.closeMenu(); return L; }
  async items() { return this.page.locator('.menu .menu-item-title').allTextContents(); }
  async closeMenu() { if (await this.page.locator('.menu').count()) { await this.page.keyboard.press('Escape'); await this.settle(); } }
  async choose(name) { const i = this.page.locator('.menu .menu-item').filter({ has: this.page.getByText(name, { exact: true }) }); if (!await i.count()) { const L = await this.items(); await this.closeMenu(); fail(`No "${name}" in the menu. Showing: ${L.join(', ')}`); } await i.click(); await this.settle(); }
  async rightClick(at) { const p = await this.px(Array.isArray(at) ? at : this.mid(at)); await this.page.mouse.click(...p, { button: 'right', delay: 5 }); await this.settle(); }
  async rightClickSlide(n) { await this.page.locator(V + '#thumbs button').nth(n - 1).click({ button: 'right' }); await this.settle(); }

  // ---------- doing ----------
  async stage() { const s = await this.page.locator(V + '#stage').boundingBox(); if (!s) throw new Error('No slide on the screen'); return { x: Math.round(s.x), y: Math.round(s.y), width: Math.floor(s.width), height: Math.floor(s.height) }; }
  async px([x, y]) { const s = await this.stage(); return [s.x + s.width * x / 100, s.y + s.height * y / 100]; }
  mid(t) { return [t.x + t.w / 2, t.y + t.h / 2]; }
  async go(n) { await this.page.locator(V + '#thumbs button').nth(n - 1).click(); await this.settle(); }
  async click(at, { times = 1, shift } = {}) { const p = await this.px(Array.isArray(at) ? at : this.mid(at)); if (shift) await this.page.keyboard.down('Shift'); await this.page.mouse.click(...p, { clickCount: times, delay: 5 }); if (shift) await this.page.keyboard.up('Shift'); await this.settle(); }
  async doubleClick(at) { const p = await this.px(Array.isArray(at) ? at : this.mid(at)); await this.page.mouse.dblclick(...p, { delay: 10 }); await this.settle(); }
  async drag(from, by, { alt, cancel } = {}) { // a press, a travel in steps and a release, like a hand
    const a = await this.px(from), s = await this.stage(), d = [s.width * by[0] / 100, s.height * by[1] / 100];
    await this.page.mouse.move(...a); await this.page.mouse.down(); if (alt) await this.page.keyboard.down('Alt');
    for (let i = 1; i <= 8; i++) await this.page.mouse.move(a[0] + d[0] * i / 8, a[1] + d[1] * i / 8);
    if (cancel) await this.page.keyboard.press('Escape'); await this.page.mouse.up(); if (alt) await this.page.keyboard.up('Alt'); await this.settle();
  }
  async dragTo(from, to, o) { await this.drag(from, [to[0] - from[0], to[1] - from[1]], o); }
  async handle() { // the round blue handle on the selection
    const h = await this.page.locator(V + '#stage .h').boundingBox({ timeout: 500 }).catch(() => null); if (!h) fail('The selection has no resize handle'); const s = await this.stage(); return [(h.x + h.width / 2 - s.x) / s.width * 100, (h.y + h.height / 2 - s.y) / s.height * 100];
  }
  async edge(side) { // a crop handle: t, b, l, r or a corner such as tl
    const h = await this.page.locator(V + `#stage .win .k.${side}`).boundingBox({ timeout: 500 }).catch(() => null); if (!h) fail('Not cropping: no handle on side ' + side); const s = await this.stage(); return [(h.x + h.width / 2 - s.x) / s.width * 100, (h.y + h.height / 2 - s.y) / s.height * 100];
  }
  async press(keys) { await this.page.keyboard.press(keys); await this.settle(); }
  async type(t) { await this.page.keyboard.type(t); await this.settle(); }
  async button(name) { // the way a person gets there: the toolbar, else the menu. Builds up to 8 had every button on the page
    const b = this.page.locator(V + '.wrap').getByRole('button', { name, exact: true });
    if (await b.count() && await b.isVisible()) { if (await b.isDisabled()) fail(`"${name}" is grey. Working: ${(await this.buttons()).join(', ')}`); await b.click(); await this.settle(); return; }
    if (/ slide$/.test(name)) await this.rightClickSlide(await this.slideNo()); else { const m = this.page.locator(V + '#more'); if (!await m.count() || await m.isDisabled()) fail(`No "${name}": nothing is selected`); await m.click(); }
    await this.choose(name);
  }
  async finishTyping() { if (await this.page.locator(V + '#stage textarea').count()) await this.press('Escape'); }
  async deselect() { await this.press('Escape'); await this.press('Escape'); await this.page.mouse.move(5, 5); }
  async undo() { await this.press('Control+z'); }
  async redo() { await this.press('Control+Shift+z'); }
  async cursorIn(words) { // click into the note at some words, then type there
    await this.j(([n, w]) => { const v = app.workspace.getLeavesOfType('markdown').map(l => l.view).find(v => v.file?.path === n), i = v.editor.getValue().indexOf(w); app.workspace.setActiveLeaf(v.leaf, { focus: true }); v.editor.focus(); v.editor.setCursor(v.editor.offsetToPos(i + w.length)); }, [this.name, words]); await this.settle();
  }
  async export() { // presses the button and returns the path of the file it wrote
    const before = new Set(fs.readdirSync(this.app.vault)); await this.button('Export .pptx');
    for (let i = 0; i < 200; i++) { await sleep(50); const m = await this.message(); if (/^Export did not finish/.test(m)) throw new Error(m); const f = fs.readdirSync(this.app.vault).find(f => f.endsWith('.pptx') && !before.has(f)); if (f && /^Exported/.test(m)) return path.join(this.app.vault, f); }
    throw new Error('Export wrote no file: ' + await this.message());
  }
}
