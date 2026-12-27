import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => {
    return {
      server: {
        port: 4310,
        strictPort: true,
        host: '0.0.0.0',
        watch: {
          ignored: ['**/node_modules/**', '**/.gemini/**', '**/dist/**']
        }
      },
      plugins: [react()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
