// The slide editor itself: slide, thumbnails and buttons. It knows nothing about where the text and pictures live; the host H supplies those:
// root (a document or shadow root holding the markup), get(), set(text), undo(), canUndo(), optionally redo(), images, addFile(file) -> Markdown for the picture, save(blob) -> message,
// icon(element, name), tip(element, text, keys), menu(items, event or element), and optionally reveal(pos), focus(), blur(), dropped(event).
import { Deck } from './core.js';
import { Figure } from './figure.js';
import { THEMES, toPptx, sourceFromPptx } from './pptx.js';

const mc = document.createElement('canvas').getContext('2d'), memo = new Map();
export const deckMeasure = (t, f) => { const k = f + t; if (!memo.has(k)) { mc.font = f; memo.set(k, mc.measureText(t).width); } return memo.get(k); };
const hash = s => '#' + s, el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
export function drawSlide(sc, images, live = true, each) { // each(element, node) lets the editor mark what it draws
  const q = live ? 1 : .3; // small canvases for the thumbnails
  const T = THEMES[sc.style], d = el('div', 'slide'); d.style.background = hash(T.bg);
  const text = (p, r) => { const s = el(r.b ? 'strong' : r.i ? 'em' : 'span'); s.textContent = r.t; if (r.code) { s.style.fontFamily = '"Courier New",monospace'; } if (r.sup) Object.assign(s.style, { fontSize: '.66em', verticalAlign: 'super', lineHeight: 0 }); if (r.url) s.style.textDecoration = 'underline'; p.append(s); };
  sc.nodes.forEach(n => {
    const b = el('div', 'n'); Object.assign(b.style, { left: n.x + 'px', top: n.y + 'px', width: n.w + 'px', height: (n.kind === 'table' ? n.table.h : n.h) + 'px' });
    if (n.kind === 'img') {
      if (n.missing) { Object.assign(b.style, { background: '#8883', font: '20px Arial', padding: '16px', color: hash(T.ink) }); b.textContent = n.alt; }
      else { const c = el('canvas'); c.width = Math.max(1, n.w * q); c.height = Math.max(1, n.h * q); c.setAttribute('role', 'img'); c.setAttribute('aria-label', n.alt); const g = c.getContext('2d'); g.drawImage(images[n.src].el, n.crop.x, n.crop.y, n.crop.w, n.crop.h, 0, 0, c.width, c.height); if (n.back) { g.fillStyle = '#00000073'; g.fillRect(0, 0, c.width, c.height); } b.append(c); }
    } else if (n.kind === 'table') {
      const t = n.table; let y = 0;
      t.rows.forEach((r, ri) => { let x = 0; r.cells.forEach((c, ci) => { const p = el('div'); Object.assign(p.style, { position: 'absolute', left: x + 'px', top: y + 'px', width: t.cols[ci] + 'px', height: r.h + 'px', padding: '0 12px 0 0', display: 'flex', alignItems: 'center', font: `${ri ? 400 : 700} ${t.size}px/${t.lh}px Arial`, color: hash(ri ? T.ink : T.accent), borderBottom: `${ri ? 1 : 2}px solid ${hash(ri ? T.rule : T.accent)}` }); const q = el('p'); c.forEach(z => text(q, z)); p.append(q); b.append(p); x += t.cols[ci]; }); y += r.h; });
    } else if (n.kind === 'zone') { /* a group is only its pieces; this gives it something to grab */ }
    else if (n.kind === 'box') b.style.background = '#fff';
    else {
      if (n.fill) b.style.background = '#fff'; const ink = n.fill ? THEMES[''] : T;
      b.style.display = 'flex'; b.style.flexDirection = 'column'; b.style.justifyContent = n.valign === 'middle' ? 'center' : 'flex-start';
      if (n.turn) Object.assign(b.style, { writingMode: 'vertical-rl', transform: 'rotate(180deg)' }); if (n.align) Object.assign(b.style, { textAlign: n.align, whiteSpace: 'nowrap' });
      n.paras.forEach(p => { const q = el('p'); Object.assign(q.style, { font: `${p.k[0] === 'h' ? 700 : 400} ${p.size}px/${p.lh}px Arial`, paddingLeft: p.ind + 'px', marginTop: p.before + 'px', color: hash(p.k === 'p' || p.k === 'cap' || p.k === 'ref' ? ink.soft : ink.ink), position: 'relative' });
        if (p.k === 'li') { const m = el('span'); m.textContent = p.num ? p.num + '.' : '•'; Object.assign(m.style, { position: 'absolute', left: p.ind - p.size * 1.1 + 'px' }); q.append(m); }
        p.runs.forEach(r => text(q, r)); b.append(q); });
    }
    each?.(b, n);
    d.append(b);
  });
  return d;
}
export function mountDeck(H) {
const measure = deckMeasure, root = H.root, images = H.images, $ = i => root.getElementById(i), stage = $('stage'), src = { get value() { return H.get(); }, set value(v) { H.set(v); }, blur() { H.blur?.(); } };

let slides = [], scenes = [], at = 0, shown = -1, texts = [], sel = -1, pic = null, many = [], cropping = null, inn = null, drawing = false, clip = null, still = false;
const RUN = {}, live = { addtext: 1, draw: 1, addpic: 1, more: 1, save: 1, newslide: 1, dupslide: 1, delslide: 1 }, press = id => { if (live[id]) RUN[id](); }; // what each control does, and whether it can now. Buttons, menus and keys all go through here
const handle = r => { const h = el('i', 'h'); h.style.right = Math.max(-20, r.x + r.w - Deck.W) + 'px'; h.style.bottom = Math.max(-20, r.y + r.h - 720) + 'px'; return h; }; // it hangs off the corner, but never off the slide
function paint(sc, live) {
  if (!live) return drawSlide(sc, images, false);
  const d = drawSlide(sc, images, true, (b, n) => { const ci = slides[at].cells.indexOf(n.cell); b.dataset.i = ci; if (n.fig) b.dataset.p = n.ri + ',' + n.ci; b.tabIndex = 0; if (n.item) b.dataset.f = n.item.i; const on = many.includes(ci); if (on && !n.item && !cropping && (many.length > 1 || !n.fig || !pic || pic === b.dataset.p) && !n.caption) { b.classList.add('sel'); if (many.length < 2 && !n.small) b.append(handle(n)); } });
  for (const c of sel >= 0 && !cropping ? chosen().filter(Deck.isFig) : []) { // a figure block is outlined as one thing, or piece by piece once you are inside it
    const G = sc.nodes.find(n => n.cell === c && n.group)?.group; if (!G) continue;
    if (!inn) { const b = overlay('n sel', G); b.dataset.i = slides[at].cells.indexOf(c); if (many.length < 2) b.append(handle(G)); d.append(b); }
    else for (const i of inn.sel) { const n = pieceNode(i); if (!n) continue; const b = overlay('pickd', n); if (n.item.up && inn.sel.length === 1) { const h = handle(n); h.dataset.f = i; b.append(h); } d.append(b); }
  }
  return d;
}
function scale() { const s = stage.firstElementChild; if (s) s.style.transform = `scale(${stage.clientWidth / Deck.W})`; }
function render() {
  stage.querySelector('textarea')?.finish(); // words being typed go into the note first, or this would redraw from the text without them
  slides = Deck.parse(src.value); at = Math.min(at, slides.length - 1); const turned = at !== shown; if (turned) { shown = at; H.moved?.(); }
  // A slide keeps the arrangement it had, also when slides are added, moved or deleted around it
  const was = new Map(texts.map((t, i) => [t, scenes[i]?.layout])), now = slides.map(q => src.value.slice(q.start, q.end).trim()), same = now.length === texts.length; texts = now;
  scenes = slides.map((s, i) => Deck.solve(s, { measure, images, prev: was.get(now[i]) || (same ? scenes[i]?.layout : undefined) }));
  if (sel >= slides[at].cells.length) sel = -1; if (sel < 0) { pic = null; many = []; } many = many.filter(i => i < slides[at].cells.length); if (sel >= 0 && !many.includes(sel)) many = [sel];
  if (sel < 0 || many.length > 1 || !Deck.isFig(slides[at].cells[sel])) inn = null; else if (inn) { inn.sel = inn.sel.filter(pieceNode); if (!inn.sel.length) inn = null; }
  stage.replaceChildren(paint(scenes[at], true)); scale();
  const strip = $('thumbs'), y = strip.scrollLeft, top = strip.scrollTop, held = strip.contains(root.activeElement);
  strip.replaceChildren(...scenes.map((s, i) => { const b = el('button'); b.setAttribute('aria-label', 'Slide ' + (i + 1)); b.setAttribute('aria-current', i === at); b.tabIndex = i === at ? 0 : -1; b.append(paint(s)); b.onclick = () => turn(i); return b; })); strip.scrollLeft = y; strip.scrollTop = top;
  const mine = strip.children[at]; if (turned) { const a = mine.offsetLeft, b = a + mine.offsetWidth; if (a < strip.scrollLeft) strip.scrollLeft = a - 12; else if (b > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = b + 12 - strip.clientWidth; const c = mine.offsetTop, d = c + mine.offsetHeight; if (c < strip.scrollTop) strip.scrollTop = c - 12; else if (d > strip.scrollTop + strip.clientHeight) strip.scrollTop = d + 12 - strip.clientHeight; } if (held) mine.focus({ preventScroll: true });
  const c = slides[at].cells[sel], M = chosen(), f = figOf(c), can = (id, on) => { live[id] = !!on; }, one = M.length === 1 && !cropping;
  can('crop', cropping || one && f && images[f.src]); can('uncrop', cropping && (f?.crop || cropping.piece != null && pieceNode(cropping.piece)?.item.crop)); can('dup', M.length && !cropping); can('del', M.length && !cropping);
  can('group', M.length > 1 && !cropping && !sameGroup(M) && M.every(groupable)); can('ungroup', !cropping && (M.length > 1 && sameGroup(M) || one && !!c.figs && c.figs.flat().length > 1));
  can('front', !cropping && !!neighbour(1)); can('behind', !cropping && !!neighbour(-1)); can('auto', !cropping && M.some(m => m.tag && !m.tag.fill)); can('bleed', one && canBleed(c)); can('foot', one && !c.figs && !c.footer && !c.tag?.fill && c.items[0]?.k !== 'table');
  can('tofig', one && !inn && c.figs && !Deck.isFig(c) && Deck.toFigure(src.value, c)); can('whole', inn && !cropping);
  if (inn && !cropping) { for (const id of ['auto', 'foot', 'bleed']) can(id, false); for (const [id, [ok]] of Object.entries(INNER)) can(id, ok()); }
  $('draw').setAttribute('aria-pressed', drawing); stage.classList.toggle('drawing', drawing);
  if (cropping && (f || cropping.piece != null)) cropUI(c, f); else cropping = null;
  $('hint').textContent = drawing ? 'Drag on the slide to draw a white box.' : cropping ? 'Drag the edges, or drag the picture under them. Click outside to finish.' : ''; controls();
  const w = scenes.flatMap((s, i) => s.warnings.map(x => `Slide ${i + 1}: ${x}.`)); $('warn').textContent = $('warn').title = w.join(' ');
  if ($('undo')) $('undo').disabled = !H.canUndo();
}
// ---------- the toolbar and the right-click menus ----------
// Toolbar buttons never move: what does not fit the selection is grey. Everything rarer is only in the menu.
function controls() {
  for (const b of root.querySelectorAll('.tools [data-sel]')) b.disabled = !live[b.id]; $('more').disabled = !!cropping || !many.length;
  $('ungroup').hidden = !live.ungroup; $('group').hidden = live.ungroup; $('uncrop').hidden = !live.uncrop; $('crop').setAttribute('aria-pressed', !!cropping);
}
const MENU = [['crop', 'crop', 'Crop'], ['group', 'group', 'Group'], ['ungroup', 'ungroup', 'Ungroup'], ['front', 'bring-to-front', 'Bring forward'], ['behind', 'send-to-back', 'Send back'], null, ['auto', 'wand-2', 'Back to layout'], ['bleed', 'maximize', 'Bleed to edge'], ['foot', 'panel-bottom', 'Make footer'], ['tofig', 'layout-grid', 'Make figure block'], ['whole', 'box-select', 'Select whole figure'], null, ['dup', 'copy', 'Duplicate'], ['del', 'trash-2', 'Delete']];
const ADD = [['addtext', 'type', 'Add text'], ['draw', 'square', 'Draw box'], ['addpic', 'image', 'Add pictures']], SLIDE = [['newslide', 'plus', 'New slide'], ['dupslide', 'copy', 'Duplicate slide'], null, ['delslide', 'trash-2', 'Delete slide']];
const showMenu = (list, where) => H.menu(list.filter(q => !q || live[q[0]]).map(q => q && { icon: q[1], title: q[2], run: () => { press(q[0]); if (!stage.querySelector('textarea') && !$('thumbs').contains(root.activeElement)) H.focus?.(); } }), where);
for (const b of root.querySelectorAll('.tools button')) { const name = b.getAttribute('aria-label'), text = b.textContent; b.textContent = ''; H.icon(b, b.dataset.icon); if (text) b.append(Object.assign(el('span'), { textContent: text })); H.tip(b, name, b.dataset.keys); b.onclick = () => press(b.id); }
RUN.more = () => showMenu(MENU, $('more')); RUN.addpic = () => $('add').click();
stage.addEventListener('contextmenu', e => { // picks what is under the pointer, unless it is part of the selection already
  if (e.target.closest('textarea')) return; e.preventDefault(); if (cropping) return; drawing = false;
  const hit = e.target.closest('.n'), i = hit ? +hit.dataset.i : -1, f = hit?.dataset.f, held = i >= 0 && many.includes(i) && (!inn || f != null && inn.sel.some(q => q === +f || !inn.deep && pieceNode(+f)?.panel.i === q));
  if (!held) { still = true; try { down(e); } finally { still = false; } } showMenu(many.length ? MENU : ADD, e);
});
$('thumbs').addEventListener('contextmenu', e => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); turn([...$('thumbs').children].indexOf(b)); showMenu(SLIDE, e); });
const reveal = p => H.reveal?.(p);
function commit(next, put, focusAt) { src.value = next; if (put != null) { $('diff').replaceChildren(put.trim() ? 'Wrote ' : 'Removed the tag', Object.assign(el('b'), { textContent: put.trim() })); } else say(''); render(); if (focusAt != null) reveal(focusAt); }
const canBleed = c => !!c?.grid && !c.grid.float && c.figs?.flat().length === 1 && !Deck.isFig(c) && Deck.norm({ ...c.grid, bleed: true }).bleed && Deck.gridToTag(c.grid) !== 'full';
const figOf = c => { if (!c?.figs || !pic) return null; const [r, k] = pic.split(',').map(Number); return c.figs[r]?.[k] || null; };
const fi = () => { const [ri, ci] = (pic || '0,0').split(',').map(Number); return { ri, ci }; };
const chosen = () => many.map(i => slides[at].cells[i]).filter(Boolean).sort((a, b) => a.start - b.start);
const isTitle = c => !c.figs && /^h[12]$/.test(c.items[0]?.k); // the heading opens the slide, so nothing can move above it in the text
const mates = c => c?.grp == null ? [c] : slides[at].cells.filter(q => q.grp === c.grp);
const sameGroup = M => M[0]?.grp != null && M.every(m => m.grp === M[0].grp) && M.length === mates(M[0]).length;
const groupable = c => !isTitle(c) && !c.footer && !(c.grid && !c.grid.float && c.figs && Deck.gridToTag(c.grid) === 'full');
const one1 = v => Math.round(v * 10) / 10;
function rectOf(c) { // where a block stands now, in percent of the slide
  const q = Deck.nums(c); if (q) return q; const N = scenes[at].nodes.filter(n => n.cell === c); if (!N.length) return null;
  const x = Math.min(...N.map(n => n.x)), y = Math.min(...N.map(n => n.y)), r = Math.max(...N.map(n => n.x + n.w)), b = Math.max(...N.map(n => n.y + n.h));
  return { x: one1(x / 12.8), y: one1(y / 7.2), w: one1((r - x) / 12.8), h: Math.ceil((b - y) / 7.2 * 10 + (c.figs ? 0 : 2)) / 10 };
}
const freeOf = q => Deck.free(q.x, q.y, q.w, q.h);
// The next placed thing above (1) or below (-1) that this selection overlaps
function neighbour(dir) {
  const M = chosen(); if (!M.length || !M.every(m => m.grid?.float)) return null; const inside = M.length === 1 && M[0].grp != null, units = [];
  for (const c of slides[at].cells) if (c.grid?.float && (inside ? c.grp === M[0].grp : !isTitle(c))) { const l = units[units.length - 1]; if (!inside && l && c.grp != null && l[0].grp === c.grp) l.push(c); else units.push([c]); }
  const i = units.findIndex(u => u.includes(M[0])); if (i < 0 || !M.every(m => units[i].includes(m))) return null;
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (let j = i + dir; units[j]; j += dir) if (units[j].some(a => units[i].some(b => hit(rectOf(a), rectOf(b))))) return { me: units[i], it: units[j] };
  return null;
}
function pickRange(from, to, p = null) { many = slides[at].cells.map((c, i) => c.start >= from && c.start < Math.max(to, from + 1) ? i : -1).filter(i => i >= 0); sel = many[0] ?? -1; pic = p && many.length === 1 && slides[at].cells[sel].figs ? p : null; render(); }
const say = t => { $('diff').textContent = t; };
const doSpan = (r, t, p) => { sel = -1; commit(r.src, null, r.from); pickRange(r.from, r.to, p); if (t) say(t); };
const apply = (r, keep) => { if (!r || r.src === src.value) { render(); return; } if (!keep) { sel = -1; pic = null; } commit(r.src, r.put, r.from); };
function find(match) { const i = slides[at].cells.findIndex(match); if (i >= 0) { sel = i; render(); } }
// Crop where the picture stands: the whole original appears around the part that is kept.
function startCrop() {
  say('');
  const c = slides[at].cells[sel], f = figOf(c), P = inn && pieceNode(inn.sel[0]); if (!f && P?.kind !== 'img') return; const n = P || scenes[at].nodes.find(z => z.fig === f), im = images[n?.src]; if (!n || !im) return;
  const k = n.w / n.crop.w, X = n.x - n.crop.x * k, Y = n.y - n.crop.y * k, W = im.w * k, H = im.h * k;
  cropping = { n, piece: P ? P.item.i : null, im, X, Y, W, H, l: n.crop.x / im.w * 100, t: n.crop.y / im.h * 100, r: 100 - (n.crop.x + n.crop.w) / im.w * 100, b: 100 - (n.crop.y + n.crop.h) / im.h * 100, touched: false }; cropping.was = { ...cropping }; render();
}
const f0 = c => figOf(c)?.crop || { l: 0, r: 0, t: 0, b: 0 };
function endCrop(discard) {
  const z = cropping; if (z?.piece != null && !discard && z.touched) { endPieceCrop(z); return; } cropping = null; if (!z || discard || !z.touched) { render(); return; }
  const c = slides[at].cells[sel], fine = (a, b) => 100 - a - b < 50 ? one1 : Math.round, fx = fine(z.l, z.r), fy = fine(z.t, z.b), v = { l: fx(z.l), r: fx(z.r), t: fy(z.t), b: fy(z.b) }, old = f0(c); for (const d of 'lrtb') if (Math.abs(z[d] - z.was[d]) < .01) v[d] = old[d]; // a side nobody moved keeps what the text says
  let g = null; if (c.grid?.float && c.figs.flat().length === 1) { const w = z.W * (100 - z.l - z.r) / 100, h = z.H * (100 - z.t - z.b) / 100, low = z.n.group.h - z.n.h; g = Deck.free(one1((z.X + z.W * z.l / 100) / 12.8), one1((z.Y + z.H * z.t / 100) / 7.2), one1(w / 12.8), Math.ceil((h + low) / 7.2 * 10 + 1) / 10); }
  apply(Deck.setCrop(src.value, c, fi(), v, g), true);
}
function cropUI() {
  const z = cropping, s = stage.firstElementChild, pan = el('div', 'pan'), dim = el('canvas'), clear = el('canvas', 'clear'), win = el('div', 'win'), q = Math.min(1, 1600 / Math.max(z.W, z.H));
  for (const cv of [dim, clear]) { cv.width = z.W * q; cv.height = z.H * q; cv.getContext('2d').drawImage(z.im.el, 0, 0, cv.width, cv.height); }
  pan.append(dim, clear, win); s.append(pan);
  const show = () => { Object.assign(pan.style, { left: z.X + 'px', top: z.Y + 'px', width: z.W + 'px', height: z.H + 'px' }); Object.assign(win.style, { left: z.l + '%', top: z.t + '%', right: z.r + '%', bottom: z.b + '%' }); clear.style.clipPath = `inset(${z.t}% ${z.r}% ${z.b}% ${z.l}%)`;
    const x0 = z.X + z.W * z.l / 100, x1 = z.X + z.W * (1 - z.r / 100), y0 = z.Y + z.H * z.t / 100, y1 = z.Y + z.H * (1 - z.b / 100), X = v => clamp(v, 12, Deck.W - 12), Y = v => clamp(v, 12, 708); // a handle whose edge is off the slide waits just inside it
    for (const k of win.children) { const d = k.dataset.d; k.style.left = (d.includes('l') ? X(x0) : d.includes('r') ? X(x1) : (X(x0) + X(x1)) / 2) - x0 + 'px'; k.style.top = (d.includes('t') ? Y(y0) : d.includes('b') ? Y(y1) : (Y(y0) + Y(y1)) / 2) - y0 + 'px'; } };
  const grip = (node, d) => { node.onpointerdown = e => {
    e.stopPropagation(); e.preventDefault(); node.setPointerCapture(e.pointerId); const o = { ...z }, sc = 1280 / stage.clientWidth, lim = (v, other) => clamp(v, 0, 96 - other);
    node.onpointermove = m => { const px = (m.clientX - e.clientX) * sc, py = (m.clientY - e.clientY) * sc, dx = px / z.W * 100, dy = py / z.H * 100; z.touched = true;
      if (!d) { const a = clamp(dx, -o.r, o.l), b = clamp(dy, -o.b, o.t); z.l = o.l - a; z.r = o.r + a; z.t = o.t - b; z.b = o.b + b; z.X = o.X + a * z.W / 100; z.Y = o.Y + b * z.H / 100; } // the picture slides under a fixed window
      if (d.includes('t')) z.t = lim(o.t + dy, z.b); if (d.includes('b')) z.b = lim(o.b - dy, z.t); if (d.includes('l')) z.l = lim(o.l + dx, z.r); if (d.includes('r')) z.r = lim(o.r - dx, z.l); show(); };
    node.onpointerup = node.onpointercancel = () => { node.onpointermove = null; }; }; };
  grip(win, ''); for (const d of ['t', 'b', 'l', 'r', 'tl', 'tr', 'bl', 'br']) { const k = el('i', 'k ' + d); k.dataset.d = d; win.append(k); grip(k, d); } show();
}
// ---------- inside a figure block ----------
// inn.sel holds the pieces picked, by their line in the block. inn.deep: clicks reach the pieces of a panel, not the panel.
const figure = () => slides[at].cells[sel].figs[0][0].figure, pieceNode = i => scenes[at].nodes.find(n => n.cell === slides[at].cells[sel] && n.item?.i === i && n.kind !== 'text' || n.cell === slides[at].cells[sel] && n.item?.i === i && (n.item.k === 'words' || n.item.k === 'box'));
const spotOf = q => q.k === 'box' ? q.rect : q.pos || [0, 0, 100], r0 = Math.round;
function writeFig(body, t, keep = [], deep = inn?.deep) {
  if (body == null) return; const i = sel, r = Deck.setFigure(src.value, slides[at].cells[sel], body); if (r.src === src.value) { render(); return; }
  inn = null; commit(r.src, null, r.from); sel = i; many = [i]; pic = null; if (typeof keep === 'string') { keep = figure().cells.filter(q => q.name === keep).map(q => q.i); deep = false; } // a panel is followed by its letter, since its line may have moved
  if (keep.length) inn = { sel: keep, deep }; else sel = -1; render(); if (t) say(t);
}
const single = () => inn?.sel.length === 1 ? pieceNode(inn.sel[0])?.item : null, roots = () => (inn?.sel || []).map(i => pieceNode(i)?.item).filter(q => q?.name);
const stackPiece = d => { const n = single(), L = Figure.layers(n), o = L[L.indexOf(n) + d]; writeFig(Figure.restack(figure(), n, d), d > 0 ? 'Brought forward.' : 'Sent back.', [d > 0 ? n.i + o.last - o.i + 1 : o.i]); };
const INNER = {
  crop: [() => single()?.k === 'img' && !!images[single().src]],
  group: [() => inn.sel.length > 1 && roots().length === inn.sel.length && Figure.group(figure(), roots()) != null, () => writeFig(Figure.group(figure(), roots()), 'Grouped into one panel. Click a piece to move it freely.', roots().sort((a, b) => a.i - b.i)[0].name)],
  ungroup: [() => { const q = single(); return !!q?.name && q.kids.some(z => z.k === 'img' || z.k === 'group'); }, () => writeFig(Figure.ungroup(figure(), single()), 'Ungrouped. Each picture is a panel again.', single().name)],
  front: [() => { const q = single(), L = q?.up ? Figure.layers(q) : []; return L.length && L.indexOf(q) < L.length - 1; }, () => stackPiece(1)],
  behind: [() => { const q = single(); return !!q?.up && Figure.layers(q).indexOf(q) > 0; }, () => stackPiece(-1)],
  dup: [() => !!single(), () => { const q = single(); writeFig(Figure.duplicate(figure(), q), 'Duplicated.', q.up ? [q.last + 1] : []); }],
  del: [() => !!single(), () => writeFig(Figure.remove(figure(), single()), 'Deleted. The picture file is untouched.')],
};
RUN.whole = () => { inn = null; render(); };
RUN.tofig = () => { const r = Deck.toFigure(src.value, slides[at].cells[sel]); if (r) doSpan(r, 'Turned into a figure block. Captions became labels.'); };
function endPieceCrop(z) {
  const q = pieceNode(z.piece).item, host = q.up && pieceNode(q.up.i), old = q.crop || { l: 0, t: 0, r: 0, b: 0 }, fine = (a, b) => 100 - a - b < 50 ? one1 : r0, v = {}; for (const [d, o] of [['l', 'r'], ['r', 'l'], ['t', 'b'], ['b', 't']]) v[d] = Math.abs(z[d] - z.was[d]) < .01 ? old[d] : fine(z[d], z[o])(z[d]);
  cropping = null; writeFig(Figure.crop(figure(), q, v, host && [one1((z.X + z.W * z.l / 100 - host.x) / host.w * 100), one1((z.Y + z.H * z.t / 100 - host.y) / host.h * 100), one1(z.W * (100 - z.l - z.r) / host.w)]), 'Cropped.', [q.i]);
}
function boxOnPanel(x, y, z) { // a box drawn over a figure belongs to the panel under it
  const n = [...scenes[at].nodes].reverse().find(q => q.panel && q.item === q.panel && (q.kind === 'img' || q.kind === 'zone') && x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h); if (!n) return false;
  sel = slides[at].cells.indexOf(n.cell); many = [sel]; inn = { sel: [n.item.i], deep: true }; writeFig(Figure.addBox(figure(), n.item, [r0((z.x - n.x) / n.w * 100), r0((z.y - n.y) / n.h * 100), Math.max(1, r0(z.w / n.w * 100)), Math.max(1, r0(z.h / n.h * 100))]), 'Drew a white box. It belongs to that panel and moves with it.', [n.item.last + 1], true); return true;
}
let tap = { t: 0 };
function figureDown(e, ci, line, size) {
  const nodeAt = i => scenes[at].nodes.find(n => n.cell === slides[at].cells[ci] && n.item?.i === i), root = nodeAt(line).panel.i;
  const whole = !inn && sel === ci && many.length === 1, same = inn && sel === ci, again = same && inn.sel.length === 1 && inn.sel[0] === root, deep = same && inn.deep && pieceNode(inn.sel[0])?.panel.i === root;
  if (e.shiftKey && same) { inn.sel = inn.sel.includes(root) ? inn.sel.filter(i => i !== root) : [...inn.sel.filter(i => pieceNode(i)?.item.name), root]; inn.deep = false; if (!inn.sel.length) inn = null; render(); return; }
  const box = nodeAt(line).item.k === 'box'; // a white box is picked at once, never the panel under it
  if (!size) { sel = ci; many = [ci]; pic = null; inn = { sel: [deep || box ? line : root], deep: !!deep || box }; render(); }
  const n = pieceNode(inn.sel[0]), q = n.item, F = figure(), k = Deck.W / stage.clientWidth, host = q.up && pieceNode(q.up.i), x0 = e.clientX, y0 = e.clientY; let act = null, marks = null, moved = false;
  track(e, v => {
    const dx = (v.clientX - x0) * k, dy = (v.clientY - y0) * k; if (!moved && Math.hypot(dx, dy) < 6) return; moved = true; marks = newMarks(marks); const show = (z, t) => label(marks, z, t);
    if (host) { // free, in percent of what it sits on
      let z = { x: n.x + dx, y: n.y + dy, w: n.w, h: n.h }; const S = spotOf(q);
      if (!size && !v.altKey) z = snap(z, [], marks, scenes[at].nodes.filter(o => o === host || o.item?.up === q.up && o.item !== q && o.kind !== 'text' || o.item?.up === q.up && o.item !== q && o.item.k === 'box'));
      const px = (z.x - host.x) / host.w * 100, py = (z.y - host.y) / host.h * 100, p = size ? [S[0], S[1], Math.max(2, r0(S[2] + dx / host.w * 100)), ...(q.k === 'box' ? [Math.max(2, r0(S[3] + dy / host.h * 100))] : [])] : [(z.sx ? one1 : r0)(px), (z.sy ? one1 : r0)(py), ...S.slice(2)], w = p[2] / 100 * host.w;
      act = () => writeFig(Figure.place(F, q, p), size ? 'Resized.' : 'Moved.', [q.i]); show({ x: host.x + p[0] / 100 * host.w, y: host.y + p[1] / 100 * host.h, w, h: q.k === 'box' ? p[3] / 100 * host.h : w * n.h / n.w }, q.k === 'box' ? `box ${p[0]},${p[1]} ${p[2]}x${p[3]}` : `at ${p[0]},${p[1]} wide ${p[2]}`); return; }
    const [mx, my] = spot(v), to = scenes[at].nodes.find(o => o.cell === n.cell && o.panel && o.item === o.panel && o.item !== q && mx > o.x && mx < o.x + o.w && my > o.y && my < o.y + o.h);
    if (!to) { act = null; show({ x: n.x + dx, y: n.y + dy, w: n.w, h: n.h }, 'Drop on another panel'); return; }
    const u = (mx - to.x) / to.w, w = (my - to.y) / to.h, m = Math.min(u, 1 - u, w, 1 - w), side = m > .22 ? null : m === u ? 'left' : m === 1 - u ? 'right' : m === w ? 'top' : 'bottom', col = side === 'left' || side === 'right';
    if (!side) { act = () => writeFig(Figure.swap(F, q, to.item), 'Swapped. Only the letter map changed.', q.name); show(to, 'Swap'); return; }
    act = () => writeFig(Figure.move(F, q, to.item, side), col ? 'Moved to a new column.' : 'Moved to a new row.', q.name); show(col ? { x: to.x + (side === 'right' ? to.w : 0) - 4, y: to.y, w: 8, h: to.h } : { x: to.x, y: to.y + (side === 'bottom' ? to.h : 0) - 4, w: to.w, h: 8 }, col ? 'New column' : 'New row');
  }, v => {
    if (v.type !== 'pointerup') { render(); return; } const twice = !moved && !size && v.timeStamp - tap.t < 400 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12; tap = { t: moved ? 0 : v.timeStamp, x: e.clientX, y: e.clientY };
    if (twice && nodeAt(line).item.k === 'img') { inn = { sel: [line], deep: true }; render(); startCrop(); } else if (act) act(); else if (moved) render(); else if (again && !deep && !box) { inn = { sel: [line], deep: true }; render(); }
  });
}
function put(g) { const c = slides[at].cells[sel], f = figOf(c), multi = c.figs && c.figs.flat().length > 1, raw = f?.raw; apply(Deck.place(src.value, c, g, multi && f ? fi() : null), true); if (multi && f && g) { sel = -1; pic = '0,0'; find(k => k.tag && k.figs?.length === 1 && k.figs[0].length === 1 && k.figs[0][0].raw === raw); } }

