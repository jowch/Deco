# Deco

An Obsidian plugin that shows a Markdown note as slides. You write the text in the note, arrange the figures on the slide, and every drag is saved back as short, readable markup. Exports editable PowerPoint files.

Early version (0.1.0, a pre-release), desktop only. The markup may still change, and the plugin rewrites notes, so try it in a test vault first.

## Install by hand

1. `npm install && npm run build`
2. Copy `dist/main.js` and `dist/manifest.json` into `<your vault>/.obsidian/plugins/deco/`.
3. In Obsidian, open Settings, Community plugins, and turn on **Deco**.
4. Open a note and run the command **Deco: Open slides for this note**.

`example/` is a sample deck you can copy into a vault.

## Versions

Every build is a pre-release of 0.1.0. The version stays there until the maintainer decides otherwise, and only the build number goes up. Run `npm run package` for each build that is handed to someone: it raises `build` in `package.json` by one and writes `dist/deco-0.1.0-build.N.zip`. Commit the new number with it. Obsidian shows it under Settings, Community plugins. Builds 1 to 6 were called 0.1.0, 0.1.1, 0.1.2, 0.2.0, 0.3.0 and 0.3.1.

## Slides

The toolbar adds a slide, text, a white box or a picture. The icons after that act on what is selected: crop, group or ungroup, bring forward, send back, and back to layout, which gives a block you placed by hand back to the automatic layout. An icon that does not apply is grey. Point at one to see its name and key. Everything else, such as Duplicate, Delete and Make footer, is in the menu you get from a right click or the last icon.

Under the slide are all slides. Drag one to move it, or right-click it to duplicate or delete it. After clicking one:

| Key | It does |
| --- | --- |
| Arrows | Go to the previous or next slide |
| Ctrl or Cmd + arrow | Move this slide |
| Ctrl or Cmd + D | Duplicate it |
| Delete | Delete it |
| Ctrl + M | New slide after this one |

Notes, tags and pictures travel with their slide, and the text of the other slides is never changed. References at the end of the note stay there. If you delete a slide, a reference written on it is kept only if another slide cites it.

**Text** opens a box to type in. The words join the layout and the rest makes room; drag them to place them yourself. Double-click any text on the slide to change it.

## Markup

A `#` or `##` heading starts a slide (`---` also works, for slides without a heading). Pictures on one line form a row of equal height. Without any tags, the layout decides.

| You write | It means |
| --- | --- |
| `{right 1/3}` | Put the next block there and make room for it. Also `left`, `top`, `bottom`, corners, and `bleed` |
| `{full}` | The picture is the background |
| `{62,52 24x36}` | On top of the slide at that spot: across, down, width, height, in percent |
| `{crop top 20}`, `{crop 3,9 44x37}` | Trim the picture on the next line. Several pictures: split with <code>&#124;</code> |
| `{box 10,20 8x6}` | A white box, on top |
| `{footer}`, `{dark}` | Small print along the bottom, dark slide |

A line of text under a row of pictures is its caption, one per picture when split with `|`. Markdown footnotes become references at the bottom of each slide that cites them. `%% comments %%` become speaker notes.

Figures made of several pieces go in a `figure` block:

````
```figure
a b
c b

[a] paper.png
    crop 3,9 44x37
    label Control
[c] paper.png
    crop 3,59 44x37
    label Treated
[b] group 4:3
    field-b.png at 0,0 wide 100
    box 4,5 24x11 Day 3
```
````

The letters show where each panel goes. An indented line belongs to the line above it. Numbers are percent of whatever the piece sits on, and later lines are on top.

## Code

- `src/core.js`: parser, layout and write-back. No DOM or Obsidian dependency.
- `src/figure.js`: the `figure` block.
- `src/editor.js`: the slide editor. It gets its text and pictures from a host.
- `src/main.js`: the Obsidian host (vault pictures, undo, renames, export file).
- `src/pptx.js`: PowerPoint export, with fixes to PptxGenJS output.

`npm test` runs the parser, layout and edit tests in a second. `npm run verify` drives the plugin in real Obsidian and measures it against [verify/TARGET.md](verify/TARGET.md); see [verify/README.md](verify/README.md).

## Known limits

- PowerPoint changes do not come back to the note.
- A white edge drawn behind an inset is a separate box and does not follow it.
- Labels in a `figure` block are typed, not added on the slide.
- Ungrouping loses the exact overlaps (undo restores them).
- PowerPoint export has only been checked in LibreOffice.
