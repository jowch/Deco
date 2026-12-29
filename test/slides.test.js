import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Deck as D } from '../src/core.js';

const is = (name, got, want) => test(name, () => assert.equal(got?.src ?? got, want));
const N = '---\ntags: x\n---\n# One\n\nhi[^a]\n\n## Two\n\n%% say this\nand that %%\n\n---\n\n{dark}\n\n> Quote\n\n{right 1/3}\n## Four\n\n- a\n\n[^a]: Ref A\n[^b]: Ref B\n  more\n';
is('add in the middle', D.addSlide(N, 0), N.replace('## Two', '## New slide\n\n## Two'));
is('add at the end stays above the references', D.addSlide(N, 3), N.replace('- a\n', '- a\n\n## New slide\n'));
is('add before a slide with no heading keeps its separator', D.addSlide(N, 1), N.replace('\n\n---\n\n{dark}', '\n\n## New slide\n\n---\n\n{dark}'));
is('add to an empty note', D.addSlide('', 0), '## New slide');
is('add to a note with only properties', D.addSlide('---\na: 1\n---\n', 0), '---\na: 1\n---\n## New slide');
is('move first to second', D.moveSlide('# A\n\n## B\n\n## C\n', 0, 1), '## B\n\n# A\n\n## C\n');
is('move last to first leaves the references', D.moveSlide(N, 3, 0), '---\ntags: x\n---\n{right 1/3}\n## Four\n\n- a\n\n# One\n\nhi[^a]\n\n## Two\n\n%% say this\nand that %%\n\n---\n\n{dark}\n\n> Quote\n\n[^a]: Ref A\n[^b]: Ref B\n  more\n');
is('a slide with no heading takes its separator along', D.moveSlide(N, 2, 1), N.replace('\n\n---\n\n{dark}\n\n> Quote', '').replace('## Two', '---\n\n{dark}\n\n> Quote\n\n## Two'));
is('no heading, moved first', D.moveSlide('# A\n\n---\n\nwords\n', 1, 0), 'words\n\n---\n\n# A\n');
is('first slide with no heading, moved', D.moveSlide('words\n\n# A\n', 0, 1), '# A\n\n---\n\nwords\n');
is('decks that write --- everywhere keep them', D.moveSlide('# A\n\n---\n\n# B\n\n---\n\n# C\n', 0, 2), '# B\n\n---\n\n# C\n\n---\n\n# A\n');
is('delete first', D.removeSlide('# A\n\n---\n\nx\n\n# B\n', 0), 'x\n\n# B\n');
is('delete last keeps the references', D.removeSlide(N, 3), N.replace('{right 1/3}\n## Four\n\n- a\n\n', ''));
is('delete the only slide', D.removeSlide('# A\n', 0), '\n');
is('a cited reference outlives the slide it is written on', D.removeSlide('# A\n\nx[^q]\n\n## B\n\ny[^q] z[^r]\n\n[^q]: Q\n[^r]: R\n\n## C\n', 1), '# A\n\nx[^q]\n\n## C\n\n[^q]: Q\n');
is('duplicate', D.copySlide('# A\n\nx[^q]\n\n[^q]: Q\n\n## B\n', 0), '# A\n\nx[^q]\n\n[^q]: Q\n\n# A\n\nx[^q]\n\n## B\n');
is('a slide that leaves a code block open cannot move up', D.moveSlide('# A\n\n## B\n\n```\ncode\n', 1, 0), null);
is('a heading inside code is not a slide', D.moveSlide('# A\n\n```\n# not\n```\n\n## B\n', 0, 1), '## B\n\n# A\n\n```\n# not\n```\n');
is('Windows line ends', D.moveSlide('# A\r\n\r\nwords\r\n\r\n---\r\n\r\nx\r\n', 1, 0), 'x\r\n\r\n---\r\n\r\n# A\r\n\r\nwords\r\n');

const deck = fs.readFileSync(new URL('../example/Talk.md', import.meta.url), 'utf8');
for (const [name, src] of [['small deck', N], ['sample deck', deck]]) test('every move, delete and copy on the ' + name, () => {
  const B = D.slideText(src).body, n = B.length, cites = s => D.parse(s).map(q => q.refs.map(r => r.id + r.missing).sort().join());
  const C = cites(src);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) if (i !== j) {
      const r = D.moveSlide(src, i, j), want = [...B], c = [...C]; want.splice(j, 0, ...want.splice(i, 1)); c.splice(j, 0, ...c.splice(i, 1));
      assert.deepEqual(D.slideText(r.src).body, want); assert.deepEqual(cites(r.src), c); assert.deepEqual(D.slideText(D.moveSlide(r.src, j, i).src).body, B);
    }
    const d = D.removeSlide(src, i); assert.deepEqual(D.slideText(d.src).body, B.filter((_, k) => k !== i)); assert.deepEqual(cites(d.src), C.filter((_, k) => k !== i));
    const e = D.copySlide(src, i); assert.equal(D.slideText(e.src).body[i + 1], B[i]); assert.equal(D.removeSlide(e.src, i + 1).src, src);
    const a = D.addSlide(src, i); assert.equal(D.removeSlide(a.src, i + 1).src, src);
  }
});