const step = (f, t) => { const was = src.value; f(); if (src.value === was) return; let a = 0; while (was[a] === src.value[a]) a++; at = follow(a); sel = -1; cropping = null; $('diff').textContent = t; render(); }, undoLast = () => { if (H.canUndo()) step(H.undo, 'Undone.'); };
if ($('undo')) $('undo').onclick = undoLast;
RUN.auto = () => { const M = chosen(); if (M.length === 1 && M[0].grp == null) { put(null); return; } const keep = [...many]; commit(Deck.setPlaces(src.value, M.filter(m => m.tag && !m.tag.fill).map(cell => ({ cell, g: null }))).src); many = keep; sel = keep[0]; render(); say('Back in the layout.'); };
RUN.draw = () => { drawing = !drawing; cropping = null; sel = -1; render(); };
RUN.crop = () => cropping ? endCrop() : startCrop();
RUN.uncrop = () => { const c = slides[at].cells[sel]; if (cropping?.piece != null) { const n = pieceNode(cropping.piece); cropping = null; writeFig(Figure.crop(figure(), n.item, { l: 0, t: 0, r: 0, b: 0 }), 'Uncropped.', [n.item.i]); return; } cropping = null; apply(Deck.setCrop(src.value, c, fi(), null), true); };
const onePic = () => { const c = slides[at].cells[sel]; return many.length === 1 && pic && c?.figs && c.figs.flat().length > 1 ? c : null; };
function del() { const M = chosen(); if (!M.length) return; const r = Deck.remove(src.value, M, onePic() ? fi() : null); sel = -1; many = []; commit(r.src); say('Deleted. The picture file is untouched.'); }
function dup() { const M = chosen(), c = M[0]; if (!M.length) return; if (M.length === 1 && c.figs && !Deck.isFig(c) && !(c.grid?.float && c.figs.flat().length === 1)) { doSpan(Deck.twin(src.value, c, fi()), 'Duplicated.', (() => { const { ri, ci } = fi(); return ri + ',' + (ci + 1); })()); return; } copy(); paste(); say('Duplicated.'); }
function copy() { const M = chosen(), c = onePic(); if (!M.length) return; if (inn) { const q = pieceNode(inn.sel[0]).item; if (inn.sel.length > 1 || q.k !== 'img') { say('Only one picture at a time can be copied out of a figure. Duplicate works on anything inside it.'); return; } clip = { text: (q.crop ? '{' + Deck.cropToTag(q.crop) + '}\n' : '') + `![${q.src.replace(/\.\w+$/, '')}](${q.src})`, slide: at, n: 0 }; say('Copied.'); return; } clip = { text: c ? Deck.dump(src.value, [{ figs: [[c.figs[fi().ri][fi().ci]]] }]) : null, src: src.value, cells: M, tight: sameGroup(M), slide: at, n: 0 }; say('Copied.'); }
function paste() { if (!clip) return; if (clip.slide === at) clip.n++; else { clip.slide = at; clip.n = 0; } const t = (clip.text ?? Deck.dump(clip.src, clip.cells, clip.n * 3, clip.tight)).trim(), C = Deck.parse(t)[0].cells, r = C.length === 1 && !C[0].tag && !Deck.isFig(C[0]) && C[0].figs?.length === 1 && C[0].figs[0], figs = r && !r.cap && !r.some(f => f.cap) ? [...r] : null;
  doSpan(figs ? Deck.addPictures(src.value, slides[at], figs) : Deck.insert(src.value, slides[at], t), 'Pasted.'); }
