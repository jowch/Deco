// npm run build    ->  dist/main.js and dist/manifest.json, the two files Obsidian needs
// npm run package  ->  the same with the next build number, plus a zip to hand to someone
import fs from 'node:fs';
import { build } from 'esbuild';
import JSZip from 'jszip';
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')), zipped = process.argv.includes('--package');
if (zipped) { pkg.build++; fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n'); }
await build({ entryPoints: ['src/main.js'], bundle: true, format: 'cjs', platform: 'browser', target: 'es2022', outfile: 'dist/main.js', loader: { '.css': 'text', '.html': 'text' }, external: ['obsidian', 'electron', '@codemirror/*', 'node:*'], logLevel: 'info' });
// Obsidian shows this version in its plugin list, so the build number says which one is installed
const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8')); manifest.version += '-build.' + pkg.build; fs.writeFileSync('dist/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
if (zipped) { const z = new JSZip(); for (const f of ['main.js', 'manifest.json']) z.file('deco/' + f, fs.readFileSync('dist/' + f)); const name = `dist/deco-${manifest.version}.zip`; fs.writeFileSync(name, await z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })); console.log(name); }
