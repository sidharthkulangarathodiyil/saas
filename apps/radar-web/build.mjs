// Bundles src/main.ts (with packages/core) into one inline script in dist/index.html.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const esbuild = process.env.ESBUILD ?? 'esbuild';
mkdirSync('dist', { recursive: true });
execFileSync(esbuild, ['src/main.ts', '--bundle', '--format=iife', '--minify', '--target=es2020', '--outfile=dist/bundle.js'], { stdio: 'inherit' });
const js = readFileSync('dist/bundle.js', 'utf8');
if (js.includes('</script')) throw new Error('bundle contains </script');
const html = readFileSync('index.template.html', 'utf8').replace('<!--BUNDLE-->', () => `<script>${js}</script>`);
writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(1)} KB`);
