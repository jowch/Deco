// node verify/shots.mjs <folder> [plugin folder]   screenshots of the sample deck in real Obsidian, for people to look at. Run npm run build first.
import fs from 'node:fs';
import path from 'node:path';
import { start, ROOT } from './lib/app.mjs';
import { DeckDriver } from './lib/deck.mjs';
const [out = path.join(ROOT, 'verify/out/shots'), plugin = path.join(ROOT, 'dist')] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const app = await start(plugin), d = new DeckDriver(app), cdp = await app.page.context().newCDPSession(app.page);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 0, height: 0, deviceScaleFactor: 2, mobile: false });
const shot = async name => { await d.sleep(350); fs.writeFileSync(path.join(out, name + '.png'), Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
await d.open(fs.readFileSync(path.join(ROOT, 'example/Talk.md'), 'utf8'), { name: 'Talk.md' });
const slide = async title => { for (let i = 1, n = await d.slides(); i <= n; i++) { await d.go(i); if ((await d.things()).some(t => t.text?.includes(title))) return; } throw new Error('No slide called ' + title); };
await slide('Two lines make'); await d.deselect(); await shot('nothing-selected'); await d.rightClick(await d.find({ kind: 'picture' })); await shot('right-click-a-picture'); await d.closeMenu(); await d.rightClickSlide(2); await shot('right-click-a-slide'); await d.closeMenu(); await slide('Two lines make'); await d.click(await d.find({ kind: 'picture' })); await d.page.locator('.deco-view #group:visible, .deco-view #ungroup:visible').hover(); await d.sleep(600); await shot('tooltip'); await d.page.mouse.move(5, 5);
await slide('Compose a figure'); await d.click(await d.find({ kind: 'box', text: 'Day 3' })); await shot('white-box-in-a-figure');
await slide('A crop is a trim'); await d.click(await d.find({ kind: 'picture' })); await d.button('Crop'); await shot('crop'); await d.press('Escape');
await slide('Two lines make'); await d.closeNote(); await d.sleep(300); await shot('note-closed');
await d.j(() => { document.body.classList.replace('theme-light', 'theme-dark'); }); await d.click(await d.find({ kind: 'picture' })); await shot('dark'); await app.stop(); process.exit();
