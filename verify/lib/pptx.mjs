// Reads a .pptx the way PowerPoint would, from its XML. It shares no code with the exporter.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import { ROOT } from './app.mjs';
const kids = (e, n) => [...(e?.childNodes || [])].filter(c => c.nodeName === n), kid = (e, n) => kids(e, n)[0], all = (e, n) => [...e.getElementsByTagName(n)], num = (e, a) => +(e?.getAttribute(a) || 0);
export async function readPptx(file) {
  const zip = await JSZip.loadAsync(fs.readFileSync(file)), xml = async n => new DOMParser().parseFromString(await zip.file(n).async('string'), 'text/xml'), pres = await xml('ppt/presentation.xml'), size = all(pres, 'p:sldSz')[0], W = num(size, 'cx'), H = num(size, 'cy');
  const rels = async n => { const f = n.replace(/([^/]+)$/, '_rels/$1.rels'), out = {}; if (zip.file(f)) for (const r of all(await xml(f), 'Relationship')) out[r.getAttribute('Id')] = { to: r.getAttribute('TargetMode') === 'External' ? null : path.posix.normalize(path.posix.join(path.posix.dirname(n), r.getAttribute('Target'))), type: r.getAttribute('Type').split('/').pop() }; return out; };
  const pr = await rels('ppt/presentation.xml'), slides = [], broken = [];
  for (const id of all(pres, 'p:sldId')) {
    const n = pr[id.getAttribute('r:id')].to, x = await xml(n), R = await rels(n), shapes = [];
    for (const r of Object.values(R)) if (r.to && !zip.file(r.to)) broken.push(n + ' points at a missing ' + r.to);
    const walk = (e, group, map) => { for (const s of [...e.childNodes]) {
      if (s.nodeName === 'p:grpSp') { const t = kid(kid(s, 'p:grpSpPr'), 'a:xfrm'), o = kid(t, 'a:off'), c = kid(t, 'a:chOff'), q = kid(t, 'a:ext'), ce = kid(t, 'a:chExt'), sx = num(q, 'cx') / (num(ce, 'cx') || 1), sy = num(q, 'cy') / (num(ce, 'cy') || 1); walk(s, group ?? shapes.length, (X, Y, w, h) => map(num(o, 'x') + (X - num(c, 'x')) * sx, num(o, 'y') + (Y - num(c, 'y')) * sy, w * sx, h * sy)); continue; }
      if (!['p:sp', 'p:pic', 'p:graphicFrame'].includes(s.nodeName)) continue; const t = all(s, 'a:xfrm')[0] || all(s, 'p:xfrm')[0], [X, Y, w, h] = map(num(kid(t, 'a:off'), 'x'), num(kid(t, 'a:off'), 'y'), num(kid(t, 'a:ext'), 'cx'), num(kid(t, 'a:ext'), 'cy'));
      const text = all(s, 'a:p').map(p => all(p, 'a:t').map(q => q.textContent).join('')).join('\n'), ph = all(s, 'p:ph')[0], src = all(s, 'a:srcRect')[0], c = all(s, 'p:cNvPr')[0], fill = kid(kid(s, 'p:spPr'), 'a:solidFill');
      shapes.push({ id: c.getAttribute('id'), name: c.getAttribute('name'), alt: c.getAttribute('descr'), kind: s.nodeName === 'p:pic' ? 'picture' : s.nodeName === 'p:graphicFrame' ? 'table' : fill && !(all(fill, 'a:alpha').length) ? 'box' : fill ? 'shade' : 'text', group, text, title: ph?.getAttribute('type') === 'title' || ph?.getAttribute('type') === 'ctrTitle', placeholder: !!ph, sizes: all(s, 'a:rPr').map(q => num(q, 'sz') / 100).filter(Boolean), crop: src && ['l', 't', 'r', 'b'].map(k => num(src, k) / 1000), x: X / W * 100, y: Y / H * 100, w: w / W * 100, h: h / H * 100 });
    } };
    walk(all(x, 'p:spTree')[0], null, (...q) => q);
    const ids = all(x, 'p:cNvPr').map(q => q.getAttribute('id')), twice = ids.filter((q, i) => ids.indexOf(q) !== i); if (twice.length) broken.push(`${n} uses the shape id ${twice[0]} twice`);
    const nr = Object.values(R).find(r => r.type === 'notesSlide'), notes = nr ? all(await xml(nr.to), 'p:sp').filter(s => all(s, 'p:ph')[0]?.getAttribute('type') === 'body').map(s => all(s, 'a:p').map(p => all(p, 'a:t').map(q => q.textContent).join('')).join('\n')).join('\n') : '';
    slides.push({ shapes, notes });
  }
  return { slides, broken, media: zip.file(/^ppt\/media\//).length };
}
export function validate(file) { // Microsoft's Open XML validator, if .NET is here
  const out = path.join(process.env.DECO_VERIFY_CACHE || path.join(os.homedir(), '.cache/deco-verify'), 'ooxml'), dll = path.join(out, 'ooxml.dll');
  try { execFileSync('dotnet', ['--version'], { stdio: 'ignore' }); } catch { throw new Error('This check needs the .NET SDK (Ubuntu: apt-get install dotnet-sdk-8.0)'); }
  if (!fs.existsSync(dll)) { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ooxml-')); fs.cpSync(path.join(ROOT, 'verify/ooxml'), tmp, { recursive: true }); execFileSync('dotnet', ['build', '-c', 'Release', '-o', out, tmp], { stdio: ['ignore', 'ignore', 'inherit'] }); }
  return execFileSync('dotnet', [dll, file], { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
}
export function render(file, dir) { // every slide as a picture, drawn by LibreOffice
  execFileSync('soffice', ['--headless', '-env:UserInstallation=file://' + path.join(dir, 'lo'), '--convert-to', 'pdf', '--outdir', dir, file], { stdio: 'ignore', timeout: 100000 }); const pdf = path.join(dir, path.basename(file).replace(/\.pptx$/, '.pdf'));
  execFileSync('pdftoppm', ['-r', '96', '-png', pdf, path.join(dir, 'page')]); return fs.readdirSync(dir).filter(f => /^page.*png$/.test(f)).sort().map(f => path.join(dir, f));
}
