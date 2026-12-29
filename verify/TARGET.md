# What Deco has to do

This is the target the checks in this folder measure against. The day-one list is the finish line: someone can make a short deck in Deco from start to finish, without losing work and without opening another tool until they present. Where the list is silent, Google Slides is the reference for how things should behave.

`npm run verify` reads this file. Every line below has checks behind it, named after the word in bold, and the report is grouped the same way. Change the target here first, then the checks, then the code.

## Day one

- **slides**: Add, delete, duplicate and reorder slides. No other slide's text changes by a character.
- **words**: Type in the note and see it on the slide at once, or double-click text on the slide and change it there. A half-typed note never breaks the slides.
- **pictures**: Paste, drop or pick pictures, or type a link the way Obsidian writes it. They show, whole and in the right shape.
- **select**: One click selects the thing under the pointer, whatever it is, and the outline shows which. A right click does too, and offers what can be done with it.
- **move**: Drag anything, or nudge it with the arrow keys. It goes as far as the hand went, and nothing else moves.
- **resize**: Drag the handle. The opposite corner stays, and pictures keep their proportions.
- **crop**: Double-click a picture and drag its edges, in place. The original stays whole.
- **figure**: Rearrange, remove, group and ungroup the panels of a figure, labels and boxes included.
- **multi**: Shift-click several things and move, copy or delete them together.
- **group**: Group and ungroup without anything jumping.
- **layers**: Draw white boxes, and bring things forward or send them back. What is on top is what is seen.
- **copy**: Duplicate, copy, cut and paste, on the same slide or another one.
- **delete**: Delete removes what is selected and nothing else.
- **undo**: Ctrl+Z takes back any one action exactly, and redo repeats it. That stays true after thirty actions at random.
- **safe**: No edit is lost: with the note open or closed, on a slow disk, after a restart, or when another program changes the file.
- **layout**: Without any tags, nothing overlaps, runs off the slide, is cut, or is too small to read. If text cannot fit, Deco says so.
- **room**: The slide is as large as its pane allows. It and the slide strip stay put, whatever is selected, and so does every button.
- **export**: The .pptx holds the same things in the same places, looks the same, and meets the file format's rules.

## Later

Checked as well, but not needed for day one. In the code these are marked `later`.

- Escape during a drag puts the thing back.
- Drag over empty space to select what it covers. Ctrl+A selects the whole slide.
- Double-click a caption or a panel label to change it. For now they are edited in the note.
- Equations, callouts, highlights and strikethrough are drawn instead of shown as raw Markdown.

## Left out on purpose

Presenting from Obsidian, animations, step-by-step reveals, themes, charts, comments, and bringing changes made in PowerPoint back into the note.

## What these checks cannot tell

These need a person, and nothing here should claim otherwise.

- **PowerPoint and Keynote themselves.** The file is checked against Microsoft's validator and drawn by LibreOffice. Open one export in PowerPoint before each release.
- **macOS.** The checks run on Linux. Trackpad, Cmd keys and Mac fonts are untested.
- **Whether it feels right.** They prove a drag lands where it should, not that it is pleasant, nor that a layout is tasteful.
