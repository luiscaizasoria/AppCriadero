import type { AccountRepository, CuentaFila } from "../../src/auth/account.repository";
import type { BucketCuenta } from "../../src/auth/auth.types";


/** Repositorio falso de eliminar cuenta (alineado con AccountRepository). */
export class FakeAccountRepository implements AccountRepository {

  usuarios = new Map<string, CuentaFila>();

  criaderos = new Map<string, string[]>();

  fotos = new Map<string, number>();

  /** Borrados recibidos: [userId, emailKey]. */
  borrados: Array<[string, string]> = [];

  fallaBatch = false;


  agregar(usuario: CuentaFila, criaderoIds: string[] = [], fotos = 0){
    this.usuarios.set(usuario.id, usuario);
    this.criaderos.set(usuario.id, criaderoIds);
    this.fotos.set(usuario.id, fotos);
  }


  async findUser(userId: string){
    return this.usuarios.get(userId) ?? null;
  }


  async listCriaderoIds(userId: string){
    return [...(this.criaderos.get(userId) ?? [])];
  }


  async countFotos(userId: string){
    return this.fotos.get(userId) ?? 0;
  }


  async deleteAccountData(userId: string, emailKey: string){

    if(this.fallaBatch){
      throw new Error("D1 no disponible");
    }

    this.borrados.push([userId, emailKey]);
    this.usuarios.delete(userId);
    this.criaderos.delete(userId);
    this.fotos.delete(userId);

  }

}


/** R2 falso en memoria con list paginado y delete por lotes. */
export class FakeBucketCuenta implements BucketCuenta {

  objetos = new Set<string>();

  /** Registro de llamadas: "list:<prefix>:<cursor>" y "delete:<n>". */
  llamadas: string[] = [];

  tamanoPagina = 1000;

  fallaList = false;

  fallaDelete = false;


  async list(options: { prefix: string; cursor?: string; limit: number }){

    this.llamadas.push(`list:${options.prefix}:${options.cursor ?? ""}`);

    if(this.fallaList){
      throw new Error("R2 no disponible");
    }

    // El cursor es la ultima clave devuelta (como en R2, no depende de lo ya borrado).
    const claves = [...this.objetos]
      .filter(k => k.startsWith(options.prefix) && (!options.cursor || k > options.cursor))
      .sort();
    const limite = Math.min(options.limit, this.tamanoPagina);
    const pagina = claves.slice(0, limite);
    const truncated = claves.length > limite;

    return {
      objects: pagina.map(key => ({ key })),
      truncated,
      ...(truncated ? { cursor: pagina[pagina.length - 1] } : {})
    };

  }


  async delete(keys: string[]){

    this.llamadas.push(`delete:${keys.length}`);

    if(this.fallaDelete){
      throw new Error("R2 no disponible");
    }

    keys.forEach(k => this.objetos.delete(k));

  }

}
