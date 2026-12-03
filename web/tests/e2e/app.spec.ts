import { expect, test } from '@playwright/test'
import { simular } from './simulador'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
})

test('carga el mapa con la DTIC primero y las etiquetas de los lugares', async ({ page }) => {
  await simular(page)
  await page.goto('/')
  await expect(page.locator('button.fac').first()).toContainText('DTIC')
  await expect(page.locator('.pildora.lugar', { hasText: 'CPD FICCT' })).toBeVisible()
  await expect(page.locator('.pildora.edificio', { hasText: 'M236' })).toBeVisible()
  await expect(page.locator('.estado-base')).toContainText('senderos')
  // Sin sesión no aparecen las herramientas de edición.
  await expect(page.getByText('➕ Marcar lugar')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Ingresar/ })).toBeVisible()
})

test('busca un edificio del mapa base y abre su ficha', async ({ page }) => {
  await simular(page)
  await page.goto('/')
  await page.getByLabel('Buscar en el mapa').fill('biblioteca')
  await page.locator('.desplegable button', { hasText: 'Biblioteca Central' }).click()
  await expect(page.locator('.ficha h2')).toHaveText('Biblioteca Central')
})

test('calcula el camino más corto entre dos edificios', async ({ page }) => {
  await simular(page)
  await page.goto('/')
  await expect(page.locator('.estado-base')).toContainText('senderos')
  await page.locator('.pestanas button', { hasText: 'Ruta' }).click()
  await page.locator('select.campo').nth(0).selectOption({ label: 'Biblioteca Central' })
  await page.locator('select.campo').nth(1).selectOption({ label: 'Facultad de Ciencias Veterinarias' })
  await page.getByRole('button', { name: 'Calcular ruta' }).click()
  await expect(page.locator('.res-ruta .grande')).toContainText(/\d+(\.\d+)? m/)
  await expect(page.locator('.res-ruta')).toContainText('min a pie')
})

test('con sesión: marca la oficina de la DTIC con el GPS y la guarda', async ({ page, context }) => {
  const llamadas = await simular(page)
  // GPS simulado: el centro del edificio DTIC de los datos de prueba.
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: -17.7751898, longitude: -63.1937250, accuracy: 5 })
  await page.goto('/')
  await page.getByRole('button', { name: /Ingresar/ }).click()
  await page.getByLabel('Correo').fill('equipo@grupo13.test')
  await page.getByLabel('Contraseña').fill('clave-de-prueba')
  await page.locator('.modal-caja button.principal').click()
  await expect(page.locator('.boton-sesion.on')).toBeVisible()

  await page.locator('button.fac', { hasText: 'DTIC' }).first().click()
  await page.locator('.detalle-fac').getByRole('button', { name: '➕ Marcar lugar' }).click()
  await expect(page.locator('.aviso-elegir')).toContainText('puerta de DTIC')
  await page.locator('.aviso-elegir').getByRole('button', { name: 'usar mi GPS' }).click()

  const form = page.locator('.editor')
  await expect(form).toContainText('Nuevo lugar')
  await expect(form.locator('select').nth(2)).toHaveValue('DTIC') // unidad preseleccionada
  await expect(form.locator('select').nth(3)).toHaveValue('DTIC') // edificio detectado por la posición
  await expect(form.getByLabel('Código', { exact: true })).toHaveValue('DTIC-OF-2') // DTIC-OF ya existe: sugiere otro código
  await form.getByRole('button', { name: '💾 Guardar' }).click()
  await expect(page.locator('.toast')).toContainText('✓ Guardado')

  const guardado = llamadas.find((l) => l.funcion === 'guardar_ambiente')?.cuerpo.p as Record<string, unknown>
  expect(guardado).toMatchObject({ codigo: 'DTIC-OF-2', tipo: 'OFICINA', unidad: 'DTIC', edificio: 'DTIC', grupo_id: 13 })
  expect(guardado.lat as number).toBeCloseTo(-17.77519, 4)
})

test('con sesión: registra el CPD de una Facultad Integral pegando coordenadas', async ({ page }) => {
  const llamadas = await simular(page)
  await page.goto('/')
  await page.getByRole('button', { name: /Ingresar/ }).click()
  await page.getByLabel('Correo').fill('equipo@grupo13.test')
  await page.getByLabel('Contraseña').fill('clave-de-prueba')
  await page.locator('.modal-caja button.principal').click()
  await expect(page.locator('.boton-sesion.on')).toBeVisible()

  await page.getByRole('button', { name: '➕ Marcar lugar' }).click()
  const aviso = page.locator('.aviso-elegir')
  await aviso.getByLabel('Pegar coordenadas').fill('hola')
  await aviso.getByRole('button', { name: 'Ir' }).click()
  await expect(aviso).toContainText('No reconozco')
  // San Julián (lat, lon), como lo copia Google Maps
  await aviso.getByLabel('Pegar coordenadas').fill('-16.9078, -62.6178')
  await aviso.getByRole('button', { name: 'Ir' }).click()

  const form = page.locator('.editor')
  await expect(form).toContainText('fuera del campus')
  await form.locator('select').nth(2).selectOption('FINE-CPD')
  await expect(form.getByLabel('Sede')).toHaveValue('SAN_JULIAN') // sugerida por la facultad
  await expect(form.getByLabel('Código', { exact: true })).toHaveValue('SAN-JULIAN-CPD-FINE')
  await form.getByRole('button', { name: '💾 Guardar' }).click()
  await expect(page.locator('.toast')).toContainText('✓ Guardado')

  const guardado = llamadas.find((l) => l.funcion === 'guardar_ambiente')?.cuerpo.p as Record<string, unknown>
  expect(guardado).toMatchObject({ tipo: 'CPD', unidad: 'FINE-CPD', edificio: null, sede: 'SAN_JULIAN', grupo_id: 13 })
  expect(guardado.lat as number).toBeCloseTo(-16.9078, 4)
  expect(guardado.lon as number).toBeCloseTo(-62.6178, 4)
})

test('exporta los shapefiles para ArcMap', async ({ page }) => {
  await simular(page)
  await page.goto('/')
  await page.locator('.pestanas button', { hasText: 'Tabla' }).click()
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: /Shapefiles/ }).click()
  const archivo = await descarga
  expect(archivo.suggestedFilename()).toMatch(/^sig-dtic-shapefiles-\d{4}-\d{2}-\d{2}\.zip$/)
})
