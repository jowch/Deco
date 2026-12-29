// The `figure` block: a letter map, then what each letter holds. Indented lines belong to the line above.
//   a b                              the map; a repeated letter spans, a dot is empty
//   c b
//   [a] paper.png                    a letter holds a picture, some words, or a group
//       crop 3,9 44x37               the part of the picture to keep
//       label Control                also `top label`, `top right label`, `left label`
//       box 66,84 32x14 20 um        a white box on it, words optional
//       zoom.png at 50,5 wide 45     another picture on top of it
//   [b] group 4:3                    an empty canvas for layered pieces; later lines sit on top
//       cells.png at 0,0 wide 60
//           crop top 10
import { Deck } from './core.js';
export const Figure = (() => {
  const GAP = .014, STRIP = .05, TAB = '    ', PIC = /^(\S.*?\.(?:png|jpe?g|gif|webp|svg|bmp|avif))((?:\s+at\s.*)?)$/i, AT = /^at\s+(-?[\d.]+),\s*(-?[\d.]+)\s+wide\s+([\d.]+)$/, NUM = /(-?[\d.]+),\s*(-?[\d.]+)\s+([\d.]+)x([\d.]+)/;
  const LABEL = /^(?:(top left|top right|top|left) )?label\s+(.+)$/, one = v => Math.round(v * 10) / 10;
  const at = t => { t = t.trim(); if (!t) return undefined; const m = t.match(AT); return m && +m[3] ? m.slice(1).map(Number) : null; };
  function thing(t) { let m;
    if ((m = t.match(PIC))) { const p = at(m[2]); return p === null ? null : { k: 'img', src: m[1], pos: p }; }
    if ((m = t.match(/^group(?:\s+([\d.]+):([\d.]+))?((?:\s+at\s.*)?)$/))) { const p = at(m[3]); return p === null ? null : { k: 'group', ratio: m[1] ? m[1] / m[2] : 4 / 3, pos: p }; }
    return null; }
  function parse(body) {
    const lines = body.split('\n'), map = [], cells = [], bad = [], stack = []; let m;
    lines.forEach((raw, i) => { const t = raw.trim(); if (!t) return; const ind = raw.replace(/\t/g, TAB).match(/^ */)[0].length;
      if (!ind && !cells.length && /^[a-z.](\s+[a-z.])*$/.test(t)) { map.push({ i, row: t.split(/\s+/) }); return; }
      while (stack.length && stack[stack.length - 1].ind >= ind) stack.pop(); const up = stack[stack.length - 1]; let n;
      if (!up) { m = t.match(/^\[([a-z])\]\s*(.+)$/); if (!m) { bad.push('Cannot read “' + t + '”'); stack.length = 0; return; } const w = m[2].match(/^(.*?\.(?:png|jpe?g|gif|webp|svg|bmp|avif)|group\b.*?)\s+at\s/i); n = { ...(thing(m[2]) || (w && thing(w[1])) || { k: 'words', text: m[2] }), name: m[1] }; if (w && !thing(m[2])) bad.push('Cannot read “' + t + '”'); cells.push(n); }
      else if (/^crop\b/.test(t)) { const c = Deck.parseTag(t)?.crop; if (c && up.k === 'img') { up.crop = c; up.cropLine = i; } else bad.push('Cannot read “' + t + '”'); n = { k: 'crop' }; }
      else if ((m = t.match(LABEL))) { n = { k: 'label', side: m[1] || 'top left', text: m[2] }; up.kids.push(n); }
      else if (/^box\b/.test(t) && (m = t.match(/^box\s+(\S+\s+\S+)\s*(.*)$/)) && NUM.test(m[1])) { n = { k: 'box', rect: m[1].match(NUM).slice(1).map(Number), text: m[2] }; up.kids.push(n); }
      else if ((n = thing(t)) && (up.k === 'img' || up.k === 'group')) up.kids.push(n);
      else { bad.push('Cannot read “' + t + '”'); return; }
      Object.assign(n, { i, last: i, ind, up, kids: [] }); for (let q = up; q; q = q.up) q.last = i; stack.push(n); });
    for (const c of cells) { let n = 0, X = [], Y = []; map.forEach((q, y) => q.row.forEach((l, x) => { if (l === c.name) { X.push(x); Y.push(y); n++; } })); if (map.length && !n) { bad.push(c.name + ' is not on the map'); continue; } if (!map.length) { X = [cells.indexOf(c)]; Y = [0]; n = 1; }
      c.cc = [Math.min(...X), Math.max(...X)]; c.rr = [Math.min(...Y), Math.max(...Y)]; if ((c.rr[1] - c.rr[0] + 1) * (c.cc[1] - c.cc[0] + 1) !== n) bad.push(c.name + ' is not a rectangle on the map'); }
    for (const l of new Set(map.flatMap(q => q.row))) if (l !== '.' && !cells.some(c => c.name === l)) bad.push('Nothing is named ' + l);
    return { lines, map, cells: cells.filter(c => c.cc), bad };
  }
  const aspect = (n, images) => { if (n.k === 'group') return n.ratio; const im = images[n.src], q = n.crop || { l: 0, r: 0, t: 0, b: 0 }; return im ? im.w * (100 - q.l - q.r) / (im.h * (100 - q.t - q.b)) : 1.4; };
  // Track sizes that let every panel keep its own proportions as nearly as possible, in units of the figure's width
  function layout(F, images) {
    const live = F.cells, nc = Math.max(...live.map(c => c.cc[1]), ...F.map.map(r => r.row.length - 1)) + 1, nr = Math.max(...live.map(c => c.rr[1]), F.map.length - 1) + 1, N = nc + nr, solid = c => c.k !== 'words';
    const pr = Array.from({ length: nr }, (_, j) => j ? GAP : 0), pc = Array.from({ length: nc }, (_, j) => j ? GAP : 0), top = new Set(), left = new Set();
    for (const c of live) for (const l of c.kids) if (l.k === 'label') (l.side === 'left' ? left.add(c.cc[0]) : top.add(c.rr[0]));
    top.forEach(j => { pr[j] += STRIP; }); left.forEach(j => { pc[j] += STRIP; });
    const eq = [], add = (v, b, w) => eq.push([v.map(q => q * w), b * w]), unit = () => Array(N).fill(0), inner = (P, a, b) => P.slice(a + 1, b + 1).reduce((s, v) => s + v, 0);
    for (const p of live.filter(solid)) { const a = p.a = aspect(p, images), v = unit(); for (let i = p.cc[0]; i <= p.cc[1]; i++) v[i] = 1; for (let j = p.rr[0]; j <= p.rr[1]; j++) v[nc + j] = -a; add(v, a * inner(pr, ...p.rr) - inner(pc, ...p.cc), 1); }
    for (let j = 0; j < nr; j++) if (!live.some(c => solid(c) && c.rr[0] <= j && c.rr[1] >= j)) { const v = unit(); v[nc + j] = 1; add(v, STRIP, 20); } // a row of words only
    { const v = unit(); for (let i = 0; i < nc; i++) v[i] = 1; add(v, 1 - pc.reduce((a, b) => a + b, 0), 20); }
    for (let i = 0; i < N; i++) { const v = unit(); v[i] = 1; add(v, 1 / nc, .02); }
    const M = Array.from({ length: N }, (_, i) => [...Array.from({ length: N }, (_, j) => eq.reduce((s, r) => s + r[0][i] * r[0][j], 0)), eq.reduce((s, r) => s + r[0][i] * r[1], 0)]);
    for (let i = 0; i < N; i++) { let p = i; for (let j = i; j < N; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; for (let j = 0; j < N; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k <= N; k++) M[j][k] -= f * M[i][k]; } }
    const S = M.map((r, i) => Math.max(.045, r[N] / r[i])), start = (P, Z) => { let x = 0; return Z.map((z, i) => { x += P[i]; const a = x; x += z; return [a, x]; }); }, X = start(pc, S.slice(0, nc)), Y = start(pr, S.slice(nc)), W = X[nc - 1][1], T = Y[nr - 1][1], out = [];
    const push = (o, x, y, w, h) => out.push({ ...o, at: [x / W * 100, y / T * 100, w / W * 100, h / T * 100] });
    const draw = (n, x, y, w, h, cell) => { n.box = [x, y, w, h]; push({ k: n.k, n, cell, src: n.src, crop: n.crop }, x, y, w, h);
      for (const q of n.kids) {
        if (q.k === 'label') q.side === 'left' ? push({ k: 'text', n: q, cell, text: q.text, turn: true }, x - STRIP, y, STRIP, h) : push({ k: 'text', n: q, cell, text: q.text, align: { top: 'center', 'top right': 'right' }[q.side] || 'left' }, x, y - STRIP, w, STRIP);
        else if (q.k === 'box') push({ k: 'box', n: q, cell, text: q.text }, x + q.rect[0] / 100 * w, y + q.rect[1] / 100 * h, q.rect[2] / 100 * w, q.rect[3] / 100 * h);
        else { const p = q.pos || [0, 0, 100], v = p[2] / 100 * w; draw(q, x + p[0] / 100 * w, y + p[1] / 100 * h, v, v / aspect(q, images), cell); } } };
    for (const c of live) { let x = X[c.cc[0]][0], y = Y[c.rr[0]][0], w = X[c.cc[1]][1] - x, h = Y[c.rr[1]][1] - y; if (!solid(c)) { push({ k: 'text', n: c, cell: c, text: c.text, align: 'center' }, x, y, w, h); continue; }
      if (w / h > c.a) { x += (w - h * c.a) / 2; w = h * c.a; } else { y += (h - w / c.a) / 2; h = w / c.a; } draw(c, x, y, w, h, c); }
    return { ratio: W / T, out };
  }
  // ---- edits: each returns the new block text ----
  const put = (F, ch, extra = []) => [...(ch.top || []), ...F.lines.flatMap((l, i) => ch[i] === undefined ? [l] : ch[i] === null ? [] : [].concat(ch[i])), ...extra].join('\n');
  const block = (F, n, d = 0) => F.lines.slice(n.i, n.last + 1).map(l => d >= 0 ? TAB.repeat(d) + l : l.slice(TAB.length * -d));
  const gone = (n, ch) => { for (let i = n.i; i <= n.last; i++) ch[i] = null; return ch; };
  const mapOf = F => { if (!F.map.length) return [F.cells.map(c => c.name)]; const G = F.map.map(m => [...m.row]), w = Math.max(...G.map(r => r.length)); G.forEach(r => { while (r.length < w) r.push('.'); }); return G; };
  function setMap(F, G, ch) { // drop rows and columns nobody uses, then rewrite only the map
    let H = G.filter(r => r.some(l => l !== '.')); const keep = H[0].map((_, j) => H.some(r => r[j] !== '.')); H = H.map(r => r.filter((_, j) => keep[j]).join(' ')); F.map.forEach((m, i) => { ch[m.i] = i ? null : H; }); if (!F.map.length) ch.top = [...H, '']; return ch; }
  // Take a panel off the map; a row or column that then holds only a gap and the middle of spanning panels goes too
  const turn = G => G[0].map((_, j) => G.map(r => r[j]));
  function lift(F, name) { const cut = G => { for (let i = G.length - 1; i >= 0; i--) if (G.length > 1 && G[i].includes('*') && G[i].every(l => l === '*' || l === '.' || G.some((q, k) => k !== i && q.includes(l)))) G = G.filter((_, k) => k !== i); return G; };
    return turn(cut(turn(cut(mapOf(F).map(r => r.map(l => l === name ? '*' : l)))))).map(r => r.map(l => l === '*' ? '.' : l)); }
  const free = F => [...'abcdefghijklmnopqrstuvwxyz'].find(l => !F.cells.some(c => c.name === l));
  const swap = (F, a, b) => !F.map.length ? put(F, setMap(F, mapOf(F).map(r => r.map(l => l === a.name ? b.name : l === b.name ? a.name : l)), {})) : put(F, Object.fromEntries(F.map.map(m => [m.i, F.lines[m.i].replace(/[a-z]/g, l => l === a.name ? b.name : l === b.name ? a.name : l)])));
  function track(G, name, to, side) { // a new row or column beside `to`, holding `name`; spans it cuts through stay whole
    const col = side === 'left' || side === 'right', after = side === 'right' || side === 'bottom', X = [], Y = [], _ = G.forEach((q, y) => q.forEach((l, x) => { if (l === to.name) { X.push(x); Y.push(y); } })), cc = [Math.min(...X), Math.max(...X)], rr = [Math.min(...Y), Math.max(...Y)], r = col ? cc : rr, o = col ? rr : cc, k = after ? r[1] + 1 : r[0], in_ = i => i >= o[0] && i <= o[1], fill = (a, b) => a && a === b && a !== '.' ? a : '.', w = G[0].length;
    if (col) G.forEach((q, i) => q.splice(k, 0, in_(i) ? name : fill(q[k - 1], q[k]))); else G.splice(k, 0, Array.from({ length: w }, (_, j) => in_(j) ? name : fill(G[k - 1]?.[j], G[k]?.[j]))); return G; }
  const move = (F, c, to, side) => put(F, setMap(F, track(lift(F, c.name), c.name, to, side), {}));
  function remove(F, n) { const ch = gone(n, {}); if (n.name) { const G = lift(F, n.name); if (!G.some(r => r.some(l => l !== '.'))) return put(F, {}); setMap(F, G, ch); } return put(F, ch); }
  const spot = p => `at ${p[0]},${p[1]} wide ${p[2]}`;
  function place(F, n, p) { const l = F.lines[n.i]; return put(F, { [n.i]: n.k === 'box' ? l.replace(NUM, `${p[0]},${p[1]} ${p[2]}x${p[3]}`) : /\sat\s+-?[\d.]+,/.test(l) ? l.replace(/\bat\s+-?[\d.]+,.*$/, spot(p)) : l.trimEnd() + ' ' + spot(p) }); }
  const layers = n => n.up ? n.up.kids.filter(q => q.k !== 'label') : [];
  function restack(F, n, d) { const L = layers(n), o = L[L.indexOf(n) + d]; if (!o) return null; const [a, b] = d > 0 ? [n, o] : [o, n], ch = gone(a, gone(b, {})); ch[a.i] = block(F, b); ch[b.i] = block(F, a); return put(F, ch); }
  const head = (F, n, p) => { const B = block(F, n, 1); B[0] = TAB + F.lines[n.i].trim().replace(/^\[[a-z]\]\s*/, '').replace(/\s+at\s+-?[\d.]+,.*$/, '') + ' ' + spot(p); return B; };
  function crop(F, n, c, p) { // p: where the kept part now sits, for a freely placed picture
    const w = [['top', c.t], ['bottom', c.b], ['left', c.l], ['right', c.r]].filter(q => q[1] > 0), t = !w.length ? null : w.length < 3 ? 'crop ' + w.map(q => q.join(' ')).join(' ') : `crop ${c.l},${c.t} ${one(100 - c.l - c.r)}x${one(100 - c.t - c.b)}`, pad = F.lines[n.i].match(/^\s*/)[0] + TAB;
    const G = p ? parse(place(F, n, p)) : F; return put(G, n.crop ? { [n.cropLine]: t && pad + t } : t ? { [n.i]: [G.lines[n.i], pad + t] } : {}); }
  function duplicate(F, n) {
    if (!n.name) { const q = n.k === 'box' ? n.rect : n.pos || [0, 0, 100], G = parse(place(F, n, [one(q[0] + 4), one(q[1] + 4), ...q.slice(2)])); return put(F, { [n.last]: [F.lines[n.last], ...G.lines.slice(n.i, n.last + 1)] }); }
    const l = free(F), B = block(F, n); B[0] = B[0].replace(/^\[[a-z]\]/, `[${l}]`); return put(F, setMap(F, track(mapOf(F), l, n, 'right'), { [n.last]: [F.lines[n.last], ...B] })); }
  function addBox(F, n, r = [40, 42, 20, 16]) { const pad = F.lines[n.i].match(/^\s*/)[0] + TAB; return put(F, { [n.last]: [F.lines[n.last], `${pad}box ${r[0]},${r[1]} ${r[2]}x${r[3]}`] }); }
  function add(F, f) { const l = free(F), t = `[${l}] ${f.src}`, c = f.crop && Deck.cropToTag(f.crop), own = [t, ...(c ? [TAB + c] : []), ...(f.cap ? [TAB + 'label ' + f.cap] : [])], G = mapOf(F).map(r => [...r, l]), body = F.lines.join('\n').trimEnd(); if (!F.cells.length && !body) return [l, '', ...own].join('\n'); const Q = parse(body); return put(Q, setMap(Q, G, {}), own).replace(/^\n+/, ''); } // a new last column
  const isPicture = t => PIC.test(t) && !/^\w+:/.test(t);
  // Rows and columns that repeat their neighbour say nothing, so they are merged
  const tidy = G => { let H = G.filter((r, i) => !i || String(r) !== String(G[i - 1])); return H.map(r => r.filter((_, j) => !j || !H.every(q => q[j] === q[j - 1]))); };
  const lcm = (a, b) => { let n = Math.max(a, b); while (n % a || n % b) n++; return n; };
  const shape = r => { for (let q = 1; q <= 20; q++) { const p = Math.round(r * q); if (p && Math.abs(p / q / r - 1) < .01) return [p, q]; } return [one(r * 10), 10]; };
  // Several panels become one letter, each piece where it stands
  function group(F, cells) {
    const L = [...cells].sort((a, b) => a.i - b.i), R = [Math.min(...L.map(c => c.rr[0])), Math.max(...L.map(c => c.rr[1])), Math.min(...L.map(c => c.cc[0])), Math.max(...L.map(c => c.cc[1]))], G = mapOf(F), names = L.map(c => c.name);
    if (L.length < 2 || L.some(c => c.k === 'words')) return null; for (let y = R[0]; y <= R[1]; y++) for (let x = R[2]; x <= R[3]; x++) if (G[y][x] !== '.' && !names.includes(G[y][x])) return null;
    const up = c => c.kids.some(k => k.k === 'label' && k.side !== 'left') ? STRIP : 0, x = Math.min(...L.map(c => c.box[0])), y = Math.min(...L.map(c => c.box[1] - up(c))), w = Math.max(...L.map(c => c.box[0] + c.box[2])) - x, rat = shape(w / (Math.max(...L.map(c => c.box[1] + c.box[3])) - y)), h = w * rat[1] / rat[0], n = names[0], ch = {};
    L.forEach(c => gone(c, ch)); ch[L[0].i] = [`[${n}] group ${rat.join(':')}`, ...L.flatMap(c => head(F, c, [one((c.box[0] - x) / w * 100), one((c.box[1] - y) / h * 100), one(c.box[2] / w * 100)]))];
    for (let i = R[0]; i <= R[1]; i++) for (let j = R[2]; j <= R[3]; j++) G[i][j] = n; return put(F, setMap(F, tidy(G), ch));
  }
  // Every picture gets its own letter again, in the rows it roughly stood in; what sat on it stays on it
  function ungroup(F, c) {
    const pics = c.kids.filter(q => q.k === 'img' || q.k === 'group').sort((a, b) => a.box[0] + a.box[2] / 2 - b.box[0] - b.box[2] / 2); if (!pics.length) return null;
    let G = mapOf(F); const base = c.k === 'img', used = new Set(F.cells.map(q => q.name)), out = [], extra = new Map(pics.map(p => [p, []])), own = [];
    for (const b of c.kids.filter(q => q.k === 'box')) { const x = c.box[0] + b.rect[0] / 100 * c.box[2], y = c.box[1] + b.rect[1] / 100 * c.box[3], w = b.rect[2] / 100 * c.box[2], h = b.rect[3] / 100 * c.box[3], on_ = [...pics].sort((p, q) => q.i - p.i).find(p => p.i < b.i && x + w / 2 > p.box[0] && x + w / 2 < p.box[0] + p.box[2] && y + h / 2 > p.box[1] && y + h / 2 < p.box[1] + p.box[3]); let on = on_;
      if (!on && !base) on = pics[0]; if (on) extra.get(on).push(`${TAB}box ${one((x - on.box[0]) / on.box[2] * 100)},${one((y - on.box[1]) / on.box[3] * 100)} ${one(w / on.box[2] * 100)}x${one(h / on.box[3] * 100)} ${b.text}`.trimEnd()); else own.push(b); }
    const rows = []; if (base) rows.push([c, ...pics]); else for (const p of [...pics].sort((a, b) => a.box[1] - b.box[1])) { const r = rows[rows.length - 1]; if (r && p.box[1] < r[0].box[1] + r[0].box[3] / 2) r.push(p); else rows.push([p]); }
    pics.splice(0, pics.length, ...rows.flatMap(r => base ? r.slice(1) : r.sort((a, b) => a.box[0] + a.box[2] / 2 - b.box[0] - b.box[2] / 2)));
    const names = pics.map((p, i) => { if (!i && !base) return c.name; const l = [...'abcdefghijklmnopqrstuvwxyz'].find(q => !used.has(q)); used.add(l); return l; });
    const h = c.rr[1] - c.rr[0] + 1, w = c.cc[1] - c.cc[0] + 1, H = lcm(h, rows.length), W = rows.reduce((a, r) => lcm(a, r.length), w), on = (i, r) => i >= r[0] && i <= r[1];
    G = G.flatMap((r, y) => Array.from({ length: on(y, c.rr) ? H / h : 1 }, () => r.flatMap((l, x) => Array(on(x, c.cc) ? W / w : 1).fill(l))));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = rows[Math.floor(y / H * rows.length)], q = r[Math.floor(x / W * r.length)]; G[c.rr[0] + y][c.cc[0] + x] = q === c ? c.name : names[pics.indexOf(q)]; }
    G = tidy(G);
    const lab = base ? [] : c.kids.filter(q => q.k === 'label').flatMap(q => block(F, q)), ch = gone(c, {}); if (base) { for (let i = c.i; i <= c.last; i++) delete ch[i]; for (const p of pics) gone(p, ch); for (const b of c.kids.filter(q => q.k === 'box' && !own.includes(q))) ch[b.i] = null; }
    pics.forEach((p, i) => { const B = block(F, p, -1); B[0] = `[${names[i]}] ` + B[0].trim().replace(/\s+at\s+-?[\d.]+,.*$/, ''); out.push(...B, ...extra.get(p), ...(i ? [] : lab)); });
    if (base) ch[c.last] = [...(ch[c.last] === null ? [] : [F.lines[c.last]]), ...out]; else ch[c.i] = out; return put(F, setMap(F, G, ch));
  }
  return { parse, layout, swap, move, remove, place, restack, crop, duplicate, addBox, add, isPicture, group, ungroup, layers, aspect, one };
})();
