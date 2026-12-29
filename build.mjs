// npm run build  ->  dist/main.js and dist/manifest.json, the two files Obsidian needs
import fs from 'node:fs';
import { build } from 'esbuild';
await build({ entryPoints: ['src/main.js'], bundle: true, format: 'cjs', platform: 'browser', target: 'es2022', outfile: 'dist/main.js', loader: { '.css': 'text', '.html': 'text' }, external: ['obsidian', 'electron', '@codemirror/*', 'node:*'], logLevel: 'info' });
fs.copyFileSync('manifest.json', 'dist/manifest.json');
