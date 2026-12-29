// Scene -> native PowerPoint objects.
import PptxGenJS from 'pptxgenjs';
import JSZip from 'jszip';
import { Deck } from './core.js';
export const THEMES = {
  '': { bg: 'FFFFFF', ink: '15181E', soft: '5A606B', accent: 'D6361A', rule: 'D5D8DD' },
  dark: { bg: '15181E', ink: 'FFFFFF', soft: 'B4BAC4', accent: 'FF7A5C', rule: '444A55' },
  photo: { bg: '15181E', ink: 'FFFFFF', soft: 'FFFFFF', accent: 'FFFFFF', rule: 'FFFFFF' },
};
export async function toPptx(slides, scenes, images, source) {
  const P = new PptxGenJS(), IN = 96, i = v => +(v / IN).toFixed(3), pt = v => +(v * .75).toFixed(1);
  P.layout = 'LAYOUT_WIDE'; P.theme = { headFontFace: Deck.FONT, bodyFontFace: Deck.FONT };
  const S = P.SchemeColor, crops = {};
  for (const [n, t] of Object.entries(THEMES)) P.defineSlideMaster({
    title: 'Deck ' + (n || 'light'), background: { color: n === '' ? 'FFFFFF' : t.bg },
    objects: [{ placeholder: { options: { name: 'title', type: 'title', x: i(64), y: i(56), w: i(1152), h: i(60), margin: 0, align: 'left', valign: 'top' }, text: '' } }],
  });
  slides.forEach((sl, si) => {
    const sc = scenes[si], t = THEMES[sc.style], light = sc.style === '', s = P.addSlide({ masterName: 'Deck ' + (sc.style || 'light') });
    const col = (r, n) => light || n?.fill ? { ink: S.text1, soft: S.text2, accent: S.accent1 }[r] : t[r];
    let titled = false;
    const named = (n, name) => ({ objectName: (n.cell?.grp != null ? 'g' + n.cell.grp + '~' : n.panel && n.panel.kids.some(q => q.show ?? q.text ?? q.src ?? q.rect) ? 'g' + (1000 * (n.cell.start + 1) + n.panel.i) + '~' : '') + name });
    for (const n of sc.nodes) {
      const box = { x: i(n.x), y: i(n.y), w: i(n.w), h: i(n.h) };
      if (n.kind === 'zone') continue;
      if (n.kind === 'img') {
        if (n.missing) continue;
        // The whole original goes in; the crop is added below as PowerPoint's own, so it can be undone there.
        s.addImage({ ...box, ...named(n, n.alt || 'Picture'), data: full(images[n.src]), altText: n.alt }); (crops[si + 1] ||= []).push([n.crop, images[n.src]]);
        if (n.back) s.addShape('rect', { x: 0, y: 0, w: i(1280), h: i(720), fill: { color: '000000', transparency: 55 } });
      } else if (n.kind === 'box') s.addShape('rect', { ...box, fill: { color: 'FFFFFF' }, ...named(n, 'Box') });
      else if (n.kind === 'table') {
        const T = n.table;
        s.addTable(T.rows.map((r, ri) => r.cells.map(c => ({
          text: c.map(x => ({ text: x.t, options: { bold: !ri || !!x.b, ...(x.sup ? { superscript: true } : {}), italic: !!x.i, ...(x.code ? { fontFace: Deck.MONO } : {}) } })),
          options: { bold: !ri, color: ri ? col('ink') : col('accent'), border: [{ type: 'none' }, { type: 'none' }, { type: 'solid', pt: ri ? .75 : 1.5, color: ri ? t.rule : t.accent }, { type: 'none' }], valign: 'middle', margin: [0, .12, 0, 0] },
        }))), { ...box, h: i(T.h), colW: T.cols.map(i), rowH: T.rows.map(r => i(r.h)), fontSize: pt(T.size), fontFace: Deck.FONT, ...named(n, 'Table') });
      } else {
        const out = [];
        n.paras.forEach((p, pi) => p.runs.forEach((r, ri) => out.push({ text: r.t, options: {
          fontSize: pt(p.size), bold: p.k[0] === 'h' || !!r.b, ...(r.sup ? { superscript: true } : {}), italic: !!r.i, fontFace: r.code ? Deck.MONO : Deck.FONT, color: p.k === 'p' || p.k === 'cap' || p.k === 'ref' ? col('soft', n) : col('ink', n),
          lineSpacing: pt(p.lh), paraSpaceBefore: pt(p.before), ...(r.url ? { hyperlink: { url: r.url } } : {}),
          ...(p.k === 'li' ? { bullet: p.num ? { type: 'number', indent: pt(p.size * 1.1) } : { indent: pt(p.size * 1.1) }, indentLevel: p.lvl } : {}),
          ...(ri === p.runs.length - 1 && pi < n.paras.length - 1 ? { breakLine: true } : {}),
        } })));
        const asTitle = n.title && !titled && n.cell.grp == null; titled ||= asTitle;
        s.addText(out, { ...box, margin: 0, valign: n.valign, align: n.align || 'left', fit: 'none', ...(n.turn ? { vert: 'vert270' } : {}), ...(n.item ? { wrap: false } : {}), ...(n.fill ? { fill: { color: 'FFFFFF' } } : {}), ...named(n, asTitle ? 'Deck title' : n.refs ? 'References' : n.small ? 'Footer' : n.caption ? 'Caption' : n.item ? 'Label' : 'Text') });
      }
    }
    if (sl.notes.length) s.addNotes(sl.notes.join('\n'));
  });
  const zip = await JSZip.loadAsync(await P.write({ outputType: 'arraybuffer' }));
  for (const [n, list] of Object.entries(crops)) {
    const f = `ppt/slides/slide${n}.xml`; let j = 0; const e = v => Math.round(v * 1e5);
    zip.file(f, (await zip.file(f).async('string')).replace(/(<p:blipFill>.*?)<a:stretch>/gs, (m, a) => { const [c, im] = list[j++]; return `${a}<a:srcRect l="${e(c.x / im.w)}" t="${e(c.y / im.h)}" r="${e(1 - (c.x + c.w) / im.w)}" b="${e(1 - (c.y + c.h) / im.h)}"/><a:stretch>`; }));
  }
  // PptxGenJS ignores a placeholder's own size, so titles go in as text boxes and are promoted to real title placeholders here.
  for (const f of zip.file(/^ppt\/slides\/slide\d+\.xml$/)) zip.file(f.name, (await f.async('string')).replace(/(name="Deck title"[^>]*>(?:(?!<p:nvPr).)*?)<p:nvPr\s*(?:\/>|>\s*<\/p:nvPr>)/gs, '$1<p:nvPr><p:ph type="title"/></p:nvPr>').replace(/(name="Deck title".*?<p:cNvSpPr) txBox="1"/gs, '$1'));
  // PptxGenJS also puts the layout's title on every slide as a second, empty box ("Click to add title"). Ours is the title, so that one goes.
  for (const f of zip.file(/^ppt\/slides\/slide\d+\.xml$/)) zip.file(f.name, (await f.async('string')).replace(/<p:sp>(?:(?!<\/p:sp>).)*?<\/p:sp>/gs, m => /<p:ph\s[^>]*hasCustomPrompt/.test(m) ? '' : m));
  // The layout's title looks like the deck's, so new slides and PowerPoint's Reset keep the style.
  for (const f of zip.file(/^ppt\/slideLayouts\/slideLayout\d+\.xml$/)) {
    const x = await f.async('string'), name = x.match(/<p:cSld name="Deck (\w+)"/)?.[1]; if (!name) continue; const ink = name === 'light' ? '<a:schemeClr val="tx1"/>' : `<a:srgbClr val="${THEMES[name].ink}"/>`;
    zip.file(f.name, x.replace(/<p:ph\s[^>]*type="title"[^>]*\/>/, '<p:ph type="title"/>').replace(/name="Text 0"/, 'name="Title"').replace(/<p:txBody>.*?<\/p:txBody>/s, `<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:normAutofit/></a:bodyPr><a:lstStyle><a:lvl1pPr algn="l" marL="0" indent="0"><a:lnSpc><a:spcPts val="3450"/></a:lnSpc><a:buNone/><a:defRPr sz="3150" b="1"><a:solidFill>${ink}</a:solidFill><a:latin typeface="${Deck.FONT}"/></a:defRPr></a:lvl1pPr></a:lstStyle><a:p><a:r><a:rPr lang="en-US"/><a:t>Click to add title</a:t></a:r></a:p></p:txBody>`));
  }
  // Blocks grouped on the slide become real PowerPoint groups.
  for (const f of zip.file(/^ppt\/slides\/slide\d+\.xml$/)) {
    let id = 5000, run = null; const x = await f.async('string'), parts = x.split(/(<p:(sp|pic|graphicFrame)>.*?<\/p:\2>)/s), out = []; // [between, shape, tag, between, ...]
    const flush = () => { if (!run) return; const X = run.xs.map(s => s.match(/<(?:a|p):xfrm[^>]*>\s*<a:off x="(-?\d+)" y="(-?\d+)"\s*\/>\s*<a:ext cx="(\d+)" cy="(\d+)"/).slice(1).map(Number)), l = Math.min(...X.map(q => q[0])), t = Math.min(...X.map(q => q[1])), w = Math.max(...X.map(q => q[0] + q[2])) - l, h = Math.max(...X.map(q => q[1] + q[3])) - t;
      out.push(`<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id++}" name="Group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="${l}" y="${t}"/><a:ext cx="${w}" cy="${h}"/><a:chOff x="${l}" y="${t}"/><a:chExt cx="${w}" cy="${h}"/></a:xfrm></p:grpSpPr>${run.xs.join('')}</p:grpSp>`); run = null; };
    for (let i = 0; i < parts.length; i += 3) { const gap = parts[i], shape = parts[i + 1]; if (gap.trim()) flush(); if (gap.trim()) out.push(gap); if (!shape) continue;
      const g = shape.match(/<p:cNvPr [^>]*?name="(g\d+)~/)?.[1], clean = shape.replace(/(<p:cNvPr [^>]*?name=")g\d+~/, '$1'); if (g !== run?.g) flush(); if (g) { run ||= { g, xs: [] }; run.xs.push(clean); } else out.push(clean); }
    flush(); zip.file(f.name, out.join(''));
  }
  // PptxGenJS repeats a paragraph's settings before every run, and lists the notes master too late. The format allows neither.
  for (const f of zip.file(/^ppt\/slides\/slide\d+\.xml$/)) zip.file(f.name, (await f.async('string')).replace(/<a:p>(.*?)<\/a:p>/gs, (m, x) => { const S = /<a:pPr\b(?:[^>]*\/>|.*?<\/a:pPr>)/gs, one = x.match(S)?.[0]; return one ? '<a:p>' + one + x.replace(S, '') + '</a:p>' : m; }));
  const pres = 'ppt/presentation.xml'; const px = await zip.file(pres).async('string'); const notes = px.match(/<p:notesMasterIdLst>.*?<\/p:notesMasterIdLst>/s)?.[0];
  if (notes) zip.file(pres, px.replace(notes, '').replace('</p:sldMasterIdLst>', '</p:sldMasterIdLst>' + notes));
  // One copy of each picture, however many panels are cut from it.
  const seen = {}, swapTo = {};
  for (const f of zip.file(/^ppt\/media\//)) { const d = await f.async('base64'), k = d.length + d.slice(0, 200) + d.slice(d.length >> 1, (d.length >> 1) + 2000) + d.slice(-200), n = f.name.split('/').pop(); if (seen[k]) { swapTo[n] = seen[k]; zip.remove(f.name); } else seen[k] = n; }
  if (Object.keys(swapTo).length) for (const f of zip.file(/^ppt\/slides\/_rels\/.*\.rels$/)) zip.file(f.name, (await f.async('string')).replace(/(\.\.\/media\/)([^"]+)/g, (m, p, n) => p + (swapTo[n] || n)));
  // Real theme colours, so PowerPoint's own colour picker and variants work on the deck.
  const t = THEMES[''], th = 'ppt/theme/theme1.xml'; let x = await zip.file(th).async('string');
  const set = (n, c) => { x = x.replace(new RegExp(`<a:${n}>.*?</a:${n}>`, 's'), `<a:${n}><a:srgbClr val="${c}"/></a:${n}>`); };
  set('dk1', t.ink); set('lt1', t.bg); set('dk2', t.soft); set('lt2', 'F2F3F5'); set('accent1', t.accent); set('hlink', t.accent);
  zip.file(th, x);
  // Carry the Markdown inside the file as a custom XML part, so the .pptx can be reopened as a deck.
  const guid = '{6B1F4E0A-3C52-4D7B-9E11-0D3C5A7F2B10}', X = 'http://schemas.openxmlformats.org/officeDocument/2006/';
  zip.file('customXml/item1.xml', `<?xml version="1.0" encoding="UTF-8"?><deck xmlns="urn:markdown-deck:source" encoding="base64">${b64(source)}</deck>`);
  zip.file('customXml/itemProps1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="no"?><ds:datastoreItem ds:itemID="${guid}" xmlns:ds="${X}customXml"><ds:schemaRefs><ds:schemaRef ds:uri="urn:markdown-deck:source"/></ds:schemaRefs></ds:datastoreItem>`);
  zip.file('customXml/_rels/item1.xml.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${X}relationships/customXmlProps" Target="itemProps1.xml"/></Relationships>`);
  const rel = 'ppt/_rels/presentation.xml.rels'; zip.file(rel, (await zip.file(rel).async('string')).replace('</Relationships>', `<Relationship Id="rIdDeckSrc" Type="${X}relationships/customXml" Target="../customXml/item1.xml"/></Relationships>`));
  // PptxGenJS lists one slide master per slide but writes one file; drop the phantom entries that can trigger a repair prompt.
  let ct = await zip.file('[Content_Types].xml').async('string');
  ct = ct.replace(/<Override PartName="\/ppt\/slideMasters\/(slideMaster\d+\.xml)"[^>]*\/>/g, (m, f) => zip.file('ppt/slideMasters/' + f) ? m : '')
    .replace('</Types>', '<Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/></Types>');
  if (!/Extension="xml"/.test(ct)) ct = ct.replace('<Override', '<Default Extension="xml" ContentType="application/xml"/><Override');
  zip.file('[Content_Types].xml', ct);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}
export async function sourceFromPptx(buf) {
  const zip = await JSZip.loadAsync(buf);
  for (const f of zip.file(/^customXml\/item\d+\.xml$/)) { const m = (await f.async('string')).match(/urn:markdown-deck:source[^>]*>([^<]+)</); if (m) return new TextDecoder().decode(Uint8Array.from(atob(m[1]), c => c.charCodeAt(0))); }
  return null;
}
const b64 = s => { let o = ''; for (const c of new TextEncoder().encode(s)) o += String.fromCharCode(c); return btoa(o); };
function full(im) { if (!im.url) { const cv = document.createElement('canvas'), k = Math.min(1, 2400 / Math.max(im.w, im.h)); cv.width = Math.round(im.w * k); cv.height = Math.round(im.h * k); cv.getContext('2d').drawImage(im.el, 0, 0, cv.width, cv.height); im.url = cv.toDataURL('image/png'); } return im.url; }
