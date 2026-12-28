import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Pliki, które pdf.js pobiera w trakcie pracy: czcionki, mapy znaków i dekodery skanów. */
function pdfResources(): Plugin {
  const root = path.resolve('node_modules/pdfjs-dist');
  const files = ['cmaps', 'standard_fonts', 'wasm']
    .flatMap((dir) => fs.readdirSync(path.join(root, dir)).map((name) => `${dir}/${name}`))
    .filter((file) => !file.startsWith('wasm/') || /_nowasm_fallback\.js$|LICENSE_(PDFJS_)?(JBIG2|OPENJPEG)$/.test(file));
  return {
    name: 'pdf-resources',
    configureServer(server) {
      server.middlewares.use('/pdfjs/', (req, res, next) => {
        const file = (req.url ?? '').slice(1).split('?')[0];
        if (!files.includes(file)) return next();
        if (file.endsWith('.js')) res.setHeader('Content-Type', 'text/javascript');
        res.end(fs.readFileSync(path.join(root, file)));
      });
    },
    generateBundle() {
      for (const file of files) {
        this.emitFile({ type: 'asset', fileName: `pdfjs/${file}`, source: fs.readFileSync(path.join(root, file)) });
      }
    }
  };
}

export default defineConfig({
  plugins: [react(), pdfResources()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
});
