/**
 * Claves de las fotos en R2: criaderos/<criaderoId>/fotos/<fotoId>.jpg
 * Cualquier otro valor guardado en foto_r2_key (rutas locales antiguas o
 * claves ajenas) cuenta como "sin foto". La base no se limpia.
 */

/** Prefijo de todos los objetos del criadero en R2 (termina en "/"). */
export function prefijoCriadero(criaderoId: string): string {
  return `criaderos/${criaderoId}/`;
}

export function prefijoFotos(criaderoId: string): string {
  return `criaderos/${criaderoId}/fotos/`;
}

export function claveFoto(criaderoId: string, fotoId: string): string {
  return `${prefijoFotos(criaderoId)}${fotoId}.jpg`;
}

/** La clave si pertenece al criadero; si no, null. */
export function fotoPropia(criaderoId: string, valor: string | null | undefined): string | null {
  return typeof valor === 'string' && valor.startsWith(prefijoFotos(criaderoId)) ? valor : null;
}

/** Copia las filas dejando en `campo` solo claves del criadero. */
export function conFotoPropia<K extends string, T extends Record<K, string | null>>(
  criaderoId: string,
  filas: T[],
  campo: K
): T[] {
  return filas.map((fila) => ({ ...fila, [campo]: fotoPropia(criaderoId, fila[campo]) }));
}
