import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    allowedHosts: [
      'short-lions-build-fbdt.loca.lt',
      'eleven-streets-repair-vrh2.loca.lt'
    ],
  },
})
