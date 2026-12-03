// Pruebas de punta a punta: abren la web en Chromium con Supabase y
// OpenStreetMap SIMULADOS (tests/e2e/simulador.ts), así no dependen de
// internet ni tocan la base real. Primera vez: npx playwright install chromium
import { defineConfig } from '@playwright/test'

const PUERTO = 5180

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    viewport: { width: 1400, height: 850 },
    launchOptions: {
      // El mapa 3D usa WebGL: en modo sin ventana se dibuja con SwiftShader.
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      executablePath: process.env.PW_CHROMIUM || undefined,
    },
  },
  webServer: {
    command: `npx vite --port ${PUERTO} --strictPort --mode e2e`,
    url: `http://localhost:${PUERTO}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
