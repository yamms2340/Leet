import { build } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';

async function run() {
  console.log('--- Building Popup ---');
  await build({
    configFile: false,
    plugins: [react()],
    build: {
      outDir: 'dist',
      emptyOutDir: true, // Only clear on first build
      rollupOptions: {
        input: 'index.html',
        output: {
          entryFileNames: 'popup.js',
          assetFileNames: 'popup.[ext]'
        }
      }
    }
  });

  console.log('--- Building Content Script ---');
  await build({
    configFile: false,
    plugins: [react()],
    define: {
      'process.env.NODE_ENV': '"production"'
    },
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      rollupOptions: {
        input: 'src/content.jsx',
        output: {
          format: 'iife', // Critical: Forces single file output without ES imports
          entryFileNames: 'content.js',
          assetFileNames: 'content.[ext]'
        }
      }
    }
  });

  console.log('--- Building Inject Script ---');
  await build({
    configFile: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      rollupOptions: {
        input: 'src/inject.js',
        output: {
          format: 'iife',
          entryFileNames: 'inject.js'
        }
      }
    }
  });
  console.log('--- Building Background Script ---');
  await build({
    configFile: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      rollupOptions: {
        input: 'src/background.js',
        output: {
          format: 'iife',
          entryFileNames: 'background.js'
        }
      }
    }
  });
  console.log('--- Copying Manifest ---');
  fs.copyFileSync('manifest.json', 'dist/manifest.json');
}
run();
