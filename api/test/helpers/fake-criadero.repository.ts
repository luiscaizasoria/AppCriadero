import type {
  CriaderoRepository,
  CriaderoResumen
} from "../../src/criaderos/criaderos.repository";
import type { CriaderoDetalle } from "../../src/criaderos/criaderos.types";


export class FakeCriaderoRepository implements CriaderoRepository {


  userActive = true;


  catalogs = new Map<string,string>();


  constructor(){

    [
      ["ESPECIES","catalog-especies"],
      ["RAZAS","catalog-razas"],
      ["TIPOS_CRIADERO","catalog-tipos"],
      ["FINALIDADES_CRIADERO","catalog-finalidad"],
      ["SEXOS","catalog-sexos"],
      ["ENFERMEDADES","catalog-enfermedades"],
      ["MEDICAMENTOS","catalog-medicamentos"],
      ["ALIMENTOS","catalog-alimentos"],
      ["BEBIDAS","catalog-bebidas"],
      ["CATEGORIAS_FINANCIERAS","catalog-financieras"]
    ].forEach(([codigo,id])=>{
      this.catalogs.set(codigo,id);
    });

  }


  criaderosDelUsuario: CriaderoResumen[] = [];


  async listCriaderosByUser(){
    return this.criaderosDelUsuario;
  }


  /** Criaderos con su propietario; el correo es el de la cuenta. */
  detalles: (CriaderoDetalle & { userId: string })[] = [];


  async getCriaderoDetalle(userId:string, criaderoId:string){

    const fila = this.detalles.find(d => d.id === criaderoId && d.userId === userId);

    if(!fila){
      return null;
    }

    const { userId: _propietario, ...detalle } = fila;

    return detalle;

  }


  async userExistsAndActive(){
    return this.userActive;
  }


  async userOwnsCriadero(){
    return true;
  }


  async getCatalogosByCodigo(codigos:string[]){

    const result = new Map<string,string>();

    codigos.forEach(codigo=>{
      const value = this.catalogs.get(codigo);

      if(value){
        result.set(codigo,value);
      }
    });

    return result;
  }


  async executeBatch(){
    return;
  }


  /** Valores enlazados al INSERT de criaderos, en el orden de sus columnas. */
  insertCriadero: unknown[] = [];


  getDb():any{

    const repository = this;

    return {
      prepare(sql:string){
        return {
          bind(...valores:unknown[]){
            if(/INSERT INTO criaderos \(/.test(sql)){
              repository.insertCriadero = valores;
            }
            return this;
          }
        };
      }
    };

  }

}
