# Verification

Real Obsidian, a throwaway vault, real mouse and keyboard events. [TARGET.md](TARGET.md) says what Deco has to do; the checks measure it.

```
npm run verify                      everything, about 90 seconds
npm run verify -- --only crop       checks whose name contains "crop"
npm run verify -- --day-one         leave out what can wait
npm run verify -- --build 835fbf3   an older version
npm run verify -- --self            are the checks any good? about a minute
npm run verify -- --list            all checks, in words
```

The result is `verify/out/report.md`, with a screenshot for every failure. Exit code 0 means nothing got worse.

It needs Linux, Node 22, `Xvfb`, LibreOffice, `pdftoppm`, the Liberation fonts and the .NET 8 SDK (Ubuntu: `apt-get install xvfb libreoffice-impress poppler-utils fonts-liberation fonts-dejavu-core fonts-freefont-ttf fonts-inter fonts-wqy-zenhei fonts-noto-color-emoji dotnet-sdk-8.0`; without the last five fonts the export check on other scripts compares different letters). Obsidian itself is downloaded once, at a pinned version.

## Working on Deco with this

1. Pick a line in `known.json`, or a bug someone reported.
2. For a reported bug, write the check first and watch it fail. Describe it as the person would, not as the code sees it.
3. Fix it. Run that check with `--only`, then everything once.
4. Take the check out of `known.json`. A known failure that passes also fails the run, so the list stays honest.
5. If the bug reached a person, add it to `faults.mjs`, so `--self` proves the layer would catch it next time.

Never loosen a check, or add to `known.json`, to get a green run. If a check is wrong, say why in the commit.

## How it is built

- `lib/app.mjs` starts Obsidian on a temporary vault and closes it again.
- `lib/deck.mjs` is the only way checks reach the editor: click, drag, press, type, and what is on the screen. It adds no knowledge of how the editor works, so an answer is never taken from the code being checked.
- `lib/pptx.mjs` reads the exported file from its XML, runs Microsoft's Open XML validator and has LibreOffice draw it.
- `checks/things.mjs` tries every action on every kind of thing. Add new kinds there and they get all the actions.
- `checks/monkey.mjs` clicks at random. `DECO_VERIFY_SEEDS=9,10,11 npm run verify -- --only monkey` tries new seeds; the report lists what it did.
- `decks.mjs` holds awkward slides, for the layout and export checks.
