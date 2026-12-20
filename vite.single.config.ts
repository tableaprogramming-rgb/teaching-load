// Builds the whole app into one self-contained HTML file (dist-single/index.html),
// e.g. to share it as a single page. Run: npm run build:single
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  build: { outDir: 'dist-single' },
});
