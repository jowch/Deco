// The core: Markdown -> cells -> solved boxes -> (HTML | PPTX), and box -> Markdown.
// No Obsidian or DOM dependency except measure(), which the caller supplies.
import { Figure } from './figure.js';
export const Deck = (() => {
  const W = 1280, H = 720, MX = 64, MY = 56, COLS = 12, ROWS = 8, GUT = 24;
  const cw = (W - 2 * MX + GUT) / COLS, rh = (H - 2 * MY + GUT) / ROWS;
  const FONT = 'Arial', MONO = 'Courier New';
  const CAPS = 19, SIZE = { ref: 16, h1: 60, h2: 42, h3: 27, p: 25, li: 25, quote: 34, table: 21, cap: CAPS };
  const LH = { ref: 1.3, cap: 1.35, h1: 1.05, h2: 1.1, h3: 1.2, p: 1.35, li: 1.3, quote: 1.25, table: 1.3 };
  const MIN_K = 0.75; // body text never goes under ~14pt on a 13.33in slide

  // ---------- tags ----------
  // Where, on the line above a block:  {right 1/3}  {top left}  {left bleed}  {full}  {58,25 40x50}  {footer}
  // Words make room for the block; numbers put it on top of the slide, later in the text over earlier.
  // A white box, on a line of its own:  {box 10,20 8x6}
  // Trim, on the line above a row of pictures, one slot each:  {crop top 20 | crop 3,9 44x37}
  // A figure built from pieces:        a ```figure block, read by figure.js. To the layout it is one picture.
  // Numbers are always percent: of the slide for a place, of the picture for a trim.
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pct = n => Math.round(n * 100);
  const colL = c => (MX + (c - 1) * cw) / W, colR = c => (MX + c * cw - GUT) / W, rowT = r => (MY + (r - 1) * rh) / H, rowB = r => (MY + r * rh - GUT) / H;
  function parseTag(body) {
    const b = body.trim(); let m;
    if (b === 'footer') return { footer: true, placed: true };
    if ((m = b.match(/^crop((?:\s+(?:left|top|right|bottom)\s+\d+(?:\.\d)?)+)$/))) {
      const c = { l: 0, t: 0, r: 0, b: 0 }; for (const q of m[1].matchAll(/(\w)\w*\s+([\d.]+)/g)) c[q[1]] = +q[2];
      return c.l + c.r > 95 || c.t + c.b > 95 ? null : { crop: c };
    }
    if ((m = b.match(/^crop\s+([\d.]+),\s*([\d.]+)\s+([\d.]+)x([\d.]+)$/))) { const [x, y, w, h] = m.slice(1).map(Number); return w && h && x + w <= 100.5 && y + h <= 100.5 ? { crop: { l: x, t: y, r: Math.max(0, +(100 - x - w).toFixed(1)), b: Math.max(0, +(100 - y - h).toFixed(1)) } } : null; } // the part to keep
    if ((m = b.match(/^(box\s+)?(-?[\d.]+),\s*(-?[\d.]+)\s+([\d.]+)x([\d.]+)$/)) && +m[4] && +m[5] && m.slice(2).every(v => !isNaN(v))) return { box: m.slice(2).map(Number), fill: !!m[1], placed: true };
    if (b === 'full') return { full: true, placed: true };
    if ((m = b.match(/^(?:(left|right)|(top|bottom)(?:\s+(left|right))?)(?:\s+(\d)\/(\d))?(\s+bleed)?$/)) && (!m[4] || +m[4] < +m[5])) return { side: m[1] || m[3], vert: m[2], f: m[4] ? m[4] / m[5] : .5, bleed: !!m[6], placed: true };
    return null; // not a tag: leave the braces as ordinary text
  }
  const near = (v, n, at) => { for (let i = 1; i <= n; i++) if (Math.abs(at(i) * 100 - v) <= .51) return i; return 0; };
  function tagToGrid(t) {
    if (t.box) {
      const [x, y, w, h] = t.box, c = near(x, COLS, colL), c2 = near(x + w, COLS, colR), r = near(y, ROWS, rowT), r2 = near(y + h, ROWS, rowB);
      if (c && r && c2 >= c && r2 >= r) return { c, r, w: c2 - c + 1, h: r2 - r + 1, bleed: false, float: true }; // whole percents land back on the grid line they came from
      const c0 = clamp(Math.floor((x / 100 * W - MX) / cw + .1) + 1, 1, COLS), r0 = clamp(Math.floor((y / 100 * H - MY) / rh + .1) + 1, 1, ROWS);
      const c1 = clamp(Math.ceil(((x + w) / 100 * W - MX) / cw - .1), c0, COLS), r1 = clamp(Math.ceil(((y + h) / 100 * H - MY) / rh - .1), r0, ROWS);
      return { c: c0, r: r0, w: c1 - c0 + 1, h: r1 - r0 + 1, bleed: false, float: true, free: { x, y, w, h } };
    }
    if (t.full) return { c: 1, r: 1, w: COLS, h: ROWS, bleed: true };
    let c = 1, r = 1, w = COLS, h = ROWS;
    if (t.side) { w = clamp(Math.round(COLS * t.f), 1, COLS); if (t.side === 'right') c = COLS - w + 1; }
    if (t.vert) { h = clamp(Math.round(ROWS * (t.side ? .5 : t.f)), 1, ROWS); if (t.vert === 'bottom') r = ROWS - h + 1; }
    return { c, r, w, h, bleed: t.bleed };
  }
  // The reverse: a dropped box becomes the shortest tag a person would have typed.
  function gridToTag(g) {
    if (g.free) { const f = g.free; return `${f.x},${f.y} ${f.w}x${f.h}`; }
    const b = g.bleed ? ' bleed' : '', F = { 3: ' 1/4', 4: ' 1/3', 6: '', 8: ' 2/3', 9: ' 3/4' }, V = { 2: ' 1/4', 4: '', 6: ' 3/4' };
    if (g.w === COLS && g.h === ROWS) return 'full';
    if (g.h === ROWS && g.w in F) { if (g.c === 1) return 'left' + F[g.w] + b; if (g.c + g.w === COLS + 1) return 'right' + F[g.w] + b; }
    if (g.w === COLS && g.h in V) { if (g.r === 1) return 'top' + V[g.h] + b; if (g.r + g.h === ROWS + 1) return 'bottom' + V[g.h] + b; }
    if (g.w === 6 && g.h === 4 && (g.c === 1 || g.c === 7) && (g.r === 1 || g.r === 5)) return (g.r === 1 ? 'top ' : 'bottom ') + (g.c === 1 ? 'left' : 'right') + b;
    const x = pct(colL(g.c)), y = pct(rowT(g.r)); return `${x},${y} ${pct(colR(g.c + g.w - 1)) - x}x${pct(rowB(g.r + g.h - 1)) - y}`;
  }
  const norm = g => tagToGrid(parseTag(gridToTag(g))); // what a box becomes once it is written down
  function gridRect(g) {
    if (g.free) return { x: g.free.x / 100 * W, y: g.free.y / 100 * H, w: g.free.w / 100 * W, h: g.free.h / 100 * H };
    const R = { x: MX + (g.c - 1) * cw, y: MY + (g.r - 1) * rh, w: g.w * cw - GUT, h: g.h * rh - GUT };
    if (g.bleed) { // run to any slide edge the box touches
      if (g.c === 1) { R.w += R.x; R.x = 0; }
      if (g.r === 1) { R.h += R.y; R.y = 0; }
      if (g.c + g.w === COLS + 1) R.w = W - R.x;
      if (g.r + g.h === ROWS + 1) R.h = H - R.y;
    }
    return R;
  }

  function cropToTag(c) { const o = [['top', c.t], ['bottom', c.b], ['left', c.l], ['right', c.r]].filter(x => x[1] > 0).map(x => x[0] + ' ' + x[1]), one = v => Math.round(v * 10) / 10; return o.length > 2 ? `crop ${c.l},${c.t} ${one(100 - c.l - c.r)}x${one(100 - c.t - c.b)}` : o.length ? 'crop ' + o.join(' ') : ''; }
  function cropLine(t) { const m = t.match(/^\{([^{}]*\bcrop\b[^{}]*)\}$/); if (!m) return null; const q = m[1].split('|').map(x => x.trim() ? parseTag(x)?.crop : null); return q.includes(undefined) ? null : q; }
  const isFig = c => !!c?.figs?.[0]?.[0]?.figure;

  // ---------- parser; every cell remembers its source range ----------
  function parse(src) {
    const lines = []; let p = 0;
    for (const raw of src.split('\n')) { lines.push({ t: raw.replace(/\r$/, ''), s: p, e: p + raw.length }); p += raw.length + 1; }
    let i = 0;
    if (lines[0].t === '---') { let j = 1; while (j < lines.length && lines[j].t !== '---') j++; if (j < lines.length) i = j + 1; }
    const slides = [], defs = {}; let def = null, cur, cell, note = false, fence = false, trims = null;
    const open = at => { cur = { cells: [], notes: [], style: '', start: at, end: at }; slides.push(cur); cell = null; };
    open(lines[i] ? lines[i].s : p);
    for (; i < lines.length; i++) {
      const L = lines[i], t = L.t.trim();
      if (note) { const end = t.endsWith('%%'); cur.notes.push(end ? t.slice(0, -2).trim() : t); note = !end; cur.end = L.e; continue; }
      if (!fence && t === '---') { cur.end = L.s; open(L.e + 1); continue; }
      // A # or ## heading starts a slide, along with any tag on the line above it
      const TITLE = /^#{1,2}\s/, full = cur.cells.some(c => c.lines.length || c.figs || c.tag?.fill);
      if (!fence && full && (TITLE.test(t) || (/^\{[^{}]+\}$/.test(t) && TITLE.test(lines[i + 1]?.t || '') && (t === '{dark}' || (parseTag(t.slice(1, -1))?.placed && !parseTag(t.slice(1, -1)).fill))))) { cur.end = L.s; open(L.s); }
      cur.end = L.e;
      if (/^```/.test(t) && !(t === '```figure' && !fence)) fence = !fence;
      const dm = !fence && t.match(/^\[\^([^\]\s]+)\]:\s*(.*)$/); // a standard Markdown footnote; may sit anywhere in the file
      if (dm) { def = defs[dm[1]] = { text: dm[2], start: L.s }; cur.defs = true; cell = null; continue; }
      if (def && /^\s+\S/.test(L.t)) { def.text += ' ' + t; continue; }
      def = null;
      if (!fence && t.startsWith('%%')) {
        if (t.length > 3 && t.endsWith('%%')) cur.notes.push(t.slice(2, -2).trim());
        else { note = true; if (t.length > 2) cur.notes.push(t.slice(2).trim()); }
        cell = null; continue;
      }
      if (!t && !fence) { cell = null; continue; }
      if (!fence && t === '{dark}') { cur.style = 'dark'; continue; }
      if (!fence && t === '```figure') {
        let j = i + 1; while (j < lines.length && lines[j].t.trim() !== '```' && !/^#{1,2}\s/.test(lines[j].t)) j++;
        const shut = lines[j]?.t.trim() === '```', Z = lines[shut ? j : j - 1], a = Math.min(L.e + 1, Z.e), b = Math.max(a, shut ? Z.s - 1 : Z.e);
        fence = false; if (cell && (cell.lines.length || cell.figs || cell.tag?.fill)) cell = null;
        if (!cell) { cell = { start: L.s, lines: [], tag: null }; cur.cells.push(cell); }
        const figure = Figure.parse(src.slice(a, b)); if (!shut) figure.bad.push('The figure block has no closing ```');
        cell.end = cur.end = Z.e; cell.figs = [[{ alt: 'Figure', src: 'figure', raw: src.slice(L.s, Z.e), figure, inner: [a, b] }]]; cell = null; i = shut ? j : j - 1; continue;
      }
      const slots = fence ? null : cropLine(t), next = slots && imageTokens((lines[i + 1]?.t || '').trim()); // trims for the pictures on the next line
      const toks = fence ? null : next || imageTokens(t);
      // a picture line after text starts its own block; text after pictures is their caption
      if (toks && cell?.lines.length) { // text between two rows of pictures is the caption of the row above
        if (!cell.figs) cell = null; else { flush(cell); }
      }
      if (cell?.figs && !toks && /^(#|[-*+]\s|\d+[.)]\s|>|\||```)/.test(t)) cell = null; // only plain text can be a caption
      const tagged = !fence && t.match(/^\{([^{}]+)\}$/), T = tagged && parseTag(tagged[1]);
      if (cell && T?.placed && (cell.tag || cell.lines.length || cell.figs)) cell = null; // a place tag always opens a block
      if (cell?.tag?.fill && toks) cell = null;
      if (cell?.lines.length && !fence && !t.startsWith('```') && t.startsWith('|') !== cell.lines[cell.lines.length - 1].trim().startsWith('|')) cell = null; // a table stands alone
      if (!cell) { cell = { start: L.s, end: L.e, lines: [], tag: null }; cur.cells.push(cell); }
      cell.end = L.e;
      if (next) { trims = slots; if (slots.length > next.length) (cur.unknown ||= []).push(t + ', which has more trims than pictures'); continue; }
      const own = !cell.lines.length && !cell.figs && !cell.tag && t.match(/^\{([^{}]+)\}$/), own2 = own && parseTag(own[1]);
      if (own && !own2) (cur.unknown ||= []).push(t);
      if (own2?.placed) { cell.tag = { ...own2, start: L.s, end: L.e, line: true }; cell.body = L.e + 1; continue; }
      if (toks && !cell.lines.length) { if (trims) toks.forEach((f, j) => { f.crop = trims[j] || f.crop; }); trims = null; (cell.figs ||= []).push(toks); continue; }
      cell.lines.push(L.t);
    }
    for (const s of slides) for (const c of s.cells) if (c.figs && c.lines.length) flush(c);
    for (const s of slides) { s.cells = s.cells.filter(c => c.lines.length || c.figs || c.tag?.fill); for (const c of s.cells) { c.body ??= c.start; c.items = items(c.lines);
      if (c.tag?.footer) c.footer = true; else if (c.tag) { c.grid = tagToGrid(c.tag); c.grid.bleed &&= c.figs?.flat().length === 1 && !isFig(c); c.placeText = src.slice(c.tag.start, c.tag.end).trim().slice(1, -1); } }
      // Blocks placed by numbers with no blank line between them are one group
      s.cells.forEach((c, i) => { const b = s.cells[i - 1]; if (b && b.grid?.float && c.grid?.float && c.start === b.end + 1) c.grp = b.grp ??= i; }); }
    // Number citations by first use across the deck, as Obsidian does. Source text is never renumbered.
    const order = [], CITE = /\[\^([^\]\s]+)\]/g, out = slides.filter(s => s.cells.length || s.notes.length || !s.defs);
    for (const s of out) {
      s.refs = [];
      const cite = x => x.replace(CITE, (m, id) => { if (!order.includes(id)) order.push(id); const n = order.indexOf(id) + 1; if (!s.refs.some(r => r.n === n)) s.refs.push({ n, id, ...(defs[id] || { missing: true }) }); return `[^${n}]`; });
      for (const c of s.cells) {
        for (const r of c.figs || []) { if (r.cap) r.show = cite(r.cap); for (const f of r) if (f.cap) f.show = cite(f.cap); }
        if (isFig(c)) { const walk = n => { if (n.text) n.show = cite(n.text); (n.kids || []).forEach(walk); }; c.figs[0][0].figure.cells.forEach(walk); }
        for (const i of c.items) if (i.rows) i.rows = i.rows.map(r => r.map(cite)); else i.text = cite(i.text);
      }
      s.refs.sort((a, b) => a.n - b.n);
    }
    return out.length ? out : slides.slice(0, 1).map(s => ({ ...s, refs: [] }));
  }
  // Text under a row of pictures belongs to that row, always
  function flush(cell) { caption(cell.figs[cell.figs.length - 1], cell.lines.join(' ')); cell.lines = []; }
  const split = t => t.trim().split(/\s*\|\s*(?![^\[]*\]\])/);
  function caption(row, t) {
    const parts = split(t);
    if (row.length > 1 && parts.length === row.length) row.forEach((f, i) => { f.cap = parts[i]; });
    else if (row.length === 1) row[0].cap = t.trim(); else row.cap = t.trim();
  }
  const fileName = u => { u = u.trim().replace(/\s+("[^"]*"|'[^']*')$/, '').replace(/^<(.*)>$/, '$1'); try { return decodeURIComponent(u); } catch { return u; } }; // as the figure block writes it
  function imageTokens(t) { // a line made only of pictures, each with an optional tag
    const re = /\s*(?:!\[([^\]]*)\]\((<[^>]+>[^)]*|(?:[^()]|\([^()]*\))+|[^)]+)\)|!\[\[([^\]|]+)(?:\|[^\]]*)?\]\])(?:\s*\{([^{}]+)\})?/y, out = []; let i = 0, m;
    while ((re.lastIndex = i, m = re.exec(t))) { const tag = m[4] ? parseTag(m[4]) : null; if (m[4] && !tag?.crop) return null; out.push({ alt: m[1] ?? m[3], src: m[2] ? fileName(m[2]) : m[3], raw: m[0].trim().replace(/\s*\{[^{}]+\}$/, ''), crop: tag?.crop || null }); i = re.lastIndex; }
    return out.length && !t.slice(i).trim() ? out : null;
  }
  function items(lines) {
    const out = [];
    for (const l of lines) {
      const t = l.trim(), last = out[out.length - 1]; let m;
      if ((m = t.match(/^(#{1,6})\s+(.*)/))) out.push({ k: 'h' + Math.min(3, m[1].length), text: m[2] });
      else if (t.startsWith('|')) {
        const row = t.replace(/^\||\|$/g, '').split('|').map(s => s.trim());
        if (last?.k === 'table') { if (!row.every(c => /^:?-+:?$/.test(c))) last.rows.push(row); } else out.push({ k: 'table', rows: [row] });
      }
      else if ((m = l.match(/^(\s*)(?:[-*+]|(\d+)[.)])\s+(.*)/))) out.push({ k: 'li', lvl: Math.min(2, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), num: m[2], text: m[3] });
      else if (t.startsWith('>')) { const x = t.slice(1).trim(); last?.k === 'quote' ? last.text += ' ' + x : out.push({ k: 'quote', text: x }); }
      else if (last && (last.k === 'p' || last.k === 'li')) last.text += ' ' + t;
      else out.push({ k: 'p', text: t });
    }
    return out;
  }
  function runs(text) {
    const out = [], re = /\[\^(.+?)\]|\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`|\[\[(?:[^\]|]*\|)?(.+?)\]\]|\[(.+?)\]\((.+?)\)/g; let i = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > i) out.push({ t: text.slice(i, m.index) });
      out.push(m[1] ? { t: m[1], sup: 1 } : m[2] ? { t: m[2], b: 1 } : m[3] ? { t: m[3], i: 1 } : m[4] ? { t: m[4], code: 1 } : m[5] ? { t: m[5] } : { t: m[6], url: m[7] });
      i = re.lastIndex;
    }
    if (i < text.length) out.push({ t: text.slice(i) });
    return out;
  }

  // ---------- text measurement ----------
  function wrap(rs, size, bold, width, measure) {
    let n = 1, x = 0, widest = 0;
    for (const r of rs) for (const w of r.t.match(/\S+\s*|\s+/g) || []) {
      const f = `${r.i ? 'italic ' : ''}${bold || r.b ? 'bold ' : ''}${r.sup ? Math.round(size * .66) : size}px "${r.code ? MONO : FONT}", ${r.code ? 'monospace' : 'sans-serif'}`;
      const wt = measure(w.trimEnd(), f), full = measure(w, f);
      if (x && x + wt > width && !r.sup) { n++; x = 0; }
      if (wt > width) widest = Infinity; // a word that cannot fit
      widest = Math.max(widest, x + wt); x += full;
    }
    return { n, widest };
  }
  const isH = k => k[0] === 'h' || k === 'quote', bold = k => k[0] === 'h';
  // Lay out one text cell at a width; 3% slack absorbs renderer differences in PowerPoint.
  function flow(cell, width, k, measure, big = 1) {
    let y = 0, widest = 0; const paras = [];
    cell.items.forEach((it, i) => {
      const size = Math.round((SIZE[it.k] || 25) * k * (isH(it.k) ? big : 1)), lh = Math.round(size * (LH[it.k] || 1.3));
      const ind = it.k === 'li' ? Math.round(size * (1.1 + it.lvl * 1.1)) : 0;
      const prev = cell.items[i - 1];
      const before = !i ? 0 : Math.round(size * (it.k === 'li' ? .4 : isH(prev.k) ? (it.k === 'p' ? .45 : .6) : .8));
      const rs = runs(it.text), w = wrap(rs, size, bold(it.k), (width - ind) * .97, measure);
      paras.push({ k: it.k, runs: rs, size, lh, ind, before, num: it.num, lvl: it.lvl || 0, lines: w.n });
      y += before + w.n * lh; widest = Math.max(widest, w.widest + ind);
    });
    return { paras, h: y, widest };
  }

  // ---------- solver ----------
  function freeArea(pins) { // largest empty rectangle on the grid
    let best = null;
    for (let c = 1; c <= COLS; c++) for (let r = 1; r <= ROWS; r++) for (let w = 1; w <= COLS - c + 1; w++) for (let h = 1; h <= ROWS - r + 1; h++) {
      if (best && w * h <= best.w * best.h) continue;
      if (!pins.some(p => c < p.c + p.w && p.c < c + w && r < p.r + p.h && p.r < r + h)) best = { c, r, w, h };
    }
    return best;
  }
  const kind = c => c.figs ? 'figs' : c.items.length === 1 && c.items[0].k === 'table' ? 'table' : 'text';
  const GAP = 14, lead = c => c.figs ? 'img' : c.items[0]?.k || 'p';
  const dim = (f, images) => f.figure ? f.dim : images[f.src];
  // Pictures on one line share a height; every row shares both edges. Nothing is cropped unless asked.
  function figLayout(cell, B, images, measure) {
    const rows = cell.figs.map(r => r.map(f => { const im = dim(f, images), c = f.crop || { l: 0, t: 0, r: 0, b: 0 }; return im ? (im.w * (100 - c.l - c.r)) / (im.h * (100 - c.t - c.b)) : 1.4; }));
    const cap = w => cell.items.length ? flow({ items: cell.items.map(i => ({ ...i, k: 'cap' })) }, w, 1, measure) : null;
    const A = rows.map(r => r.reduce((a, b) => a + b, 0));
    const capOf = (t, w) => flow({ items: [{ k: 'cap', text: t }] }, Math.max(60, w), 1, measure);
    const rowCaps = w => cell.figs.map((r, j) => {
      const h = (w - GAP * (r.length - 1)) / A[j];
      const list = r.show ? [{ x: 0, w, f: capOf(r.show, w) }] : r.map((f, i) => f.show ? { ci: i, x: rows[j].slice(0, i).reduce((a, q) => a + q * h + GAP, 0), w: rows[j][i] * h, f: capOf(f.show, rows[j][i] * h) } : null).filter(Boolean);
      return { list, h: list.length ? Math.max(...list.map(q => q.f.h)) + 8 : 0 };
    });
    let w = B.w, c, rc;
    for (let i = 0; i < 6; i++) { // caption heights depend on the width, so settle in a few passes
      c = cap(w); rc = rowCaps(w); const room = B.h - GAP * (rows.length - 1) - (c ? c.h + 12 : 0) - rc.reduce((a, q) => a + q.h, 0);
      const slope = A.reduce((a, x) => a + 1 / x, 0), off = rows.reduce((a, r, j) => a + GAP * (r.length - 1) / A[j], 0);
      w = Math.min(B.w, Math.max(Math.min(80, (40 + off) / slope), (room + off) / slope)); // never tiny, but a very tall picture may be narrow
    }
    c = cap(w); rc = rowCaps(w);
    const atL = B.x <= MX + 2, atR = B.x + B.w >= W - MX - 2, x0 = B.x + (B.w - w) * (atL ? 0 : atR ? 1 : .5), out = [], caps = []; let y = B.y, area = 0;
    rows.forEach((r, ri) => {
      const h = (w - GAP * (r.length - 1)) / A[ri]; let x = x0;
      r.forEach((a, ci) => { out.push({ ri, ci, x, y, w: a * h, h }); x += a * h + GAP; area += a * h * h; });
      for (const q of rc[ri].list) caps.push({ x: x0 + q.x, y: y + h + 8, w: q.w, h: q.f.h, paras: q.f.paras });
      y += h + rc[ri].h + GAP;
    });
    return { out, caps, area, x: x0, w, h: y - GAP - B.y + (c ? c.h + 12 : 0), cap: c, capY: y - GAP + 12 };
  }
  function solve(slide, { measure, images, prev }) {
    for (const c of slide.cells) if (isFig(c)) { const f = c.figs[0][0]; f.L = f.figure.cells.length ? Figure.layout(f.figure, images) : { ratio: 1.6, out: [] }; f.dim = { w: 1000 * f.L.ratio, h: 1000 }; }
    const pins = slide.cells.filter(c => c.grid), auto = slide.cells.filter(c => !c.grid && !c.footer), warnings = [];
    // `full` means background: text flows on top of it
    const back = pins.filter(p => p.grid.w === 12 && p.grid.h === 8 && kind(p) === 'figs' && !isFig(p));
    const solid = pins.filter(p => !back.includes(p) && !p.grid.float).map(p => p.grid), nodes = [];
    // Small print first: it takes the bottom margin, and content only gives way when it needs more than that.
    for (const u of slide.unknown || []) warnings.push('Unknown tag ' + u);
    let bottom = H - MY;
    const small = [...slide.cells.filter(c => c.footer).map(c => ({ cell: c, items: c.items.map(i => ({ ...i, k: 'ref', text: i.rows ? i.rows.flat().join(' ') : i.text })) })),
      ...(slide.refs?.length ? [{ refs: slide.refs, items: slide.refs.map(r => ({ k: 'ref', text: `[^${r.n}] ` + (r.missing ? 'No reference named ' + r.id : r.text) })) }] : [])];
    for (const r of slide.refs || []) if (r.missing) warnings.push('No reference named ' + r.id);
    if (small.length) {
      const low = pins.filter(p => !back.includes(p) && p.grid.bleed && p.grid.r + p.grid.h > ROWS).map(p => p.grid);
      let run = null; for (let c = 1; c <= COLS; c++) for (let w = 1; w <= COLS - c + 1; w++) if (!low.some(g => c < g.c + g.w && g.c < c + w) && w > (run?.w || 0)) run = { c, w };
      run ||= { c: 1, w: COLS }; const x = MX + (run.c - 1) * cw, w = run.w * cw - GUT; let y = H - 24;
      for (const q of small.reverse()) { const f = flow({ items: q.items }, w, 1, measure); f.paras.forEach(z => { z.before = 0; }); const h = f.paras.reduce((a, z) => a + z.lines * z.lh, 0); y -= h; nodes.push({ cell: q.cell, refs: q.refs, kind: 'text', x, y, w, h, box: { x, y, w, h }, paras: f.paras, textH: h, valign: 'top', small: true, pinned: true }); y -= 6; }
      bottom = Math.min(bottom, y - 10); if (H - y > H * .3) warnings.push('The small print takes over a quarter of the slide');
    }
    const rectIn = g => { const q = gridRect(g); if (!g.float && !(g.bleed && g.r + g.h > ROWS)) q.h = Math.max(20, Math.min(q.h, bottom - q.y)); return q; };
    let area = freeArea(solid);
    const t0 = auto[0];
    if (solid.length && auto.length > 1 && /^h[12]$/.test(lead(t0))) { // pinning something else must not push the title around
      for (let w = COLS; w >= 4; w--) {
        const f = flow(t0, w * cw - GUT, 1, measure), r = Math.ceil((f.h + GUT) / rh), strip = { c: 1, r: 1, w, h: r };
        if (f.widest === Infinity || solid.some(p => p.c <= w && p.r <= r)) continue;
        const rest = freeArea([...solid, strip]);
        if (rest && rest.w * rest.h >= 12) { nodes.push(...fit(t0, { ...gridRect(strip), h: f.h }, { measure, images, warnings })); auto.shift(); area = rest; }
        break;
      }
    }
    for (const c of pins) nodes.push(...fit(c, rectIn(c.grid), { measure, images, pinned: true, warnings, back: back.includes(c) }));
    let key = '';
    if (auto.length && !area) warnings.push('No room left for the unplaced blocks');
    else if (auto.length) {
      const A = rectIn(area), cands = candidates(auto, area, A, measure, images, pins.length > back.length);
      let best = null;
      for (const c of cands) for (const k of [1.2, 1, .95, .9, .85, .8, MIN_K]) {
        const r = score(c, k, measure, images);
        if (r.over && k > MIN_K) continue;
        const s = r.cost + (1 - k) * 14 + (r.over ? 100 + r.over / 10 : 0) - (c.key === prev ? 1.2 : 0); // stickiness stops flicker while typing
        if (!best || s < best.s) best = { s, k, c, r };
        break;
      }
      key = best.c.key;
      if (best.r.over) warnings.push('Too much text for one slide');
      best.c.boxes.forEach(b => nodes.push(...fit(b.cell, b, { measure, images, k: best.k, big: b.big, solo: auto.length <= 2, valign: b.valign, warnings })));
    }
    const z = n => n.back ? -1 : n.cell?.grid?.float ? 1 + slide.cells.indexOf(n.cell) : 0; // background, then the layout, then placed blocks in text order
    nodes.sort((a, b) => z(a) - z(b));
    return { nodes, layout: key, style: slide.style || (back.length ? 'photo' : ''), warnings: [...new Set(warnings)] };
  }
  function candidates(auto, g, A, measure, images, placed) {
    const out = [], first = auto[0], hasTitle = first && /^h[12]$/.test(lead(first)), rest = hasTitle ? auto.slice(1) : auto;
    if (auto.length === 1 && lead(first) === 'quote') return [{ key: 'quote', boxes: [{ cell: first, x: A.x, y: A.y, w: Math.min(A.w, 1000), h: A.h, big: 1.45, valign: 'middle' }] }];
    if (lead(first) === 'h1' && rest.length === 1 && rest[0].items.length === 1 && lead(rest[0]) === 'p') {
      const w = A.w, h1 = flow(first, w, 1, measure, 1.4).h, h2 = flow(rest[0], w * .8, 1, measure).h, y = A.y + (A.h - h1 - h2 - 28) * .6;
      return [{ key: 'cover', boxes: [{ cell: first, x: A.x, y, w, h: h1, big: 1.4 }, { cell: rest[0], x: A.x, y: y + h1 + 28, w: w * .8, h: h2 * 1.3 }] }];
    }
    if (hasTitle && !rest.length && placed) return [{ key: 'heading', boxes: [{ cell: first, x: A.x, y: A.y, w: A.w, h: A.h }] }]; // the rest of the slide was placed by hand
    if (hasTitle && !rest.length) {
      const big = lead(first) === 'h1' ? 1.3 : 1.15;
      return [{ key: 'statement', boxes: [{ cell: first, x: A.x, y: A.y, w: A.w, h: A.h, big, valign: 'middle' }] }];
    }
    const bodies = (B, tag, head) => {
      const n = rest.length, G = 40, row = (ws, name) => {
        const sum = ws.reduce((a, b) => a + b, 0), tot = B.w - G * (n - 1); let x = B.x;
        out.push({ key: tag + name, boxes: [...head, ...rest.map((cell, i) => { const w = tot * ws[i] / sum, b = { cell, x, y: B.y, w, h: B.h }; x += w + G; return b; })] });
      };
      if (n === 1) { row([1], 'one'); return; }
      if (n === 2) [[6, 6], [5, 7], [7, 5], [4, 8], [8, 4]].forEach(r => row(r, r.join('-')));
      if (n > 1 && rest.every(c => kind(c) === 'figs')) row(rest.map(c => Math.max(...c.figs.map(r => r.reduce((a, f) => { const im = dim(f, images), q = f.crop || { l: 0, r: 0, t: 0, b: 0 }; return a + (im ? im.w * (100 - q.l - q.r) / (im.h * (100 - q.t - q.b)) : 1.4); }, 0)))), 'even-height');
      if (n > 2 && n <= 4) row(rest.map(() => 1), 'columns');
      if (n > 1) { // rows, sized by how tall each one wants to be
        const want = rest.map(c => kind(c) === 'text' ? flow(c, B.w, 1, measure).h : kind(c) === 'table' ? c.items[0].rows.length * 44 : B.h * .55), s = want.reduce((a, b) => a + b, 0), tot = B.h - 28 * (n - 1); let y = B.y;
        out.push({ key: tag + 'rows', boxes: [...head, ...rest.map((cell, i) => { const h = tot * want[i] / s, b = { cell, x: B.x, y, w: B.w, h }; y += h + 28; return b; })] });
      }
      if (n >= 4) { const w = (B.w - G) / 2, m = Math.ceil(n / 2), h = (B.h - 28 * (m - 1)) / m; out.push({ key: tag + 'grid', boxes: [...head, ...rest.map((cell, i) => ({ cell, x: B.x + (i % 2) * (w + G), y: B.y + (i >> 1) * (h + 28), w, h }))] }); }
    };
    if (!hasTitle) { bodies(A, '', []); return out; }
    const th = flow(first, A.w, 1, measure).h;
    bodies({ x: A.x, y: A.y + th + 36, w: A.w, h: A.h - th - 36 }, 'top/', [{ cell: first, x: A.x, y: A.y, w: A.w, h: th }]);
    if (g.w >= 10 && rest.length === 1) { let tw = 4 * cw - GUT; if (kind(rest[0]) === 'figs') tw = Math.max(tw, A.w - 48 - figLayout(rest[0], { x: A.x + tw + 48, y: A.y, w: A.w - tw - 48, h: A.h }, images, measure).w); // no hole between title and picture
      bodies({ x: A.x + tw + 48, y: A.y, w: A.w - tw - 48, h: A.h }, 'side/', [{ cell: first, x: A.x, y: A.y, w: tw, h: A.h }]); }
    return out;
  }
  function score(c, k, measure, images) {
    let cost = c.key.startsWith('side/') ? .8 : 0, over = 0; const hs = [];
    for (const b of c.boxes) {
      const kd = kind(b.cell);
      if (kd === 'figs') {
        const f = figLayout(b.cell, b, images, measure); // reward picture area, since figures are the point
        cost += (1 - f.area / (b.w * b.h)) * 3 + Math.max(0, .5 - f.area / (W * H)) * 9; hs.push(f.h); if (f.h > b.h + 2) over += f.h - b.h;
      } else if (kd === 'table') {
        const t = tableRows(b.cell.items[0], b.w, k, measure); if (t.h > b.h) over += t.h - b.h;
        cost += Math.max(0, 1 - t.h / b.h) * 1.5 + (t.wrapped * .5); hs.push(t.h);
      } else {
        const f = flow(b.cell, b.w, k, measure, b.big); if (f.h > b.h + 1) over += f.h - b.h;
        if (f.widest === Infinity) over += 200;
        const body = f.paras.filter(p => !isH(p.k));
        for (const p of body) { const ch = (b.w - p.ind) / (p.size * .5); if (p.lines > 1) cost += Math.max(0, ch - 70) / 12; if (ch < 24) cost += (24 - ch) / 6; }
        for (const p of f.paras) if (isH(p.k) && p.lines > 2) cost += (p.lines - 2) * 1.5;
        if (body.length || f.paras.length > 1) hs.push(f.h);
      }
    }
    if (hs.length > 1) cost += (Math.max(...hs) - Math.min(...hs)) / H * 2;
    else if (hs.length === 1) cost += Math.max(0, .45 - hs[0] / H) * 6;
    return { cost, over };
  }
  function tableRows(t, w, k, measure) {
    const n = Math.max(...t.rows.map(r => r.length)), size = Math.round(SIZE.table * k), lh = Math.round(size * LH.table), f = size + 'px "' + FONT + '", sans-serif';
    const want = Array.from({ length: n }, (_, c) => Math.max(...t.rows.map(r => measure((r[c] || '').replace(/[*`]/g, ''), 'bold ' + f))) + 28);
    const sum = want.reduce((a, b) => a + b, 0), cols = want.map(x => x * w / sum); let wrapped = 0;
    const rows = t.rows.map((r, ri) => { const cells = Array.from({ length: n }, (_, c) => runs(r[c] || '')); const l = Math.max(...cells.map((x, c) => wrap(x, size, !ri, (cols[c] - 24) * .97, measure).n)); wrapped += l - 1; return { cells, h: l * lh + 18 }; });
    return { cols, rows, size, lh, wrapped, h: rows.reduce((a, r) => a + r.h, 0) };
  }
  // Every piece of a figure block becomes an ordinary picture, box or line of text, so the slide and the export draw it as usual
  function pieces(cell, B, base, { images, measure, warnings }) {
    const f = cell.figs[0][0], out = []; f.figure.bad.forEach(b => warnings.push('In the figure: ' + b)); if (!f.figure.cells.length) warnings.push('The figure block is empty');
    for (const o of f.L.out) {
      const n = { ...base, x: B.x + o.at[0] / 100 * B.w, y: B.y + o.at[1] / 100 * B.h, w: o.at[2] / 100 * B.w, h: o.at[3] / 100 * B.h, item: o.n.k === 'label' ? o.n.up : o.n, panel: o.cell }, words = o.n.show ?? o.n.text;
      if (o.k === 'group') { out.push({ ...n, kind: 'zone' }); continue; }
      if (o.k === 'img') { const im = images[o.src]; n.kind = 'img'; n.src = o.src; n.alt = o.n.kids.find(q => q.k === 'label')?.text || o.src; if (!im) { warnings.push('Image not found: ' + o.src); out.push({ ...n, missing: true }); continue; } const c = o.crop || { l: 0, t: 0, r: 0, b: 0 }; n.crop = { x: im.w * c.l / 100, y: im.h * c.t / 100, w: im.w * (100 - c.l - c.r) / 100, h: im.h * (100 - c.t - c.b) / 100 }; out.push(n); continue; }
      if (o.k === 'box' && !words) { out.push({ ...n, kind: 'box', fill: true }); continue; }
      const k = o.k === 'box' ? 'fig' : 'h3', rs = runs(words), [w, h] = o.turn ? [n.h, n.w] : [n.w, n.h], at = z => rs.reduce((a, r) => a + measure(r.t, `${k === 'h3' || r.b ? 'bold ' : ''}${z}px "${FONT}", sans-serif`), 0);
      let size = Math.max(8, Math.min(24, Math.floor(h * .72))); while (size > 8 && at(size) > w * .96) size--;
      out.push({ ...n, kind: 'text', turn: !!o.turn, align: o.k === 'box' || o.turn ? 'center' : o.align, valign: 'middle', fill: o.k === 'box', paras: [{ k, runs: rs, size, lh: Math.round(size * 1.2), ind: 0, before: 0, lvl: 0, lines: 1 }] });
    }
    return out;
  }
  function fit(cell, R, o) {
    const kd = kind(cell), base = { cell, kind: kd, x: R.x, y: R.y, w: R.w, h: R.h, pinned: !!o.pinned, back: !!o.back };
    if (kd === 'figs') {
      const one = cell.figs.length === 1 && cell.figs[0].length === 1, cover = one && !isFig(cell) && !cell.figs[0][0].cap && (o.back || cell.grid?.bleed);
      const L = figLayout(cell, R, o.images, o.measure), group = { x: L.x, y: R.y, w: L.w, h: L.h };
      if (!cover && !(cell.grid?.float)) { const dy = o.pinned || !o.solo ? 0 : Math.max(0, (R.h - L.h) * .35); if (dy) { [...L.out, ...L.caps].forEach(q => q.y += dy); L.capY += dy; group.y += dy; } }
      if (isFig(cell)) return pieces(cell, L.out[0], { ...base, box: R, group }, o);
      const out = L.out.map(q => {
        const f = cell.figs[q.ri][q.ci], im = o.images[f.src], n = { ...base, kind: 'img', ...q, box: R, group, fig: f, ri: q.ri, ci: q.ci, alt: f.alt || f.src, src: f.src };
        if (!im) { o.warnings.push('Image not found: ' + f.src); return { ...n, missing: true }; }
        const c = f.crop || { l: 0, t: 0, r: 0, b: 0 }, z = { x: im.w * c.l / 100, y: im.h * c.t / 100, w: im.w * (100 - c.l - c.r) / 100, h: im.h * (100 - c.t - c.b) / 100 };
        if (cover) { const a = R.w / R.h, w = Math.min(z.w, z.h * a), h = w / a; Object.assign(n, { x: R.x, y: R.y, w: R.w, h: R.h, crop: { x: z.x + (z.w - w) / 2, y: z.y + (z.h - h) / 2, w, h } }); }
        else n.crop = z;
        return n;
      });
      if (!cover) for (const q of L.caps) out.push({ ...base, kind: 'text', ...q, valign: 'top', caption: true, group, box: R });
      if (L.cap && !cover) out.push({ ...base, kind: 'text', x: L.x, y: L.capY, w: L.w, h: L.cap.h, paras: L.cap.paras, valign: 'top', caption: true, group, box: R });
      return out;
    }
    let k = o.k || 1;
    if (kd === 'table') { let t; for (; ; k -= .05) { t = tableRows(cell.items[0], R.w, k, o.measure); if (t.h <= R.h || o.k || k <= MIN_K) break; } if (t.h > R.h && o.pinned) o.warnings.push('A placed block is too small for its text'); return [{ ...base, h: t.h, box: R, table: t }]; }
    if (cell.tag?.fill && !cell.items.length) return [{ ...base, kind: 'box', box: R, fill: true }];
    let f; for (; ; k -= .05) { f = flow(cell, R.w, k, o.measure, o.big); if ((f.h <= R.h + 1 && f.widest < Infinity) || o.k || k <= MIN_K) break; }
    if (o.pinned && f.h > R.h + 1) o.warnings.push('A placed block is too small for its text');
    if (cell.tag?.fill) return [{ ...base, box: R, paras: f.paras, valign: 'top', fill: true }];
    const y = R.y + (o.valign === 'middle' ? Math.max(0, (R.h - f.h) / 2) : 0); // the box hugs its text
    return [{ ...base, y, h: Math.min(f.h, R.h) || f.h, box: R, paras: f.paras, valign: 'top', title: /^h[12]$/.test(lead(cell)) }];
  }

  // ---------- write-back ----------
  // A picture block is rewritten whole in one canonical form; any other block only gains, changes or loses the line above it.
  const above = c => { const p = c.footer ? 'footer' : c.grid ? c.placeText ?? (c.tag?.fill ? 'box ' : '') + gridToTag(c.grid) : ''; return p ? '{' + p + '}\n' : ''; };
  function text(cell, src) {
    if (!cell.figs) return (above(cell) + src.slice(cell.body, Math.max(cell.body, cell.end))).trimEnd();
    return above(cell) + cell.figs.flatMap(r => {
      if (r.cap && r.some(f => f.cap)) { r = r.map((f, i) => i ? f : { ...f, cap: [r.cap, f.cap].filter(Boolean).join(' ') }); } // two captions met in one row
      const cap = r.cap || (r.some(f => f.cap) ? r.map(f => f.cap || '').join(' | ').trim() : '');
      const trim = r.map(f => f.crop ? cropToTag(f.crop) : ''); while (trim.length && !trim[trim.length - 1]) trim.pop();
      return [...(trim.length ? ['{' + trim.join(' | ').trim() + '}'] : []), r.map(f => f.raw).join(' '), ...(cap ? [cap] : [])];
    }).join('\n');
  }
  const splice = (src, a, b, put) => src.slice(0, a) + put + src.slice(b);
  function cut(src, cell) { // remove a block and the line break or blank line beside it
    let a = cell.start, b = cell.end; const pre = src.slice(0, a);
    if (pre.endsWith('\n') && !pre.endsWith('\n\n')) a -= 1; else if (src.startsWith('\n\n', b)) b += 2; else if (src.startsWith('\n', b)) b += 1; else if (pre.endsWith('\n\n')) a -= 1;
    return { a, b };
  }
  const patch = (src, list) => { let out = '', at = 0; for (const e of [...list].sort((x, y) => x.a - y.a || x.b - y.b)) { out += src.slice(at, Math.max(at, e.a)) + e.put; at = Math.max(at, e.b); } return out + src.slice(at); };
  const done = (from, put, src) => ({ from, put, src });
  const keep = (r, list) => Object.assign(list, { cap: r.cap }); // a row keeps its own caption when its pictures change
  function place(src, cell, g, fi) { // g = null returns the block to automatic layout
    if (g && fi && cell.figs.flat().length > 1) { // one picture pulled out of its group
      const f = cell.figs[fi.ri][fi.ci], rest = { ...cell, figs: cell.figs.map((r, i) => i === fi.ri ? keep(r, r.filter((_, j) => j !== fi.ci)) : r).filter(r => r.length) };
      const put = text({ figs: [[f]], grid: g }); return done(cell.start, put, splice(src, cell.start, cell.end, text(rest, src) + '\n\n' + put));
    }
    const put = text({ ...cell, grid: g, placeText: null, footer: g === 'footer' }, src);
    return done(cell.start, g === 'footer' ? '{footer}' : g ? '{' + gridToTag(g) + '}' : '', splice(src, cell.start, cell.end, put));
  }
  function setCrop(src, cell, fi, crop, g) {
    const c = crop && (crop.l || crop.t || crop.r || crop.b) ? crop : null;
    const n = { ...cell, ...(g ? { grid: g, placeText: null } : {}), figs: cell.figs.map((r, i) => keep(r, r.map((f, j) => i === fi.ri && j === fi.ci ? { ...f, crop: c } : f))) };
    return done(cell.start, c ? '{' + cropToTag(c) + '}' : '', splice(src, cell.start, cell.end, text(n, src)));
  }
  // Drop a picture beside, above or below another: the group re-justifies itself, no coordinates involved.
  function join(src, from, fi, to, ti, side) {
    if (from === to && fi.ri === ti.ri && fi.ci === ti.ci) return null;
    const same = from === to;
    const f = from.figs[fi.ri][fi.ci], anchor = to.figs[ti.ri][ti.ci];
    const strip = c => c.figs.map(r => keep(r, r.filter(x => x !== f))).filter(r => r.length), fr = strip(from), tr = same ? fr : to.figs.map(r => keep(r, [...r]));
    const r = tr.findIndex(x => x.includes(anchor)), c = tr[r].indexOf(anchor);
    if (side === 'left' || side === 'right') tr[r].splice(c + (side === 'right' ? 1 : 0), 0, f); else tr.splice(r + (side === 'bottom' ? 1 : 0), 0, [f]);
    const put = text({ ...to, figs: tr }, src), edits = [{ a: to.start, b: to.end, put }];
    if (!same) { const gone = !fr.length, q = gone ? cut(src, from) : { a: from.start, b: from.end }; edits.push({ ...q, put: gone ? '' : text({ ...from, figs: fr }, src) }); }
    return done(to.start, put, edits.sort((x, y) => y.a - x.a).reduce((s, e) => splice(s, e.a, e.b, e.put), src));
  }
  // Drop a flowing block before or after another flowing block: only the reading order changes.
  function reorder(src, from, to, after) {
    if (from === to) return null;
    const body = src.slice(from.start, from.end), q = cut(src, from), at = after ? to.end : to.start, put = after ? '\n\n' + body : body + '\n\n';
    return done(at, 'order', [{ ...q, put: '' }, { a: at, b: at, put }].sort((x, y) => y.a - x.a || y.b - x.b).reduce((s, e) => splice(s, e.a, e.b, e.put), src));
  }
  // ---- the plain object operations: every one is a small edit of the text ----
  const free = (x, y, w, h) => ({ free: { x, y, w, h }, float: true });
  const nums = c => { if (!c.tag?.box) return null; const [x, y, w, h] = c.tag.box; return { x, y, w, h }; };
  const spans = cells => { const o = []; for (const c of [...cells].sort((a, b) => a.start - b.start)) { const l = o[o.length - 1]; if (l && c.start - l.end <= 2) l.end = c.end; else o.push({ start: c.start, end: c.end }); } return o; };
  const span = (src, from, put) => ({ src, from, to: from + put.length, put });
  // Give each block a new place, or none. Grouped blocks sent back to the layout need a blank line again.
  function setPlaces(src, list) {
    const cells = list.map(l => l.cell);
    return { src: patch(src, list.map(({ cell, g }) => ({ a: cell.start, b: cell.end, put: (!g && /[^\n]\n$/.test(src.slice(0, cell.start)) && !cells.some(c => c.end === cell.start - 1) ? '\n' : '') + text({ ...cell, grid: g, placeText: null }, src) + (!g && /^\n[^\n]/.test(src.slice(cell.end)) ? '\n' : '') }))), put: list.length === 1 && list[0].g ? '{' + (list[0].cell.tag?.fill ? 'box ' : '') + gridToTag(list[0].g) + '}' : '' };
  }
  function group(src, list) { // lands where its topmost member was
    const L = [...list].sort((a, b) => a.cell.start - b.cell.start), put = L.map(({ cell, g }) => text({ ...cell, grid: g, placeText: null }, src)).join('\n'), last = L.pop().cell;
    const cuts = spans(L.map(l => l.cell)).map(q => ({ ...cut(src, q), put: '' }));
    // cutting a neighbour that touches the last member must not eat the space before the group
    for (const q of cuts) if (q.b > last.start) q.b = last.start;
    const pre = patch(src.slice(0, last.start), cuts.filter(q => q.a < last.start)).replace(/\n*$/, m => m.length === 1 ? '\n\n' : m), post = src.slice(last.end);
    return span(pre + put + (/^\n[^\n]/.test(post) ? '\n' : '') + post, pre.length, put);
  }
  function ungroup(src, cells) { const L = [...cells].sort((a, b) => a.start - b.start), put = L.map(c => src.slice(c.start, c.end)).join('\n\n'), a = L[0].start, b = L[L.length - 1].end; return span(splice(src, a, b, put), a, put); }
  function explode(src, cell, places, under = []) { // a row of pictures becomes separate ones, each where it stands
    const put = cell.figs.flatMap((r, ri) => [...r.map((f, ci) => text({ figs: [[!ci && r.cap && !under[ri] ? { ...f, cap: r.cap } : f]], grid: places[ri][ci] }, src)), ...(under[ri] ? ['{' + gridToTag(under[ri]) + '}\n' + r.cap] : [])]).join('\n\n');
    return span(splice(src, cell.start, cell.end, put), cell.start, put);
  }
  function remove(src, cells, fi) {
    if (fi && cells[0].figs?.flat().length > 1) { const c = cells[0], figs = c.figs.map((r, i) => i === fi.ri ? keep(r, r.filter((_, j) => j !== fi.ci)) : r).filter(r => r.length); return span(splice(src, c.start, c.end, text({ ...c, figs }, src)), c.start, ''); }
    return { src: patch(src, spans(cells).map(q => ({ ...cut(src, q), put: '' }))), put: '' };
  }
  // ---------- whole slides ----------
  // The note as [head, slide, separator, slide, ..., tail]. A slide's text is everything written on it: tags, notes, pictures.
  // References at the end of the note are the tail: they belong to the deck, not to the slide they happen to follow.
  const DEF = /^\s*\[\^([^\]\s]+)\]:/;
  function defLines(text) { // [{ id, from, to }], the footnotes defined in a piece of text, by line
    const out = []; let fence = false, d = null; text.split('\n').forEach((l, i) => { if (/^\s*```/.test(l)) fence = !fence; const m = !fence && l.match(DEF); if (m) out.push(d = { id: m[1], from: i, to: i }); else if (d && /^\s+\S/.test(l)) d.to = i; else d = null; }); return out;
  }
  function slideText(src) {
    const S = parse(src), at = S.map((q, i) => {
      let t = src.slice(q.start, q.end), from = q.start; const lead = t.match(/^(?:[ \t\r]*\n)*/)[0]; if (!t.trim()) return [q.start, q.start]; from += lead.length; t = t.slice(lead.length);
      if (i === S.length - 1) { const L = t.split('\n'), D = defLines(t); let k = L.length; while (k > 0) { const d = D.find(z => z.to === k - 1); if (d) k = d.from; else if (!L[k - 1].trim()) k--; else break; } t = L.slice(0, k).join('\n'); }
      return [from, from + t.trimEnd().length];
    });
    return { head: src.slice(0, at[0][0]), body: at.map(([a, b]) => src.slice(a, b)), gap: at.map(([a], i) => i ? src.slice(at[i - 1][1], a) : ''), tail: src.slice(at[at.length - 1][1]) };
  }
  // Put the slides back together. A separator is only rewritten where two slides would otherwise run into each other.
  // Returns null if the result would not read back as exactly these slides, for example because one of them leaves a code block open.
  function assemble(P, src) {
    const nl = src.includes('\r\n') ? '\r\n' : '\n'; let out = P.head;
    P.body.forEach((b, i) => { if (i) { const a = P.body[i - 1], two = g => { const r = parse('\n' + a + g + b); return r.length === 2 && slideText('\n' + a + g + b).body[1] === b; }; out += P.gap[i] && two(P.gap[i]) ? P.gap[i] : two(nl + nl) ? nl + nl : nl + nl + '---' + nl + nl; } out += b; }); out += P.tail;
    const back = slideText(out).body; return back.length === P.body.length && back.every((b, i) => b === P.body[i]) ? out : null;
  }
  const settle = (P, src, at) => { const out = assemble(P, src); return out == null ? null : { src: out, at }; };
  function addSlide(src, after, text = '## New slide') {
    const P = slideText(src), i = P.body.length === 1 && !P.body[0] ? 0 : after + 1; // an empty note has one empty slide, which the first new one fills
    if (i > after) { P.body.splice(i, 0, text); P.gap.splice(i, 0, ''); } else { P.body[0] = text; if (P.tail.trim() && !/^\r?\n/.test(P.tail)) P.tail = '\n\n' + P.tail; } return settle(P, src, i);
  }
  function moveSlide(src, from, to) {
    const P = slideText(src); if (from === to || !(to in P.body)) return null; const first = P.gap[from ? from : 1], [b] = P.body.splice(from, 1), [g] = P.gap.splice(from, 1);
    P.body.splice(to, 0, b); P.gap.splice(to, 0, from ? g : first); if (!to) P.gap[1] = first; P.gap[0] = ''; return settle(P, src, to);
  }
  function removeSlide(src, i) {
    const P = slideText(src), nl = src.includes('\r\n') ? '\r\n' : '\n', lost = P.gap[i] + P.body[i], L = lost.split('\n'); P.body.splice(i, 1); P.gap.splice(i, 1); P.gap[0] = ''; if (!P.body.length) { P.body = ['']; P.gap = ['']; }
    const rest = P.body.join('\n') + P.gap.join('\n'), keep = defLines(lost).filter(d => rest.includes(`[^${d.id}]`)).map(d => L.slice(d.from, d.to + 1).join('\n').trimEnd()); // a reference other slides still cite stays in the note
    if (keep.length) P.tail = P.tail.trimEnd() + (P.tail.trim() ? nl : nl + nl) + keep.join(nl) + nl; return settle(P, src, Math.min(i, P.body.length - 1));
  }
  function copySlide(src, i) {
    const b = slideText(src).body[i], D = defLines(b); if (!b) return addSlide(src, i, ''); // a reference is defined once, so the copy cites the original's
    return addSlide(src, i, b.split('\n').filter((l, k) => !D.some(d => k >= d.from && k <= d.to)).join('\n').trimEnd());
  }
  function insert(src, slide, put) { // on top: after the last block of the slide
    const last = slide.cells[slide.cells.length - 1], a = last ? last.end : slide.start, pre = last ? '\n\n' : '';
    return span(splice(src, a, a, pre + put + (/^\n?[^\n]/.test(src.slice(a)) ? '\n\n' : '')), a + pre.length, put);
  }
  function addText(src, slide, put) { // a new block in the layout: after the last one the layout places, so before footers and things on top
    const c = [...slide.cells].reverse().find(q => !q.grid && !q.footer); if (!c) return insert(src, slide, put); const post = src.slice(c.end);
    return span(src.slice(0, c.end) + '\n\n' + put + (/^\r?\n?[^\r\n]/.test(post) ? '\n' + (/^\r?\n/.test(post) ? '' : '\n') : '') + post, c.end + 2, put);
  }
  function addPictures(src, slide, figs) { // beside the pictures already in the layout, if there are any
    const c = [...slide.cells].reverse().find(q => q.figs && !q.grid); if (!c) return insert(src, slide, text({ figs: [figs] }, src));
    if (isFig(c)) return figs.reduce((r, f) => { const q = parse(r.src).flatMap(s => s.cells).find(z => z.start === c.start); return setFigure(r.src, q, Figure.add(q.figs[0][0].figure, f)); }, { src });
    const n = { ...c, figs: c.figs.map((r, i) => i === c.figs.length - 1 ? keep(r, [...r, ...figs]) : r) }, put = text(n, src); return span(splice(src, c.start, c.end, put), c.start, put);
  }
  function setFigure(src, cell, body) { const [a, b] = cell.figs[0][0].inner; if (src.startsWith('```', b)) body += '\n'; const put = src.slice(cell.start, a) + body + src.slice(b, cell.end); return span(splice(src, a, b, body), cell.start, put); }
  function toFigure(src, cell) { // a row of pictures becomes a figure block: same arrangement, captions become labels
    const abc = 'abcdefghijklmnopqrstuvwxyz'; if (!cell.figs || isFig(cell) || cell.figs.flat().length > 26 || !cell.figs.flat().every(f => Figure.isPicture(f.src))) return null; let i = 0;
    const lcm = cell.figs.reduce((a, r) => { let n = a; while (n % r.length) n += a; return n; }, 1), map = cell.figs.map(r => r.flatMap(() => Array(lcm / r.length).fill(abc[i++])).join(' ')); i = 0;
    const put = above(cell) + '```figure\n' + map.join('\n') + '\n\n' + cell.figs.flatMap(r => r.map(f => `[${abc[i++]}] ${f.src}` + (f.crop ? '\n    ' + cropToTag(f.crop) : '') + (f.cap ? '\n    label ' + f.cap : ''))).join('\n') + '\n```' + cell.figs.filter(r => r.cap).map(r => '\n\n' + r.cap).join('');
    return { ...span(splice(src, cell.start, cell.end, put), cell.start, put), to: cell.start + put.lastIndexOf('```') + 3 }; // the row's own caption follows as text
  }
  function twin(src, cell, fi) { const n = { ...cell, figs: cell.figs.map((r, i) => i === fi.ri ? keep(r, r.flatMap((f, j) => j === fi.ci ? [f, { ...f, cap: undefined }] : [f])) : r) }, put = text(n, src); return span(splice(src, cell.start, cell.end, put), cell.start, put); }
  function dump(src, cells, d = 0, tight) { return cells.map(c => { const q = nums(c); return text(q ? { ...c, grid: free(q.x + d, q.y + d, q.w, q.h), placeText: null } : c, src); }).join(tight ? '\n' : '\n\n'); }
  function swap(src, A, B) { // A and B are runs of cells; A comes first in the text
    const a = { s: A[0].start, e: A[A.length - 1].end }, b = { s: B[0].start, e: B[B.length - 1].end }, ta = src.slice(a.s, a.e), tb = src.slice(b.s, b.e);
    return { src: patch(src, [{ a: a.s, b: a.e, put: tb }, { a: b.s, b: b.e, put: ta }]), first: span('', a.s, tb), second: span('', b.s + tb.length - ta.length, ta), put: '' };
  }
  // Decks written for the first version of this prototype
  function upgrade(src) {
    const conv = b => { let m;
      if (b === 'full bleed') return 'full';
      if ((m = b.match(/^@(\d+),(\d+) (\d+)x(\d+)( bleed)?$/))) return gridToTag({ c: +m[1], r: +m[2], w: +m[3], h: +m[4], bleed: !!m[5] });
      if ((m = b.match(/^@(\d+)%,(\d+)% (\d+)%x(\d+)%$/))) return `${m[1]},${m[2]} ${m[3]}x${m[4]}`;
      return /^crop /.test(b) ? b.replace(/%/g, '') : b; };
    const out = src.split('\n').flatMap(l => { let m;
      if (/^\{slide (dark|accent)\}$/.test(l.trim())) return ['{dark}'];
      if ((m = l.match(/^\{([^{}]+)\}\s*$/))) return ['{' + conv(m[1].trim()) + '}'];
      if (!/^\s*!\[/.test(l)) return [l];
      if ((m = l.match(/^\s*(!\[[^\]]*\]\([^)]+\)|!\[\[[^\]]+\]\])\s*\{([^{}]+)\}\s*$/)) && !/^crop /.test(m[2])) { const [p, c] = m[2].trim().split(/\s+(?=crop )/); return ['{' + conv(p) + '}', m[1] + (c ? ' {' + conv(c) + '}' : '')]; }
      return [l.replace(/\{(crop [^{}]+)\}/g, (_, b) => '{' + conv(b) + '}')]; });
    for (let i = 1; i < out.length; i++) if (/^\s*!\[/.test(out[i - 1]) && /[^|]\s\|\s*$/.test(out[i])) out[i] = out[i].replace(/\s*\|\s*$/, '');
    return out.join('\n').split(/\n---\n/).map(s => { const q = s.split(/\n{2,}/), i = q.findIndex(x => /^#{1,2} /.test(x.trim())), j = q.findIndex(x => /^(\{|!\[)/.test(x.trim()) && x.trim() !== '{dark}'); if (i > 0 && j >= 0 && j < i) { const [t] = q.splice(i, 1); q.splice(j, 0, t); } return q.join('\n\n'); }).join('\n---\n');
  }
  return { slideText, addSlide, moveSlide, removeSlide, copySlide, isFig, setFigure, toFigure, nums, free, setPlaces, group, ungroup, explode, remove, insert, addText, addPictures, imageTokens, twin, dump, swap, norm, upgrade, W, H, COLS, ROWS, FONT, MONO, cw, rh, MX, MY, parse, solve, place, join, reorder, setCrop, cropToTag, gridToTag, tagToGrid, parseTag, gridRect };
})();
