import type {
  CriaderoRepository,
  CriaderoResumen
} from "../../src/criaderos/criaderos.repository";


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


  getDb():any{

    return {
      prepare(){
        return {
          bind(){
            return this;
          }
        };
      }
    };

  }

}