RUN.dup = () => inn ? INNER.dup[1]() : dup(); RUN.del = () => inn ? INNER.del[1]() : del();
RUN.group = () => { if (inn) { INNER.group[1](); return; } const M = chosen(); const alone = M.map(cell => ({ cell, g: freeOf(rectOf(cell)) })); doSpan(Deck.group(src.value, alone), 'Grouped. No blank line between blocks means one group.'); };
RUN.ungroup = () => { if (inn) { INNER.ungroup[1](); return; } const M = chosen(); if (M.length > 1) { doSpan(Deck.ungroup(src.value, M), 'Ungrouped. Blank lines between the blocks again.'); return; }
  const c = M[0], N = scenes[at].nodes.filter(n => n.cell === c), places = c.figs.map((r, ri) => r.map((f, ci) => { const n = N.find(z => z.fig === f), cap = N.find(z => z.caption && Math.abs(z.x - n.x) < 2 && z.y > n.y && z.y - n.y - n.h < 12); return Deck.free(one1(n.x / 12.8), one1(n.y / 7.2), one1(n.w / 12.8), Math.ceil(((cap ? cap.y + cap.h : n.y + n.h) - n.y) / 7.2 * 10 + 1) / 10); }));
  const under = c.figs.map((r, ri) => { const q = r.cap && r.length > 1 && N.find(z => z.caption && z.y > N.find(n => n.fig === r[0]).y && Math.abs(z.x - N.find(n => n.fig === r[0]).x) < 2); return q ? Deck.free(one1(q.x / 12.8), one1(q.y / 7.2), one1(q.w / 12.8), one1(q.h / 7.2 + .4)) : null; });
  c.figs.forEach((r, ri) => { if (under[ri]) { const n = N.find(z => z.fig === r[0]); places[ri][0] = Deck.free(one1(n.x / 12.8), one1(n.y / 7.2), one1(n.w / 12.8), Math.ceil(n.h / 7.2 * 10 + 1) / 10); } });
  doSpan(Deck.explode(src.value, c, places, under), 'Ungrouped. Each picture stays where it was.'); };
