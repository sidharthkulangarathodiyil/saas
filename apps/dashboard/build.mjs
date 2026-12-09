// Bundles the React dashboard (with packages/core) into one inline script: dist/index.html.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const esbuild = require(process.env.ESBUILD_PKG ?? 'esbuild');
const nodePaths = process.env.NODE_DEPS ? [process.env.NODE_DEPS] : [];
mkdirSync('dist', { recursive: true });
const out = await esbuild.build({
  entryPoints: ['src/App.tsx'], bundle: true, write: false, format: 'iife', minify: true, target: 'es2020',
  jsx: 'automatic', nodePaths, define: { 'process.env.NODE_ENV': '"production"' },
});
const js = out.outputFiles[0].text;
if (js.includes('</script')) throw new Error('bundle contains </script');
const html = readFileSync('index.template.html', 'utf8').replace('<!--BUNDLE-->', () => `<script>${js}</script>`);
writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(1)} KB`);
