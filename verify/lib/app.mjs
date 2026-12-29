// Starts the real Obsidian on a throwaway vault, with one build of the plugin, and connects to it.
// Nothing here touches an Obsidian the person already uses: the vault, the settings and the display are all temporary.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';

export const ROOT = path.resolve(import.meta.dirname, '../..');
const VERSION = '1.16.2', SHA = '22c9fb2747ce7c960e030087cc3d6fc2a1e4402a09fdb82ec131485a348527bd';
const CACHE = process.env.DECO_VERIFY_CACHE || path.join(os.homedir(), '.cache/deco-verify');
export const sleep = ms => new Promise(r => setTimeout(r, ms));

function obsidian() { // the official Linux build, pinned so a run means the same thing tomorrow
  const dir = path.join(CACHE, 'obsidian-' + VERSION), exe = path.join(dir, 'obsidian'); if (fs.existsSync(exe)) return exe;
  fs.mkdirSync(CACHE, { recursive: true }); const tgz = path.join(CACHE, 'obsidian.tar.gz');
  console.log('Downloading Obsidian ' + VERSION + ' (once)');
  execFileSync('curl', ['-sfL', '--retry', '3', '-o', tgz, `https://github.com/obsidianmd/obsidian-releases/releases/download/v${VERSION}/obsidian-${VERSION}.tar.gz`]);
  const sum = crypto.createHash('sha256').update(fs.readFileSync(tgz)).digest('hex'); if (sum !== SHA) throw new Error('Obsidian download has the wrong checksum: ' + sum);
  execFileSync('tar', ['xzf', tgz, '-C', CACHE]); fs.rmSync(tgz); return exe;
}
const freePort = () => new Promise(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

const open = new Set(); // leave nothing running, however this ends
process.on('exit', () => { for (const a of open) a.kill(); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));

export async function start(plugin) { // plugin: a folder with main.js and manifest.json
  if (process.platform !== 'linux') throw new Error('The verification layer runs on Linux only (a cloud container or CI).');
  const exe = obsidian(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deco-verify-')), vault = path.join(tmp, 'vault'), conf = path.join(tmp, 'config'), dst = path.join(vault, '.obsidian/plugins/deco');
  fs.mkdirSync(dst, { recursive: true }); fs.mkdirSync(path.join(conf, 'obsidian'), { recursive: true });
  for (const f of ['main.js', 'manifest.json']) fs.copyFileSync(path.join(plugin, f), path.join(dst, f));
  fs.writeFileSync(path.join(vault, '.obsidian/community-plugins.json'), '["deco"]');
  fs.cpSync(path.join(ROOT, 'example/figures'), path.join(vault, 'figures'), { recursive: true }); fs.cpSync(path.join(ROOT, 'verify/figures'), path.join(vault, 'figures'), { recursive: true });
  fs.writeFileSync(path.join(conf, 'obsidian/obsidian.json'), JSON.stringify({ vaults: { deco0verify00000: { path: vault, ts: 1, open: true } }, updateDisabled: true }));
  fs.writeFileSync(path.join(conf, 'obsidian/deco0verify00000.json'), JSON.stringify({ x: 0, y: 0, width: 1600, height: 1000, isMaximized: false, devTools: false, zoom: 0 }));
  const procs = [], log = fs.openSync(path.join(tmp, 'obsidian.log'), 'a'), env = { ...process.env, XDG_CONFIG_HOME: conf, NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,127.0.0.1' };
  const x = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1600x1000x24'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] }); procs.push(x);
  env.DISPLAY = ':' + (await new Promise((ok, no) => { x.stdio[3].once('data', d => ok(String(d).trim())); x.once('error', no); setTimeout(() => no(new Error('Xvfb did not start')), 10000).unref(); }));
  process.env.NO_PROXY = process.env.no_proxy = env.NO_PROXY;
  const app = { plugin, tmp, vault, errors: [], browser: null, page: null };
  app.boot = async () => {
    const port = await freePort(); app.proc = spawn(exe, ['--no-sandbox', '--disable-gpu', '--force-device-scale-factor=1', '--remote-debugging-port=' + port], { env, detached: true, stdio: ['ignore', log, log] });
    for (let i = 0; ; i++) { try { app.browser = await chromium.connectOverCDP('http://127.0.0.1:' + port); break; } catch (e) { if (i > 60) throw new Error('Obsidian did not start: ' + e.message); await sleep(500); } }
    for (let i = 0; !(app.page = app.browser.contexts()[0]?.pages().find(p => p.url().includes('index.html'))); i++) { if (i > 60) throw new Error('Obsidian opened no window'); await sleep(250); }
    app.page.setDefaultTimeout(5000); app.page.on('pageerror', e => app.errors.push(e.stack?.split('\n').slice(0, 3).join(' ') || e.message));
    await app.page.waitForFunction(() => window.app?.workspace?.layoutReady, null, { timeout: 60000 });
    // A new vault asks once whether to trust its plugins, then opens the settings in a window of their own, which would swallow every key.
    if (!app.trusted) { app.trusted = true; await app.page.getByText('Trust author and enable plugins').click({ timeout: 10000 }); await app.page.waitForFunction(() => activeWindow !== window, null, { timeout: 5000 }).catch(() => {}); }
    await app.page.evaluate(() => { app.setting.close(); window.focus(); app.workspace.leftSplit.collapse(); app.workspace.rightSplit.collapse(); });
    await app.page.waitForFunction(() => activeWindow === window, null, { timeout: 5000 });
    await app.page.waitForFunction(() => app.plugins.plugins.deco, null, { timeout: 10000 });
    await app.page.waitForFunction(() => window.app.metadataCache.getFirstLinkpathDest('red.png', ''), null, { timeout: 10000 }); // pictures can be found by name
  };
  app.quit = async () => { await app.browser?.close().catch(() => {}); try { process.kill(-app.proc.pid, 'SIGTERM'); } catch {} for (let i = 0; i < 40 && app.proc.exitCode === null && app.proc.signalCode === null; i++) await sleep(100); try { process.kill(-app.proc.pid, 'SIGKILL'); } catch {} };
  app.kill = () => { try { process.kill(-app.proc.pid, 'SIGKILL'); } catch {} procs.forEach(p => p.kill()); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }; open.add(app);
  app.stop = async () => { await app.quit(); app.kill(); open.delete(app); };
  await app.boot(); return app;
}
