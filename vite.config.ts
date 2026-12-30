import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { buildId } from './server/release.ts'

export default defineConfig({
  plugins: [react()],
  define: { 'import.meta.env.VITE_SPACE_BUILD': JSON.stringify(buildId) },
})