function restack(dir) { const q = neighbour(dir); if (!q) return; const up = dir > 0, r = Deck.swap(src.value, up ? q.me : q.it, up ? q.it : q.me), mine = up ? r.second : r.first; sel = -1; commit(r.src); pickRange(mine.from, mine.to); say(up ? 'Brought forward. Later in the text means on top.' : 'Sent back. Earlier in the text means underneath.'); }
RUN.front = () => inn ? INNER.front[1]() : restack(1); RUN.behind = () => inn ? INNER.behind[1]() : restack(-1);
RUN.foot = () => put('footer');
RUN.bleed = () => { const g = { ...slides[at].cells[sel].grid }; if (!g.w) return; g.bleed = !g.bleed; put(g); };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), overlay = (cls, z) => { const q = el('div', cls); Object.assign(q.style, { left: z.x + 'px', top: z.y + 'px', width: z.w + 'px', height: z.h + 'px' }); return q; };
const toGrid = z => { const w = clamp(Math.round((z.w + 24) / Deck.cw), 1, 12), h = clamp(Math.ceil((z.h + 24) / Deck.rh - .05), 1, 8); return { c: clamp(Math.round((z.x - Deck.MX) / Deck.cw) + 1, 1, 13 - w), r: clamp(Math.round((z.y - Deck.MY) / Deck.rh) + 1, 1, 9 - h), w, h }; };
const label = (box, z, t) => { const q = overlay('ghost', z); q.append(Object.assign(el('b'), { textContent: t })); if (z.x > 960 && z.w < 300) Object.assign(q.firstChild.style, { left: 'auto', right: 0 }); if (z.y < 0) q.firstChild.style.top = -z.y + 'px'; box.append(q); };
function track(e, move, up) { if (still) return; stage.setPointerCapture(e.pointerId); const end = v => { stage.removeEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel']) stage.removeEventListener(t, end); up(v); }; stage.addEventListener('pointermove', move); stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end); }
const spot = v => { const b = stage.getBoundingClientRect(), k = Deck.W / b.width; return [(v.clientX - b.left) * k, (v.clientY - b.top) * k]; };
const newMarks = old => { old?.remove(); const m = el('div', 'marks'); stage.firstElementChild.append(m); return m; };
// Snap a moving box to the edges and centres of what is on the slide, and to the margins
function snap(z, skip, marks, only) {
  const T = only || scenes[at].nodes.filter(n => !skip.includes(n.cell) && !n.back), out = { ...z, sx: false, sy: false };
  for (const [p, s, lines, flag] of [['x', 'w', [...(only ? [] : [64, 640, 1216]), ...T.flatMap(n => [n.x, n.x + n.w / 2, n.x + n.w])], 'sx'], ['y', 'h', [...(only ? [] : [56, 360, 664]), ...T.flatMap(n => [n.y, n.y + n.h / 2, n.y + n.h])], 'sy']]) {
    let best = 7, hit = null; for (const l of lines) for (const f of [0, .5, 1]) { const d = l - (z[p] + z[s] * f); if (Math.abs(d) < best) { best = Math.abs(d); hit = [l, d]; } }
    if (hit) { out[p] = z[p] + hit[1]; out[flag] = true; marks.append(overlay('guide', p === 'x' ? { x: hit[0] - 1, y: 0, w: 2, h: 720 } : { x: 0, y: hit[0] - 1, w: 1280, h: 2 })); }
  }
  return out;
}
// Near an edge the slide makes room, in words
function edge(mx, my, z, text) {
  const near = (n, list) => list.reduce((a, b) => Math.abs(b - n) < Math.abs(a - n) ? b : a), L = mx < 44, Q = mx > 1236, U = my < 36, D = my > 684 && !text; if (!(L || Q || U || D)) return null;
  if ((L || Q) && (U || D)) return { c: L ? 1 : 7, r: U ? 1 : 5, w: 6, h: 4, bleed: false };
  if (L || Q) { const w = near((z.w + 24) / Deck.cw, [3, 4, 6, 8, 9]); return { c: L ? 1 : 13 - w, r: 1, w, h: 8, bleed: false }; }
  const h = near((z.h + 24) / Deck.rh, [2, 4, 6]); return { c: 1, r: U ? 1 : 9 - h, w: 12, h, bleed: false };
}
const MAC = /Mac/.test(navigator.platform);
stage.addEventListener('pointerdown', e => { if (!e.target.closest('textarea')) say(''); if (!e.button && !(MAC && e.ctrlKey)) down(e); }); // Ctrl+click on a Mac is a right click
function down(e) {
  if (e.target.closest('textarea')) return;
  let target = e.target; const typing = stage.querySelector('textarea'); if (typing) { typing.finish(); target = root.elementFromPoint(e.clientX, e.clientY); if (!stage.contains(target)) target = stage; } // the slide was redrawn, so look again at what is under the pointer
  if (cropping) { e.preventDefault(); endCrop(); return; }
  if (drawing) { e.preventDefault(); src.blur(); const [x, y] = spot(e); let z = null, m = null;
    track(e, v => { const [a, b] = spot(v); z = { x: Math.min(a, x), y: Math.min(b, y), w: Math.abs(a - x), h: Math.abs(b - y) }; m = newMarks(m); m.append(overlay('draft', z)); },
      v => { drawing = false; if (v.type !== 'pointerup') { render(); return; } if (!z || z.w < 8 && z.h < 8) z = { x, y, w: 192, h: 108 }; if (boxOnPanel(x, y, z)) return; doSpan(Deck.insert(src.value, slides[at], '{box ' + Deck.gridToTag(Deck.free(Math.round(z.x / 12.8), Math.round(z.y / 7.2), Math.max(1, Math.round(z.w / 12.8)), Math.max(1, Math.round(z.h / 7.2)))) + '}')); say('Drew a white box. Group it with a picture to keep them together.'); }); return; }
  if (inn && target.dataset.f && target.classList.contains('h')) { e.preventDefault(); figureDown(e, sel, +target.dataset.f, true); return; }
  const hit = target.closest('.n'); if (!hit) { sel = -1; render(); H.focus?.(); return; }
  if (hit.dataset.f && !(e.shiftKey && sel >= 0 && !inn)) { e.preventDefault(); src.blur(); root.activeElement?.closest?.('#stage')?.blur?.(); H.focus?.(); figureDown(e, +hit.dataset.i, +hit.dataset.f, false); return; }
  const size = target.classList.contains('h'), i = +hit.dataset.i, p = hit.dataset.p || null; e.preventDefault(); src.blur(); root.activeElement?.closest?.('#stage')?.blur?.(); H.focus?.();
  if (i < 0) { const r = scenes[at].nodes.find(z => z.refs)?.refs.find(z => !z.missing); sel = -1; render(); if (r) { reveal(r.start); say('References come from the footnotes in the text. They are shown on every slide that cites them.'); } return; }
  let cell = slides[at].cells[i]; const all = slides[at].cells, was = many.includes(i), wasPic = was && pic === p, placedRow = cell.grid?.float && cell.figs?.flat().length > 1;
  inn = null;
  if (e.shiftKey) { const G = mates(cell).map(c => all.indexOf(c)); many = was ? many.filter(j => !G.includes(j)) : [...many, ...G]; sel = many[0] ?? -1; pic = null; render(); return; }
  if (!size && !was) { many = mates(cell).map(c => all.indexOf(c)); sel = i; pic = many.length > 1 || placedRow ? null : p; render(); }
  else if (!size && many.length === 1 && !wasPic && !placedRow) { pic = p; render(); }
  cell = slides[at].cells[i]; // a render parses the text again
  const nodes = scenes[at].nodes, k = Deck.W / stage.clientWidth, x0 = e.clientX, y0 = e.clientY, clickAgain = () => { if (was && !size) { if (many.length === 1 && Deck.isFig(cell)) { const f = root.elementsFromPoint(x0, y0).find(q => q.dataset?.f && stage.contains(q)); if (f) { const n = scenes[at].nodes.find(q => q.cell === cell && q.item?.i === +f.dataset.f), box = n.item.k === 'box'; inn = { sel: [box ? n.item.i : n.panel.i], deep: box }; render(); } return; } if (many.length > 1 && cell.grp != null) { many = [i]; sel = i; pic = placedRow ? null : p; render(); } else if (many.length === 1 && placedRow) { pic = p; render(); } } };
  const wholeRow = placedRow && !(wasPic && pic), M = chosen();
  if (many.length > 1 || cell.grid?.float && !(placedRow && !wholeRow)) { // placed things move freely, together, and never rearrange the rest
    const R = M.map(rectOf), px = R.map(q => ({ x: q.x * 12.8, y: q.y * 7.2, w: q.w * 12.8, h: q.h * 7.2 })), U = { x: Math.min(...px.map(q => q.x)), y: Math.min(...px.map(q => q.y)) }; U.w = Math.max(...px.map(q => q.x + q.w)) - U.x; U.h = Math.max(...px.map(q => q.y + q.h)) - U.y;
    const ratio = size && cell.figs ? R[0].h / R[0].w : 0; let marks = null, out = null;
    track(e, v => {
      const dx = (v.clientX - x0) * k, dy = (v.clientY - y0) * k; if (!marks && Math.hypot(dx, dy) < 5) return; marks = newMarks(marks); const [mx, my] = spot(v);
      if (size) { const w = Math.max(1, Math.round((px[0].w + dx) / 12.8)), h = ratio ? Math.ceil(w * ratio * 10) / 10 : Math.max(1, Math.round((px[0].h + dy) / 7.2)); out = [Deck.free(R[0].x, R[0].y, w, h)]; label(marks, Deck.gridRect(out[0]), '{' + Deck.gridToTag(out[0]) + '}'); return; }
      const room = M.length === 1 && !v.altKey && !cell.tag?.fill && edge(mx, my, U, !cell.figs); if (room) { out = [room]; label(marks, Deck.gridRect(room), 'Make room {' + Deck.gridToTag(room) + '}'); return; }
      let z = { ...U, x: U.x + dx, y: U.y + dy }; if (!v.altKey) z = snap(z, M, marks); const ddx = (z.x - U.x) / 12.8, ddy = (z.y - U.y) / 7.2, rx = z.sx ? one1 : Math.round, ry = z.sy ? one1 : Math.round, X = rx(U.x / 12.8 + ddx) - U.x / 12.8, Y = ry(U.y / 7.2 + ddy) - U.y / 7.2;
      out = R.map(q => Deck.free(one1(q.x + X), one1(q.y + Y), q.w, q.h)); out.forEach((g, j) => label(marks, Deck.gridRect(g), j ? '' : M.length > 1 ? 'Move ' + M.length + ' together' : '{' + (cell.tag?.fill ? 'box ' : '') + Deck.gridToTag(g) + '}'));
    }, v => { if (v.type !== 'pointerup' || !out) { if (marks) render(); else if (v.type === 'pointerup') clickAgain(); return; } const r = Deck.setPlaces(src.value, M.map((cell, j) => ({ cell, g: out[j] }))), S = [...many], q = pic; commit(r.src, r.put || null, M[0].start); many = S; sel = S[0]; pic = q; render(); if (M.length > 1) say('Moved together.'); });
    return;
  }
  let node = nodes.find(z => z.cell === cell && (!p || p === z.ri + ',' + z.ci)); if (!node) return; if (Deck.isFig(cell)) node = { ...node, ...node.group, fig: null };
  const alone = !cell.figs || cell.figs.flat().length === 1;
  const from = alone && cell.grid ? Deck.gridRect(cell.grid) : { x: node.x, y: node.y, w: node.w, h: node.h }, g0 = alone && cell.grid || toGrid(from), bleed = alone && cell.grid?.bleed;
  let act = null, marks = null;
  track(e, v => {
    const dx = (v.clientX - x0) * k, dy = (v.clientY - y0) * k; if (!marks && Math.hypot(dx, dy) < 8) return;
    const [mx, my] = spot(v); marks = newMarks(marks); const tag = (z, t) => label(marks, z, t);
    const over = size || v.altKey ? null : nodes.find(z => z !== node && !(z.item && z.cell === cell) && !z.back && !z.cell?.grid?.float && !z.caption && !z.small && mx > z.x && mx < z.x + z.w && my > z.y && my < z.y + z.h);
    // 1. picture on picture: same row. 2. flowing block on flowing block: reorder. 3. by an edge: make room. 4. anywhere else: on top.
    if (!size && !v.altKey && !cell.figs && !node.table && my > Deck.H - 40) { act = { t: 'pin', g: 'footer' }; tag({ x: 64, y: Deck.H - 46, w: 1152, h: 30 }, 'Footer, small print'); if (marks.lastChild) marks.lastChild.firstChild.style.top = '-36px'; }
    else if (over?.fig && node.fig) {
      const u = (mx - over.x) / over.w, w = (my - over.y) / over.h, side = w < .22 ? 'top' : w > .78 ? 'bottom' : u < .5 ? 'left' : 'right', t = 6;
      const Z = side === 'left' ? { x: over.x - 10, y: over.y, w: t, h: over.h } : side === 'right' ? { x: over.x + over.w + 4, y: over.y, w: t, h: over.h } : { x: over.group.x, y: side === 'top' ? over.y - 10 : over.y + over.h + 4, w: over.group.w, h: t };
      act = { t: 'join', to: over, side }; tag(Z, side === 'left' || side === 'right' ? 'Same row' : 'New row');
    } else if (over && !cell.grid && !cell.footer && !isTitle(cell) && !over.cell.grid && over.cell !== cell && alone) {
      const after = isTitle(over.cell) || Math.abs(over.box.w - Deck.W) > 200 && over.box.w < 1100 ? mx > over.box.x + over.box.w / 2 : my > over.y + over.h / 2, side = over.box.w < 1100;
      act = { t: 'order', to: over, after }; tag(side ? { x: after ? over.box.x + over.box.w + 6 : over.box.x - 14, y: over.y, w: 6, h: Math.max(over.h, 80) } : { x: over.x, y: after ? over.y + over.h + 6 : over.y - 12, w: over.w, h: 6 }, after ? 'Move after, still automatic' : 'Move before, still automatic');
    } else {
      const z = { ...from, x: from.x + dx, y: from.y + dy }, room = !size && !v.altKey && edge(mx, my, from, !cell.figs); let g;
      if (room) g = room;
      else if (size && cell.grid) { g = Deck.norm({ c: g0.c, r: g0.r, w: clamp(g0.w + Math.round(dx / Deck.cw), 1, 13 - g0.c), h: clamp(g0.h + Math.round(dy / Deck.rh), 1, 9 - g0.r), bleed }); for (let c = 1; c <= 12; c++) for (let r = 1; r <= 8; r++) marks.append(overlay('gridl', Deck.gridRect({ c, r, w: 1, h: 1 }))); }
      else {
        const cap = cell.figs && nodes.find(n => n.caption && n.cell === cell && Math.abs(n.x - node.x) < 2 && n.y > node.y && n.y - node.y - node.h < 12), whole = cell.figs ? node.h + (cap ? cap.y + cap.h - node.y - node.h : 0) : node.h;
        const q = size ? { ...node, w: Math.max(40, node.w + dx) } : { ...node, ...(({ x, y }) => ({ x, y }))(z) }, s = size || v.altKey ? q : snap({ x: node.x + dx, y: node.y + dy, w: node.w, h: node.h }, [cell], marks), w = Math.max(2, Math.round(q.w / 12.8)), h = cell.figs ? Math.ceil(whole * w * 12.8 / node.w / 7.2 + .1) : size ? Math.max(3, Math.round((node.h + dy) / 7.2)) : Math.ceil(node.h / 7.2 + .5);
        g = Deck.free((s.sx || size ? one1 : Math.round)(s.x / 12.8), (s.sy || size ? one1 : Math.round)(s.y / 7.2), w, h);
      }
      act = { t: 'pin', g }; tag(Deck.gridRect(g), (g.float ? 'On top {' : 'Make room {') + Deck.gridToTag(g) + '}');
    }
  }, v => {
    if (v.type !== 'pointerup' || !act) { if (marks) render(); else if (v.type === 'pointerup') clickAgain(); return; }
    if (act.t === 'join') { apply(Deck.join(src.value, cell, fi(), act.to.cell, { ri: act.to.ri, ci: act.to.ci }, act.side)); $('diff').textContent = 'Rearranged. The row does the aligning, so no position was written.'; }
    else if (act.t === 'order') { apply(Deck.reorder(src.value, cell, act.to.cell, act.after)); $('diff').textContent = 'Reordered the text. No position was written.'; }
    else put(act.g);
  });
}
stage.addEventListener('dblclick', () => {
  const c = slides[at].cells[sel]; if (!c || cropping || Deck.isFig(c)) return; if (c.figs) { if (figOf(c)) startCrop(); return; } editBlock();
});
// A box to type in, over the slide. `done` gets the text once, when it is left with Escape, a click elsewhere, or Enter in a heading.
function typeHere(name, value, size, box, done) {
  const t = el('textarea'); t.value = value; t.setAttribute('aria-label', name); t.style.fontSize = clamp(size, 15 * Deck.W / stage.clientWidth, 48) + 'px'; Object.assign(t.style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' });
  let left = false; const end = () => { if (left) return; left = true; if (t.value !== value && t.value.trim()) done(t.value.trimEnd()); else render(); };
  t.finish = t.onblur = end; t.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape' || e.key === 'Enter' && !e.shiftKey && /^#{1,6} [^\n]*$/.test(t.value)) { e.preventDefault(); end(); H.focus?.(); } }; stage.firstElementChild.append(t); t.focus(); return t;
}
function editBlock() { // type on the slide
  const c = slides[at].cells[sel], n = scenes[at].nodes.find(z => z.cell === c), body = src.value.slice(c.body, Math.max(c.body, c.end)), empty = c.body > c.end, was = src.value;
  return typeHere('Edit block', body, n.paras?.[0]?.size || 0, { x: Math.min(n.x, 800) - 10, y: Math.min(n.y, 480) - 10, w: Math.max(n.w, 420), h: Math.max(200, Math.min(n.h, 400)) }, v => {
    let a = empty ? c.end : c.body; const now = src.value; if (now !== was) { a = body ? now.indexOf(body) : -1; if (a < 0 || now.indexOf(body, a + 1) >= 0) { render(); say('The note changed while you were typing, so these words were not saved: ' + v); return; } }
    commit(now.slice(0, a) + (empty ? '\n' : '') + v + now.slice(a + body.length), null, a);
  });
}
// Nothing is written until there are words, so changing your mind leaves the note alone
RUN.addtext = () => { drawing = false; cropping = null; sel = -1; render(); say(''); const i = at; typeHere('New text', '', 28, { x: 64, y: 260, w: 1152, h: 200 }, v => { const S = Deck.parse(src.value); at = Math.min(i, S.length - 1); doSpan(Deck.addText(src.value, S[at], v), 'Added text. Drag it to place it.'); }).placeholder = 'Type here. Start a line with "- " for a list.'; };
stage.addEventListener('keydown', e => { const n = e.target.closest('.n'); if (n && e.key === 'Enter' && !cropping && n.dataset.i >= 0) { e.stopPropagation(); const c = slides[at].cells[+n.dataset.i]; many = mates(c).map(q => slides[at].cells.indexOf(q)); sel = +n.dataset.i; pic = many.length > 1 ? null : n.dataset.p || null; render(); H.focus?.(); } });
// ---------- whole slides, from the strip ----------
const turn = i => { say(''); at = clamp(i, 0, slides.length - 1); sel = -1; cropping = null; render(); reveal(slides[at].start); $('thumbs').children[at].focus({ preventScroll: true }); };
function slideEdit(r, t) { if (!r) { say('This slide leaves a code block or a comment open, so moving it would swallow its neighbours. Close it in the text first.'); return false; } cropping = null; drawing = false; sel = -1; at = r.at; commit(r.src); reveal(slides[at].start); say(t); return true; }
const moveTo = i => { if (i !== at && slides[i]) slideEdit(Deck.moveSlide(src.value, at, i), `Moved to slide ${i + 1}.`); };
RUN.newslide = () => { if (!slideEdit(Deck.addSlide(src.value, at), 'Added a slide.')) return; many = []; sel = 0; render(); const t = editBlock(); t?.setSelectionRange(3, t.value.length); };
RUN.dupslide = () => slideEdit(Deck.copySlide(src.value, at), 'Duplicated the slide.');
RUN.delslide = () => slideEdit(Deck.removeSlide(src.value, at), `Deleted slide ${at + 1}. Undo brings it back.`);
$('thumbs').addEventListener('pointerdown', e => {
  let b = e.target.closest('button'), from; const strip = $('thumbs'); if (!b || e.button || MAC && e.ctrlKey) return; from = [...strip.children].indexOf(b); const x0 = e.clientX, y0 = e.clientY, typing = stage.querySelector('textarea');
  if (typing) { const n = slides.length, was = at; typing.finish(); if (from > was) from += slides.length - n; b = strip.children[from]; } // saving the words redraws the strip, so do it before the press, not in the middle of it
   let to = null, line = null, timer = 0, x = x0, y = y0;
  const place = () => { const k = [...strip.children].filter(q => q !== line); let i = k.findIndex(q => { const r = q.getBoundingClientRect(); return y < r.top - 5 || y < r.bottom + 5 && x < r.left + r.width / 2; }); if (i < 0) i = k.length; to = i > from ? i - 1 : i; const q = k[Math.min(i, k.length - 1)]; line.style.left = (i < k.length ? q.offsetLeft - 8 : q.offsetLeft + q.offsetWidth + 4) + 'px'; line.style.top = q.offsetTop + 'px'; };
  const move = v => { x = v.clientX; y = v.clientY; if (!line) { if (Math.hypot(x - x0, y - y0) < 6) return; strip.setPointerCapture(e.pointerId); line = el('i', 'drop'); strip.append(line); b.classList.add('lifted'); timer = setInterval(() => { const r = strip.getBoundingClientRect(), d = x < r.left + 40 ? -14 : x > r.right - 40 ? 14 : 0; const u = y < r.top + 30 ? -10 : y > r.bottom - 30 ? 10 : 0; if (d || u) { strip.scrollLeft += d; strip.scrollTop += u; place(); } }, 30); } place(); };
  const end = v => { for (const [n, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) strip.removeEventListener(n, f); clearInterval(timer); if (!line) { if (typing && v.type === 'pointerup') turn(from); return; } line.remove(); b.classList.remove('lifted'); if (v.type !== 'pointerup') return; if (at !== from) { at = from; sel = -1; render(); } moveTo(to); strip.children[at].focus({ preventScroll: true }); };
  strip.addEventListener('pointermove', move); strip.addEventListener('pointerup', end); strip.addEventListener('pointercancel', end);
});
function stripKey(K, mod, go) {
  const d = { arrowleft: -1, arrowup: -1, arrowright: 1, arrowdown: 1 }[K];
  if (d) { go(() => mod ? moveTo(at + d) : turn(at + d)); return true; }
  if (K === 'backspace' || K === 'delete') { go(() => press('delslide')); return true; } if (mod && K === 'd') { go(() => press('dupslide')); return true; }
  return false;
}
function key(e) {
  if (e.composedPath()[0].closest?.('textarea,input')) return; const mod = e.metaKey || e.ctrlKey, K = e.key.toLowerCase(), go = f => { e.preventDefault(); f(); };
  if (cropping) { if (K === 'escape') go(() => endCrop(true)); else if (K === 'enter') go(() => endCrop()); return; }
  if (mod && K === 'z' && !e.shiftKey) return go(undoLast); if (mod && H.redo && (K === 'z' || K === 'y')) return go(() => step(H.redo, 'Redone.'));
  if ($('thumbs').contains(root.activeElement) && stripKey(K, mod, go)) return;
  if (mod && K === 'm') return go(() => press('newslide'));
  if (K === 'escape') return go(() => { drawing = false; if (inn) inn = null; else sel = -1; render(); });
  if (mod && K === 'g') return go(() => press(e.shiftKey ? 'ungroup' : 'group')); // also with nothing selected, or Obsidian opens its graph
  const M = chosen(); if (!M.length) return;
  if (mod && K === 'd') return go(() => press('dup'));
  if (mod && K === 'arrowup') return go(() => press('front')); if (mod && K === 'arrowdown') return go(() => press('behind'));
  if (K === 'backspace' || K === 'delete') return go(() => press('del'));
  const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[K];
  if (d && !mod && inn) { const n = pieceNode(inn.sel[0]); if (inn.sel.length === 1 && n.item.up) go(() => { const p = spotOf(n.item); writeFig(Figure.place(figure(), n.item, [p[0] + d[0], p[1] + d[1], ...p.slice(2)]), 'Moved.', [n.item.i]); }); return; }
  if (d && !mod && M.every(m => m.grid?.float)) go(() => { const keep = [...many], q = pic; commit(Deck.setPlaces(src.value, M.map(cell => { const r = rectOf(cell); return { cell, g: Deck.free(one1(r.x + d[0]), one1(r.y + d[1]), r.w, r.h) }; })).src); many = keep; sel = keep[0]; pic = q; render(); });
}
// The clipboard carries the Markdown of what was copied, so it can also be pasted into the text.
function copied(e) { if (e.composedPath()[0].closest?.('textarea,input') || !chosen().length || String(getSelection())) return false; clip = null; copy(); if (!clip) return false; e.clipboardData.setData('text/plain', clip.text ?? Deck.dump(clip.src, clip.cells, 0, clip.tight)); e.preventDefault(); if (e.type === 'cut') press('del'); return true; }
function pasted(e) { if (e.composedPath()[0].closest?.('textarea,input')) return false; const f = [...e.clipboardData.files].filter(z => /^image\//.test(z.type)); if (f.length) { e.preventDefault(); addFiles(f); return true; } if (clip) { e.preventDefault(); paste(); return true; } return false; }
if ($('open')) $('open').onchange = async e => { const f = e.target.files[0]; if (!f) return; let s = null; try { s = await sourceFromPptx(await f.arrayBuffer()); } catch {} if (s) { at = 0; sel = -1; commit(Deck.upgrade(s)); $('diff').textContent = 'Opened the Markdown stored inside ' + f.name + '.'; } else $('diff').textContent = f.name + ' has no Markdown inside, so there is nothing to open.'; e.target.value = ''; };
async function addFiles(files) {
  for (const f of files) { if (f.type && !/^image\//.test(f.type)) continue; try { const tok = await H.addFile(f); doSpan(Deck.addPictures(src.value, slides[at], Deck.imageTokens(tok)), 'Added ' + f.name + '.'); } catch (x) { say('Could not add ' + f.name + '. ' + (x.message || '')); } }
}
$('add').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; H.focus?.(); };
stage.addEventListener('dragover', e => e.preventDefault()); stage.addEventListener('drop', e => { e.preventDefault(); addFiles(H.dropped?.(e) || [...e.dataTransfer.files]); });
const exportDeck = () => toPptx(slides, scenes, images, src.value);
RUN.save = async () => { const b = $('save'); b.disabled = true; try { await H.ready?.(); say(await H.save(await exportDeck())); } catch (x) { say('Export did not finish: ' + (x.message || x)); } b.disabled = false; };
// A pressed button is often hidden by what it did. The keyboard goes back to the slide, unless it already moved on to a thumbnail or a text box.
root.addEventListener('click', e => { const b = e.target.closest?.('button'), a = root.activeElement; if (b && !$('thumbs').contains(b) && !$('thumbs').contains(a) && a?.tagName !== 'TEXTAREA' && (e.detail || b.hidden || b.disabled)) H.focus?.(); });
const sizes = new ResizeObserver(scale); sizes.observe(stage);
// The text changed outside the slide. `pos` is where the cursor is, if it is known.
const follow = p => { const s = Deck.parse(src.value), i = s.findIndex(q => p <= q.end); return i < 0 ? s.length - 1 : i; };
return { render, key, copied, pasted, exportDeck, addFiles, destroy: () => sizes.disconnect(), get at() { return at; }, goto(i) { at = i; sel = -1; cropping = null; render(); },
  changed(p) { if (p != null) at = follow(p); sel = -1; cropping = null; render(); }, cursor(p) { const i = follow(p); if (i !== at) { at = i; sel = -1; cropping = null; render(); } } };
}
