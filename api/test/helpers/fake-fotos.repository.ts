import type {
  FotoRepository,
  ReservaInput,
  VincularInput
} from "../../src/fotos/fotos.repository";
import type { RateLimitRepository } from "../../src/auth/rate-limit.repository";
import { fotoPropia } from "../../src/shared/fotos";


interface Fila {
  id: string;
  criaderoId: string;
  clave: string;
  sizeBytes: number;
  subidaAt: string | null;
}


/** Repositorio en memoria con el mismo contrato que D1FotoRepository. */
export class FakeFotoRepository implements FotoRepository {

  fotos: Fila[] = [];

  aves: Array<{ id: string; criaderoId: string; foto: string | null }> = [];

  evoluciones: Array<{ id: string; aveId: string; criaderoId: string; foto: string | null }> = [];

  /** ambito -> bytes */
  uso = new Map<string, number>();

  meses = new Map<string, number>();

  /** criaderoId -> created_at con el formato de D1; sin entrada = null. */
  creados = new Map<string, string>();


  private sumar(criaderoId: string, bytes: number) {
    for (const ambito of [criaderoId, "global"]) {
      this.uso.set(ambito, (this.uso.get(ambito) ?? 0) + bytes);
    }
  }


  async buscarPorId(fotoId: string) {
    const f = this.fotos.find(x => x.id === fotoId);
    return f ? { id: f.id, criaderoId: f.criaderoId, sizeBytes: f.sizeBytes, subidaAt: f.subidaAt } : null;
  }


  async obtenerFechaCreacionCriadero(criaderoId: string) {
    return this.creados.get(criaderoId) ?? null;
  }


  async obtenerAve(criaderoId: string, aveId: string) {
    const ave = this.aves.find(a => a.id === aveId && a.criaderoId === criaderoId);
    return ave ? { foto: ave.foto } : null;
  }


  async obtenerEvoluciones(criaderoId: string, aveId: string, ids: string[]) {
    return this.evoluciones
      .filter(e => e.criaderoId === criaderoId && e.aveId === aveId && ids.includes(e.id))
      .map(e => ({ id: e.id, foto: e.foto }));
  }


  async reservar(input: ReservaInput) {

    const cabe =
      (this.uso.get(input.criaderoId) ?? 0) + input.sizeBytes <= input.cuotaCriaderoBytes &&
      (this.uso.get("global") ?? 0) + input.sizeBytes <= input.topeGlobalBytes &&
      (this.meses.get(input.mes) ?? 0) < input.subidasPorMes;

    if (!cabe || this.fotos.some(f => f.id === input.id)) {
      return false;
    }

    this.fotos.push({
      id: input.id,
      criaderoId: input.criaderoId,
      clave: input.clave,
      sizeBytes: input.sizeBytes,
      subidaAt: null
    });
    this.sumar(input.criaderoId, input.sizeBytes);
    this.meses.set(input.mes, (this.meses.get(input.mes) ?? 0) + 1);

    return true;

  }


  async obtenerUso(criaderoId: string, mes: string) {
    return {
      criaderoBytes: this.uso.get(criaderoId) ?? 0,
      globalBytes: this.uso.get("global") ?? 0,
      subidasMes: this.meses.get(mes) ?? 0
    };
  }


  private quitar(condicion: (f: Fila) => boolean) {
    const f = this.fotos.find(condicion);
    if (f) {
      this.sumar(f.criaderoId, -f.sizeBytes);
      this.fotos = this.fotos.filter(x => x !== f);
    }
  }


  async liberarReserva(criaderoId: string, fotoId: string) {
    this.quitar(f => f.id === fotoId && f.criaderoId === criaderoId && !f.subidaAt);
  }


  async confirmarYVincular(input: VincularInput) {

    const fila = this.fotos.find(f => f.id === input.fotoId && f.criaderoId === input.criaderoId);

    if (!fila) {
      return { filaPresente: false, vinculadas: 0 };
    }

    fila.subidaAt = "2026-12-06 12:00:00";

    const destinos = [
      ...this.aves.filter(a => a.id === input.aveId && a.criaderoId === input.criaderoId),
      ...this.evoluciones.filter(e =>
        e.aveId === input.aveId && e.criaderoId === input.criaderoId && input.evolucionIds.includes(e.id))
    ].filter(d => fotoPropia(input.criaderoId, d.foto) === input.fotoAnterior);

    for (const destino of destinos) {
      destino.foto = input.clave;
    }

    return { filaPresente: true, vinculadas: destinos.length };

  }


  async claveEnUso(clave: string) {
    return this.aves.some(a => a.foto === clave) || this.evoluciones.some(e => e.foto === clave);
  }


  async eliminarPorClave(criaderoId: string, clave: string) {
    this.quitar(f => f.clave === clave && f.criaderoId === criaderoId);
  }


  async clavesConfirmadas(criaderoId: string, claves: string[]) {
    return this.fotos
      .filter(f => f.criaderoId === criaderoId && f.subidaAt && claves.includes(f.clave))
      .map(f => f.clave);
  }

}


export class FakeLimitesFotos implements RateLimitRepository {

  ventanas = new Map<string, { count: number; windowStart: number }>();


  async hit(bucket: string, key: string, now: number, windowMs: number) {

    const id = `${bucket}:${key}`;
    const actual = this.ventanas.get(id);
    const ventana = !actual || actual.windowStart <= now - windowMs
      ? { count: 1, windowStart: now }
      : { count: actual.count + 1, windowStart: actual.windowStart };

    this.ventanas.set(id, ventana);

    return ventana;

  }


  async purgeExpired() {}

}
