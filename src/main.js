// The Obsidian side: where the text and the pictures live. The slide editor itself is editor.js.
import { Plugin, ItemView, MarkdownView, MarkdownRenderChild, Notice, TFile, TFolder, normalizePath, requestUrl, setIcon, displayTooltip, Menu, Platform } from 'obsidian';
import { EditorView } from '@codemirror/view';
import { isolateHistory } from '@codemirror/commands';
import { Deck } from './core.js';
import { mountDeck, drawSlide, deckMeasure } from './editor.js';
import DECK_CSS from './editor.css';
import DECK_HTML from './editor.html';

const lf = t => t.replace(/\r\n/g, '\n');
const VIEW = 'deco', IMG = /^(png|jpe?g|gif|webp|svg|bmp|avif)$/i, FENCE = /^```figure[ \t]*$/;

const shortcut = k => Platform.isMacOS ? k.replace('Ctrl+', '⌘').replace('Shift+', '⇧').replace('Up', '↑').replace('Down', '↓') : k;

// ---------- pictures from the vault, by the name written in the note ----------
class Pictures {
  constructor(app) { this.app = app; this.byFile = new Map(); }
  async file(f) {
    const old = this.byFile.get(f.path); if (old && old.mtime === f.stat.mtime) return old.im;
    const im = await this.decode(await this.app.vault.readBinary(f), f.extension.toLowerCase()); this.byFile.set(f.path, { mtime: f.stat.mtime, im }); return im;
  }
  async web(u) { const old = this.byFile.get(u); if (old) return old.im; const r = await requestUrl(u), im = await this.decode(r.arrayBuffer, (r.headers['content-type'] || '').split('/')[1]?.split(/[;+]/)[0] || 'png'); this.byFile.set(u, { im }); return im; }
  async decode(buf, ext) {
    if (ext === 'svg') buf = sized(buf);
    const type = 'image/' + ({ jpg: 'jpeg', svg: 'svg+xml' }[ext] || ext), blob = new Blob([buf], { type }), url = URL.createObjectURL(blob), el = new Image(); el.src = url; await el.decode(); URL.revokeObjectURL(url);
    const im = { el, w: el.naturalWidth || 1000, h: el.naturalHeight || 1000 };
    if (/^(png|jpe?g)$/.test(ext)) im.url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); }); // PowerPoint gets the original file
    return im;
  }
  // Fill `into` with every picture the text names. Returns true if anything changed.
  async load(text, path, into) {
    const names = new Set(); for (const s of Deck.parse(text)) for (const c of s.cells) for (const f of (c.figs || []).flat()) if (!f.figure) names.add(f.src); else { const walk = q => { if (q.src) names.add(q.src); (q.kids || []).forEach(walk); }; f.figure.cells.forEach(walk); }
    let changed = false; await Promise.all([...names].map(async n => {
      let im; try { if (/^https?:/.test(n)) im = await this.web(n); else { const f = this.app.metadataCache.getFirstLinkpathDest(n.split('#')[0], path); if (f && IMG.test(f.extension)) im = await this.file(f); } } catch (e) { console.warn('Deco: could not read ' + n, e); }
      if (into[n] !== im) { if (im) into[n] = im; else delete into[n]; changed = true; }
    })); return changed;
  }
}

// ---------- the slide view ----------
class DeckView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.file = null; this.text = ''; this.images = {}; this.past = []; this.next = []; this.navigation = false; }
  getViewType() { return VIEW; } getIcon() { return 'presentation'; } getDisplayText() { return this.file ? 'Slides: ' + this.file.basename : 'Slides'; }
  getState() { return { ...super.getState(), file: this.file?.path, slide: this.deck?.at }; }
  async setState(state, result) { await super.setState(state, result); const f = state?.file && this.app.vault.getAbstractFileByPath(state.file); if (f instanceof TFile) await this.show(f, state.slide); }
  // The note's own editor, if the note is open for editing
  note() { let hit = null; this.app.workspace.iterateAllLeaves(l => { const v = l.view; if (!hit && v instanceof MarkdownView && v.file === this.file && v.getMode() === 'source') hit = v; }); return hit; }
  async onOpen() {
    const box = this.contentEl; box.empty(); box.addClass('deco-view'); Object.assign(box.style, { padding: 0, overflow: 'auto', outline: 'none' }); box.tabIndex = -1;
    const at = box.createDiv(); at.style.height = '100%'; const root = this.root = at.attachShadow({ mode: 'open' }); root.innerHTML = '<style>' + DECK_CSS + '</style><div class="wrap">' + DECK_HTML + '</div>';
    const plugin = this.plugin, view = this;
    this.deck = mountDeck({
      icon: (e, name) => setIcon(e, name), tip: (e, t, keys) => e.addEventListener('mouseenter', () => displayTooltip(e, keys ? `${t} (${shortcut(keys)})` : t, { placement: 'bottom' })), // Obsidian's own tooltips do not look inside a shadow root
      menu: (items, at) => { const m = view.menu = new Menu(); view.before = root.activeElement; m.onHide(() => setTimeout(() => { if (view.menu === m) view.menu = null; })); for (const q of items) if (q) m.addItem(i => i.setTitle(q.title).setIcon(q.icon).onClick(q.run)); else m.addSeparator(); if (at instanceof MouseEvent) m.showAtMouseEvent(at); else { const r = at.getBoundingClientRect(); m.showAtPosition({ x: r.left, y: r.bottom + 4 }); } },
      root, images: this.images, get: () => view.text, set: t => view.write(t), focus: () => box.focus({ preventScroll: true }), moved: () => view.app.workspace.requestSaveLayout(),
      canUndo: () => !!view.note() || view.past.length > 0,
      undo: () => { const n = view.note(); if (n) { n.editor.undo(); view.text = n.editor.getValue(); } else { const was = view.text; view.next.push(was); view.text = view.past.pop(); view.save(was); } },
      redo: () => { const n = view.note(); if (n) { n.editor.redo(); view.text = n.editor.getValue(); } else if (view.next.length) { const was = view.text; view.past.push(was); view.text = view.next.pop(); view.save(was); } },
      reveal: p => { const n = view.note(); if (n) { const q = n.editor.offsetToPos(p); n.editor.scrollIntoView({ from: q, to: q }, true); } },
      addFile: f => view.addFile(f),
      dropped: e => { const d = view.app.dragManager?.draggable, L = d?.type === 'file' ? [d.file] : d?.type === 'files' ? d.files : null; return L ? L.filter(f => f instanceof TFile && IMG.test(f.extension)) : null; }, // from Obsidian's own file list
      ready: () => view.refresh(), // a picture that was just added may still be loading
      save: async blob => { const f = await view.export(blob); return 'Exported ' + f.path + '.'; },
    });
    // Keys reach the slide first while it has the focus; anything it does not use goes on to Obsidian.
    this.scope = new (this.app.scope.constructor)(this.app.scope); this.scope.register(null, null, e => { if (!box.contains(document.activeElement)) return; if (view.menu) return e.key === 'Escape' ? false : undefined; /* an open menu has the keys */ view.deck.key(e); if (e.defaultPrevented) return false; });
    // Escape closes a menu, but Obsidian then also takes it as "go to the note". Come back, with the selection as it was.
    this.registerDomEvent(window, 'keydown', e => { const m = this.menu; if (!m || e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); setTimeout(() => { m.hide(); this.app.workspace.setActiveLeaf(this.leaf, { focus: false }); (this.before?.isConnected ? this.before : box).focus({ preventScroll: true }); }); }, true);
    this.registerDomEvent(box, 'copy', e => this.deck.copied(e)); this.registerDomEvent(box, 'cut', e => this.deck.copied(e)); this.registerDomEvent(box, 'paste', e => this.deck.pasted(e));
    this.registerEvent(this.app.workspace.on('editor-change', (ed, info) => { if (info.file === this.file) this.pull(ed.getValue()); }));
    this.registerEvent(this.app.vault.on('modify', async f => { if (f === this.file && !this.note()) this.reread(f); else if (f instanceof TFile && IMG.test(f.extension)) this.refresh(); }));
    for (const ev of ['create', 'delete', 'rename']) this.registerEvent(this.app.vault.on(ev, f => { if (f === this.file) { if (ev === 'delete') this.leaf.detach(); else this.leaf.updateHeader?.(); } else if (f instanceof TFile && IMG.test(f.extension)) this.refresh(); }));
    this.registerEvent(this.app.metadataCache.on('resolved', () => this.refresh()));
  }
  async onClose() { this.deck?.destroy(); }
  async show(file, slide) { await this.saving; this.file = file; const n = this.note(); this.disk = null; this.text = n?.editor.getValue() || await this.app.vault.read(file); /* at start-up the note can be open but still empty */ this.past = []; this.next = []; await this.plugin.pictures.load(this.text, file.path, this.images); this.deck.goto(0); if (slide) this.deck.goto(slide); this.leaf.updateHeader?.(); }
  async refresh() { if (this.file && await this.plugin.pictures.load(this.text, this.file.path, this.images)) this.deck.render(); }
  pull(text) { const old = this.text; if (text === old) return; let a = 0; while (a < text.length && old[a] === text[a]) a++; this.text = text; this.past = []; this.next = []; this.deck.changed(a); this.refresh(); } // show the slide that changed
  // One slide action is one change to the note, and one step for Obsidian's own undo.
  write(text) {
    const n = this.note(), old = n ? n.editor.getValue() : this.text; let a = 0, b = 0; const m = Math.min(old.length, text.length); while (a < m && old[a] === text[a]) a++; while (b < m - a && old[old.length - 1 - b] === text[text.length - 1 - b]) b++;
    this.text = text; if (!n) { this.past.push(old); this.next = []; this.save(old); return; }
    n.editor.cm.dispatch({ changes: { from: a, to: old.length - b, insert: text.slice(a, text.length - b) }, annotations: isolateHistory.of('full'), userEvent: 'input.deck' });
  }
  // The note is closed, so write the file itself, but never over a change made elsewhere in the meantime.
  // One save runs at a time and carries on until the file holds the newest text, so quick edits on a slow disk are not mistaken for someone else's.
  save(was) { return this.saving ||= this.flush(this.disk ?? was).finally(() => { this.saving = null; }); }
  async flush(was) {
    let other = null;
    try { do { const t = this.text; await this.app.vault.process(this.file, now => { if (lf(now) === lf(was)) return t; other = now; return now; }); if (other === null) was = t; } while (other === null && this.text !== was); }
    catch (x) { this.disk = was; new Notice('The slide edit could not be saved: ' + (x.message || x) + '. It is still on the slide, and the next edit tries again.'); return; }
    this.disk = null; if (other === null) return void this.refresh(); if (this.note()) return; // an open note does its own saving
    this.past = []; this.next = []; this.pull(other); new Notice('The note changed outside this view, so the last slide edit was not saved.');
  }
  // The file changed. If that was our own save, or an edit is on its way, there is nothing to take over: the save itself notices a stranger's change.
  async reread(f) { await this.saving; const t = this.text, now = await this.app.vault.cachedRead(f); if (f === this.file && !this.note() && !this.saving && this.text === t) this.pull(now); }
  async addFile(f) {
    let file = f; if (!(f instanceof TFile)) { const name = f.name && f.name !== 'image.png' ? f.name : 'Pasted image ' + window.moment().format('YYYYMMDDHHmmss') + '.png'; file = await this.app.vault.createBinary(await this.app.fileManager.getAvailablePathForAttachment(name, this.file.path), await f.arrayBuffer()); }
    const link = this.app.fileManager.generateMarkdownLink(file, this.file.path), md = link.startsWith('!') ? link : '!' + link, src = Deck.imageTokens(md)?.[0]?.src; if (!src) throw new Error('Obsidian gave a link this view cannot read: ' + md);
    this.images[src] = await this.plugin.pictures.file(file); return md;
  }
  async export(blob) { // never over an earlier export, which may have been edited in PowerPoint
    const base = this.file.path.replace(/\.md$/, ''); let p = base + '.pptx', i = 1; while (this.app.vault.getAbstractFileByPath(p) || await this.app.vault.adapter.exists(p)) p = `${base} ${i++}.pptx`;
    const f = await this.app.vault.createBinary(normalizePath(p), await blob.arrayBuffer()), note = new Notice('Exported ' + p + '. Click to open it.', 10000); note.messageEl?.addEventListener('click', () => this.app.openWithDefaultApp?.(p)); return f;
  }
}

// An SVG with only a viewBox has no size of its own, and browsers then draw just a corner of it. Give it one.
function sized(buf) {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(buf), 'image/svg+xml'), s = doc.documentElement, box = (s.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number), given = k => { const v = s.getAttribute(k); return v && !/%|auto/.test(v); };
  if (s.localName !== 'svg' || doc.querySelector('parsererror') || given('width') && given('height') || !(box[2] > 0 && box[3] > 0)) return buf;
  const k = 1000 / Math.max(box[2], box[3]); s.setAttribute('width', box[2] * k); s.setAttribute('height', box[3] * k); return new TextEncoder().encode(new XMLSerializer().serializeToString(doc));
}

// ---------- a figure block, drawn inside the note ----------
class FigureInNote extends MarkdownRenderChild {
  constructor(el, body, path, plugin) { super(el); Object.assign(this, { body, path, plugin, images: {} }); }
  async onload() { await this.draw(); this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(this.containerEl); this.registerEvent(this.plugin.app.metadataCache.on('resolved', () => this.draw(true))); }
  onunload() { this.watch?.disconnect(); }
  async draw(again) {
    const text = '```figure\n' + this.body + '\n```'; if (!await this.plugin.pictures.load(text, this.path, this.images) && again) return;
    const sc = Deck.solve(Deck.parse(text)[0], { measure: deckMeasure, images: this.images }), g = sc.nodes[0]?.group; this.containerEl.empty(); if (sc.warnings.length) this.containerEl.createDiv({ text: sc.warnings.join('. ') + '.', cls: 'mod-warning' }); if (!g) return;
    const host = this.containerEl.createDiv(), root = host.attachShadow({ mode: 'open' }), css = document.createElement('style'); css.textContent = DECK_CSS; Object.assign(host.style, { position: 'relative', overflow: 'hidden', width: '100%', background: '#fff', aspectRatio: g.w + 24 + '/' + (g.h + 24) });
    this.slide = drawSlide(sc, this.images); root.append(css, this.slide); this.box = g; this.host = host; this.fit();
  }
  fit() { if (this.slide) { const k = this.host.clientWidth / (this.box.w + 24); this.slide.style.transform = `scale(${k}) translate(${12 - this.box.x}px,${12 - this.box.y}px)`; } }
}

export default class Deco extends Plugin {
  async onload() {
    this.pictures = new Pictures(this.app);
    this.registerView(VIEW, leaf => new DeckView(leaf, this));
    this.addRibbonIcon('presentation', 'Open slides for this note', () => this.open(this.app.workspace.getActiveFile()));
    this.addCommand({ id: 'open', name: 'Open slides for this note', checkCallback: c => { const f = this.app.workspace.getActiveFile(); if (f?.extension !== 'md') return false; if (!c) this.open(f); return true; } });
    this.registerEvent(this.app.workspace.on('file-menu', (menu, f) => { if (f instanceof TFile && f.extension === 'md') menu.addItem(i => i.setTitle('Open slides').setIcon('presentation').onClick(() => this.open(f))); }));
    this.registerMarkdownCodeBlockProcessor('figure', (body, el, ctx) => { ctx.addChild(new FigureInNote(el, body, ctx.sourcePath, this)); });
    this.registerEditorExtension(EditorView.updateListener.of(u => { if (u.selectionSet && !u.docChanged && u.view.hasFocus) for (const v of this.views()) if (v.note()?.editor.cm === u.view) v.deck.cursor(u.state.selection.main.head); }));
    this.registerEvent(this.app.vault.on('rename', (f, old) => { if (f instanceof TFile && IMG.test(f.extension)) { (this.renamed ||= []).push([f, old]); clearTimeout(this.soon); this.soon = setTimeout(() => this.follow(), 300); } }));
  }
  onunload() { clearTimeout(this.soon); }
  views() { return this.app.workspace.getLeavesOfType(VIEW).map(l => l.view).filter(v => v.deck); }
  async open(f) {
    if (!f || f.extension !== 'md') { new Notice('Open a note first, then its slides.'); return; }
    let leaf = this.app.workspace.getLeavesOfType(VIEW)[0]; if (!leaf) leaf = this.app.workspace.getLeaf('split', 'vertical');
    const ed = this.app.workspace.getActiveViewOfType(MarkdownView), pos = ed?.file === f && ed.getMode() === 'source' ? ed.editor.posToOffset(ed.editor.getCursor()) : null; // start on the slide being written
    await leaf.loadIfDeferred?.(); if (leaf.view.file !== f) await leaf.setViewState({ type: VIEW, active: true, state: { file: f.path } }); if (pos != null) leaf.view.deck?.cursor(pos); this.app.workspace.revealLeaf(leaf);
  }
  // Obsidian updates ordinary picture links when a file is renamed, but it does not look inside code blocks. This does the same for figure blocks.
  async follow() {
    const list = this.renamed || []; this.renamed = []; let notes = 0;
    for (const note of this.app.vault.getMarkdownFiles()) {
      if (!this.app.metadataCache.getFileCache(note)?.sections?.some(s => s.type === 'code')) continue;
      const open = this.app.workspace.getLeavesOfType('markdown').map(l => l.view).find(v => v.file === note && v.getMode?.() === 'source'), text = open ? open.editor.getValue() : await this.app.vault.cachedRead(note), next = this.renameIn(text, note.path, list); if (next === text) continue; notes++;
      if (open) { const A = text.split('\n'), B = next.split('\n'); let p = 0; const changes = []; A.forEach((l, i) => { if (l !== B[i]) changes.push({ from: p, to: p + l.length, insert: B[i] }); p += l.length + 1; }); open.editor.cm.dispatch({ changes }); } else await this.app.vault.process(note, t => this.renameIn(t, note.path, list));
    }
    if (notes) new Notice(`Updated picture names in figure blocks in ${notes} ${notes === 1 ? 'note' : 'notes'}.`);
  }
  renameIn(text, path, list) {
    let inside = false; return text.split('\n').map(l => {
      if (/^```/.test(l)) { inside = !inside && FENCE.test(l); return l; } if (!inside) return l;
      const m = l.match(/^(\s*(?:\[[a-z]\]\s*)?)(\S.*?\.(?:png|jpe?g|gif|webp|svg|bmp|avif))((?:\s+at\s.*)?)$/i); if (!m) return l;
      const hit = list.find(([f, old]) => { const n = m[2].toLowerCase(), o = old.toLowerCase(); if (o !== n && !o.endsWith('/' + n)) return false; const now = this.app.metadataCache.getFirstLinkpathDest(m[2], path); return !now || now === f; });
      return hit ? m[1] + this.app.metadataCache.fileToLinktext(hit[0], path, false) + m[3] : l;
    }).join('\n');
  }
}
