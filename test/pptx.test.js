import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { Deck } from '../src/core.js';
import { toPptx } from '../src/pptx.js';

const measure = (t, f) => t.length * .5 * parseFloat(f.match(/(\d+)px/)[1]);

test('each slide has one title placeholder, holding its heading', async () => {
  const md = '# Big opening\n\nA line.\n\n## Second slide\n\n- a\n- b\n\n## Dark one\n\n{dark}\n\nwords\n\n---\n\n> No heading here\n';
  const slides = Deck.parse(md), scenes = slides.map(s => Deck.solve(s, { measure, images: {} }));
  const zip = await JSZip.loadAsync(await (await toPptx(slides, scenes, {}, md)).arrayBuffer()), want = ['Big opening', 'Second slide', 'Dark one', null];
  assert.equal(slides.length, want.length);
  for (const [i, w] of want.entries()) {
    const x = await zip.file(`ppt/slides/slide${i + 1}.xml`).async('string'), held = x.match(/<p:sp>.*?<\/p:sp>/gs).filter(s => s.includes('<p:ph'));
    assert.equal(held.length, w ? 1 : 0); if (w) assert.ok(held[0].includes(`<a:t>${w}</a:t>`));
  }
  for (const f of zip.file(/slideLayouts\/slideLayout\d+\.xml$/)) { const x = await f.async('string'); if (x.includes('name="Deck ')) assert.match(x, /<p:ph type="title"\/>.*sz="3150" b="1"/s); }
});
