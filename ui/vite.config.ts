import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

/*
 * The same pages are built twice. For the website into public/build, which Laravel serves; the server has no Node, so it is kept in the repository.
 * With "--mode app" into dist-app, which goes inside the phone app. There __APP__ is true, and the server is the one in VITE_BASE (.env.app).
 */
export default defineConfig(({ mode }) => {
  const app = mode === 'app'
  if (app && !loadEnv(mode, import.meta.dirname).VITE_BASE) throw new Error('VITE_BASE is needed: the address of the server, such as https://example.com/dorji')
  return {
    plugins: [react()],
    base: app ? '/' : './',
    publicDir: false,
    define: { __APP__: app },
    build: app ? { outDir: 'dist-app', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1500 } : { outDir: '../public/build', emptyOutDir: true, manifest: 'manifest.json', target: 'es2022', chunkSizeWarningLimit: 1500, rollupOptions: { input: 'src/main.tsx' } },
    test: { environment: 'node' },
  }
})
