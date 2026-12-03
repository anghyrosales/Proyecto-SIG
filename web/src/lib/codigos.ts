// Ayudas para los textos que se guardan en la base (códigos y listas).

/** Convierte "a; b, c" en ["a","b","c"]. */
export const aLista = (t: string) => t.split(/[;,\n]/).map((x) => x.trim()).filter(Boolean)

/** Código válido del modelo: MAYÚSCULAS, números y guiones. */
export const limpiarCodigo = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
export const codigoValido = (t: string) => /^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(t)
