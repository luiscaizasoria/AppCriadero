/** Desfase en minutos (getTimezoneOffset) el 1 de enero de 2026. */
const DESFASES = { "America/Guayaquil": 300, UTC: 0, "Pacific/Kiritimati": -840 };

export type Zona = keyof typeof DESFASES;

/** Ejecuta la prueba con la zona horaria fijada y deja después la del equipo. */
export function enZona(zona: Zona, prueba: () => void) {
  const original = process.env.TZ;
  const delEquipo = Intl.DateTimeFormat().resolvedOptions().timeZone;
  process.env.TZ = zona;
  try {
    if (new Date(2026, 0, 1).getTimezoneOffset() !== DESFASES[zona]) {
      throw new Error(`No se aplicó la zona ${zona}`);
    }
    prueba();
  } finally {
    // En Windows, borrar la variable no siempre recupera la zona: antes se asigna.
    process.env.TZ = original ?? delEquipo;
    if (original === undefined) delete process.env.TZ;
  }
}

/** Instante ISO de una hora del reloj del equipo (mes de 1 a 12): mismo día en toda zona. */
export const instanteLocal = (anio: number, mes: number, dia: number, hora = 12) =>
  new Date(anio, mes - 1, dia, hora).toISOString();
