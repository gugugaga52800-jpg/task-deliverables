import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function buildCard() {
  const entryJs = path.join(ROOT, 'ui', 'app.js');
  const cssPath = path.join(ROOT, 'ui', 'styles.css');
  const outDir = path.join(ROOT, 'dist');
  fs.mkdirSync(outDir, { recursive: true });

  const bundleResult = await esbuild.build({
    entryPoints: [entryJs],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    minify: true,
    write: false,
  });

  const jsCode = bundleResult.outputFiles[0].text;
  const cssCode = fs.readFileSync(cssPath, 'utf8');

  // Escape any closing </script> or </style> sequences inside bundled source
  const safeJs = jsCode.replace(/<\/script>/gi, '<\\/script>');
  const safeCss = cssCode.replace(/<\/style>/gi, '<\\/style>');

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>交付文件小卡片</title>
  <style>${safeCss}</style>
</head>
<body>
  <div id="app-root" class="deliverables-shell"></div>
  <script>${safeJs}</script>
</body>
</html>`;

  const outPath = path.join(outDir, 'card.html');
  fs.writeFileSync(outPath, html, 'utf8');
  const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`[build] Generated ${outPath} (${sizeKb} KB)`);
}

buildCard().catch((err) => {
  console.error('[build] Failed:', err);
  process.exit(1);
});
