import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const dirname = path.dirname(fileURLToPath(import.meta.url));

function singleFileStandalonePlugin(): Plugin {
  return {
    name: 'mm-singlefile-standalone',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const assetsDir = path.resolve(dirname, 'public/assets');
      const assetMap: Record<string, string> = {};
      if (fs.existsSync(assetsDir)) {
        for (const file of fs.readdirSync(assetsDir)) {
          if (file.endsWith('.webp')) {
            const b64 = fs.readFileSync(path.join(assetsDir, file)).toString('base64');
            assetMap[`/assets/${file}`] = `data:image/webp;base64,${b64}`;
          }
        }
      }

      const htmlChunk = Object.values(bundle).find(
        (chunk) => chunk.type === 'asset' && chunk.fileName === 'index.html'
      );
      if (!htmlChunk || htmlChunk.type !== 'asset') return;

      let html = String(htmlChunk.source);

      // Inline CSS assets directly into <style>
      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (chunk.type === 'asset' && fileName.endsWith('.css')) {
          const escName = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const linkRegex = new RegExp(`<link[^>]+href=["']/?${escName}["'][^>]*>`, 'i');
          const cssTag = `<style>\n${String(chunk.source)}\n</style>`;
          if (linkRegex.test(html)) {
            html = html.replace(linkRegex, () => cssTag);
          } else {
            html = html.replace('</head>', () => `${cssTag}\n</head>`);
          }
          delete bundle[fileName];
        }
      }

      // Inject empty favicon & inline asset map cleanly inside <head>
      const assetScript = `<link rel="icon" href="data:," />\n<script>window.__MM_ASSET_MAP__ = ${JSON.stringify(assetMap)};</script>`;
      html = html.replace('</head>', () => `${assetScript}\n</head>`);

      // Inline single JS bundle cleanly before </body> so #root and __MM_ASSET_MAP__ exist
      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (chunk.type === 'chunk' && chunk.isEntry) {
          const escName = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const scriptRegex = new RegExp(
            `<script[^>]+src=["']/?${escName}["'][^>]*>\\s*</script>`,
            'i'
          );
          html = html.replace(scriptRegex, '');
          const safeCode = chunk.code
            .replace(/__VITE_PRELOAD__/g, 'void 0')
            .replace(/<\/script>/gi, '<\\/script>');
          const inlineScript = `<script type="module">\n${safeCode}\n</script>`;
          html = html.replace('</body>', () => `${inlineScript}\n</body>`);
          delete bundle[fileName];
        }
      }

      htmlChunk.source = html;
    },
  };
}

export default defineConfig({
  plugins: [react(), singleFileStandalonePlugin()],
  define: {
    'import.meta.env.VITE_STANDALONE_MOCK': JSON.stringify('true'),
  },
  publicDir: false,
  build: {
    outDir: 'dist-mock',
    emptyOutDir: true,
    target: 'es2022',
    minify: 'esbuild',
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: 200_000,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
  },
});
