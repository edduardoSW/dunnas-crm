import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    testTimeout: 15000,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ['recharts'],
          backend: ['@supabase/supabase-js'],
          drag: ['@dnd-kit/core', '@dnd-kit/utilities'],
        },
      },
    },
  },
});
