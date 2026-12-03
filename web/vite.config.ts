/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const aqui = dirname(fileURLToPath(import.meta.url))

/**
 * Solo en desarrollo (npm run dev): recibe el mapa base que muestra la app y lo
 * guarda como "foto fija" en public/datos/campus-base.json. Así el proyecto no
 * depende de OpenStreetMap en vivo y el archivo queda versionado en Git.
 */
function fotoMapaBase(): Plugin {
  const archivo = resolve(aqui, 'public/datos/campus-base.json')
  return {
    name: 'sig-foto-mapa-base',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__sig/foto-base', (req, res) => {
        const responder = (codigo: number, cuerpo: object) => {
          res.statusCode = codigo
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(cuerpo))
        }
        if (req.method !== 'POST') return responder(405, { error: 'Use POST' })
        let cuerpo = ''
        req.on('data', (c) => { cuerpo += c })
        req.on('end', () => {
          try {
            const base = JSON.parse(cuerpo)
            if (base?.edificios?.type !== 'FeatureCollection' || base?.vias?.type !== 'FeatureCollection') throw new Error('Formato de mapa base inválido')
            mkdirSync(dirname(archivo), { recursive: true })
            writeFileSync(archivo, JSON.stringify(base))
            responder(200, { ok: true, archivo: 'web/public/datos/campus-base.json', bytes: Buffer.byteLength(cuerpo) })
          } catch (e) {
            responder(400, { error: String((e as Error).message ?? e) })
          }
        })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), fotoMapaBase()],
  test: {
    include: ['tests/unitarias/**/*.test.ts'],
  },
})
