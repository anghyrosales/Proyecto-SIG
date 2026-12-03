// Formatos de texto que se repiten en la interfaz.

/** "PB", "P1", "P2"… (listas cortas). */
export const pisoCorto = (p: number | null) => (p == null ? '' : p === 0 ? 'PB' : `P${p}`)

/** "Planta baja", "Piso 2", "Sótano 1" (fichas). */
export const pisoLargo = (p: number | null) => (p == null ? null : p === 0 ? 'Planta baja' : p < 0 ? `Sótano ${-p}` : `Piso ${p}`)

/** true/false/null → "Sí" / "No" / null */
export const siNo = (b: boolean | null) => (b == null ? null : b ? 'Sí' : 'No')

/** 1234.5 → "1.234,5" (formato boliviano). */
export const numero = (n: number | null, dec = 1) => (n == null ? '—' : n.toLocaleString('es-BO', { maximumFractionDigits: dec }))
