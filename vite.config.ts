import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  // Relative base so the build works under any path, including a GitHub Pages
  // project subpath like https://<user>.github.io/<repo>/.
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
  },
});
