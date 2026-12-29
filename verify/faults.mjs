// Builds that are broken on purpose. Each must be caught by every check it names; if not, the check is not doing its job.
// When a bug reaches a person, add it here, so the layer is shown to catch it from then on.
export const FAULTS = [
  { name: 'version 0.1.0, as it was handed out: an empty second title box on every exported slide', build: '835fbf3', caught: ['export/titles', 'things/white-box-in-a-figure/select'] },
  { name: 'version 0.1.1, as it was handed out: white boxes in a figure cannot be picked or moved', build: '649a1e2', caught: ['things/white-box-in-a-figure/select', 'things/white-box-in-a-figure/drag', 'things/white-box-in-a-figure/drag-selected', 'things/box-with-words-in-a-figure/drag', 'things/white-box-in-a-group-panel/drag'], passes: ['export/titles'] },
  { name: 'dragging moves things nine tenths of the way', file: 'editor.js', from: 'const nodes = scenes[at].nodes, k = Deck.W / stage.clientWidth,', to: 'const nodes = scenes[at].nodes, k = Deck.W / stage.clientWidth * .9,', caught: ['things/picture/drag', 'things/white-box/drag', 'multi/move'] },
  { name: 'an edit tidies spaces elsewhere in the note', file: 'core.js', from: 'const patch = (src, list) => { let out', to: "const patch = (src, list) => { src = src.replace(/ \\n/g, '\\n'); let out", caught: ['things/picture/drag'] },
  { name: 'one Ctrl+Z takes back two edits', file: 'main.js', from: 'if (n) { n.editor.undo();', to: 'if (n) { n.editor.undo(); n.editor.undo();', caught: ['undo/many'] },
  { name: 'later blocks are drawn underneath', file: 'core.js', from: '? 1 + slide.cells.indexOf(n.cell) : 0;', to: '? 99 - slide.cells.indexOf(n.cell) : 0;', caught: ['layers/order', 'layers/box-covers'] },
  { name: 'a change made elsewhere is overwritten', file: 'main.js', from: 'if (lf(now) === lf(was)) return t; other = now; return now;', to: 'return t;', caught: ['safe/outside-change-closed'] },
  { name: 'renames are not followed into figure blocks', file: 'main.js', from: 'if (!inside) return l;', to: 'return l;', caught: ['safe/rename-picture'] },
  { name: 'text may shrink until nobody can read it', file: 'core.js', from: 'const MIN_K = 0.75;', to: 'const MIN_K = 0.3;', more: [['.85, .8, MIN_K]', '.85, .8, .6, .45, MIN_K]']], caught: ['layout/too-much-text'] },
  { name: 'line breaks are counted for a box wider than it is', file: 'core.js', from: '(width - ind) * .97, measure', to: '(width - ind) * 1.4, measure', caught: ['layout/opening'] },
  { name: 'exported crops trim the wrong side', file: 'pptx.js', from: 'r="${e(1 - (c.x + c.w) / im.w)}"', to: 'r="${e(c.x / im.w)}"', caught: ['export/crops', 'export/looks'] },
  { name: 'captions are missing from the export', file: 'pptx.js', from: "if (n.kind === 'zone') continue;", to: "if (n.kind === 'zone' || n.caption) continue;", caught: ['export/places'] },
  { name: 'speaker notes are missing from the export', file: 'pptx.js', from: "if (sl.notes.length) s.addNotes(sl.notes.join('\\n'));", to: '', caught: ['export/notes'] },
  { name: 'groups fall apart in the export', file: 'pptx.js', from: 'if (g) { run ||= { g, xs: [] }; run.xs.push(clean); }', to: 'if (false) {}', caught: ['export/groups'] },
];
