// Ejecuta supabase/tests/pruebas.sql contra la base indicada en DATABASE_URL
// (variable de entorno o línea DATABASE_URL=... en web/.env.local).
// Las pruebas corren en una transacción que se deshace: no dejan datos.
//   npm run test:db
import { readFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const aqui = dirname(fileURLToPath(import.meta.url))
const archivoSql = resolve(aqui, '../../supabase/tests/pruebas.sql')

function leerUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  const env = resolve(aqui, '../.env.local')
  if (existsSync(env)) {
    const linea = readFileSync(env, 'utf8').split(/\r?\n/).find((l) => l.startsWith('DATABASE_URL='))
    if (linea) return linea.slice('DATABASE_URL='.length).trim()
  }
  return null
}

const url = leerUrl()
if (!url) {
  console.error('Falta DATABASE_URL. Agregue en web/.env.local una línea como:')
  console.error('  DATABASE_URL=postgresql://postgres.xxxx:SU_CLAVE@aws-0-xx.pooler.supabase.com:5432/postgres')
  console.error('(Supabase → botón Connect → Session pooler). Esa clave NUNCA se sube a GitHub.')
  console.error('También puede pegar supabase/tests/pruebas.sql en el SQL Editor de Supabase.')
  process.exit(2)
}

const remoto = !/localhost|127\.0\.0\.1|host=\//.test(url)
const cliente = new pg.Client({ connectionString: url, ssl: remoto ? { rejectUnauthorized: false } : undefined })
let ok = 0
cliente.on('notice', (n) => {
  if (n.message.startsWith('✓')) { ok++; console.log('  ' + n.message) }
})
try {
  await cliente.connect()
  const r = await cliente.query(readFileSync(archivoSql, 'utf8'))
  const ultimo = Array.isArray(r) ? r[r.length - 1] : r
  console.log(`\n${ok} pruebas de base de datos: ${ultimo.rows?.[0]?.resultado ?? 'OK'}`)
} catch (e) {
  console.error(`\n✗ ${e.message}`)
  console.error(`(${ok} pruebas pasaron antes del error)`)
  process.exitCode = 1
} finally {
  await cliente.end()
}
