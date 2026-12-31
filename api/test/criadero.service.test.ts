import { describe, it, expect } from "vitest";
import { CriaderoService } from "../src/criaderos/criaderos.service";
import { FakeCriaderoRepository } from "./helpers/fake-criadero.repository";


const request = {
  nombre:"Criadero Test",
  descripcion:"Prueba",
  pais:"Ecuador",
  provincia:"Pichincha",
  ciudad:"Quito",
  direccion:"Quito",
  telefono:"0999999999",
  correoContacto:"test@test.com"
};



describe("CriaderoService createCriadero",()=>{


  it("debe rechazar usuario inexistente", async()=>{

    const repository = new FakeCriaderoRepository();

    repository.userActive = false;


    const service = new CriaderoService(repository);


    const result = await service.createCriadero(
      "user-1",
      request
    );


    expect(result.success)
      .toBe(false);


    if(!result.success){

      expect(result.error)
        .toBe("USER_NOT_FOUND");

    }

  });



  it("debe rechazar cuando faltan catalogos", async()=>{

    const repository = new FakeCriaderoRepository();

    repository.catalogs.delete("RAZAS");


    const service = new CriaderoService(repository);


    const result = await service.createCriadero(
      "user-1",
      request
    );


    expect(result.success)
      .toBe(false);


    if(!result.success){

      expect(result.error)
        .toBe("CATALOGS_MISSING");

    }

  });



  it("debe crear criadero correctamente", async()=>{

    const repository = new FakeCriaderoRepository();


    const service = new CriaderoService(repository);


    const result = await service.createCriadero(
      "user-1",
      request
    );


    expect(result.success)
      .toBe(true);


    if(result.success){

      expect(result.data.userId)
        .toBe("user-1");


      expect(result.data.onboardingCompletado)
        .toBe(false);


      expect(result.data.catalogoItemsGenerados)
        .toBeGreaterThan(0);

    }

  });



  /** Crea y devuelve lo enlazado en provincia, ciudad, telefono y correo_contacto. */
  async function guardar(cuerpo: Record<string, unknown>){

    const repository = new FakeCriaderoRepository();

    const result = await new CriaderoService(repository).createCriadero("user-1", cuerpo as any);

    const v = repository.insertCriadero;

    return { result, opcionales: v.length ? [v[5], v[6], v[8], v[9]] : null };

  }


  it.each([
    ["ausentes", undefined],
    ["null", null],
    ["vacíos", ""],
    ["solo espacios", "   "]
  ])("debe guardar NULL en los cuatro opcionales %s", async(_caso, valor)=>{

    const { result, opcionales } = await guardar({
      nombre:"Mínimo", pais:"Ecuador",
      provincia:valor, ciudad:valor, telefono:valor, correoContacto:valor
    });

    expect(result.success).toBe(true);
    expect(opcionales).toEqual([null, null, null, null]);

  });


  it("debe guardar tal cual el cuerpo completo de la app 1.0.3", async()=>{

    const { result, opcionales } = await guardar(request);

    expect(result.success).toBe(true);
    expect(opcionales).toEqual(["Pichincha", "Quito", "0999999999", "test@test.com"]);

  });


  it.each(["+593987654321", "099 999-9999 ext. 2"])("debe guardar tal cual el teléfono %s", async(telefono)=>{

    const { opcionales } = await guardar({ nombre:"Tel", pais:"Ecuador", telefono });

    expect(opcionales).toEqual([null, null, telefono, null]);

  });


  it.each(["nombre", "pais"])("debe rechazar si falta %s", async(campo)=>{

    for(const valor of [undefined, null, ""]){

      const { result, opcionales } = await guardar({ ...request, [campo]:valor });

      expect(result).toEqual({
        success:false,
        error:"VALIDATION_ERROR",
        message:"Todos los campos requeridos deben estar presentes"
      });
      expect(opcionales).toBeNull();

    }

  });


  it.each(["provincia", "ciudad", "telefono", "correoContacto"])(
    "debe rechazar %s si no es texto", async(campo)=>{

    for(const valor of [0, 999, false, {}, []]){

      const { result, opcionales } = await guardar({ ...request, [campo]:valor });

      expect(result).toMatchObject({ success:false, error:"VALIDATION_ERROR" });
      expect(opcionales).toBeNull();

    }

  });


});



describe("CriaderoService getCriadero",()=>{


  const crear = () => {

    const repository = new FakeCriaderoRepository();

    repository.detalles = [{
      userId:"user-1", id:"c1", nombre:"Uno", pais:"Ecuador", provincia:null,
      ciudad:" ", telefono:"+593987654321", correoCuenta:"uno@test.com"
    }];

    return new CriaderoService(repository);

  };


  it("debe devolver el criadero propio con null en lo no registrado", async()=>{

    expect(await crear().getCriadero("user-1", "c1")).toEqual({
      success:true,
      data:{ criadero:{
        id:"c1", nombre:"Uno", pais:"Ecuador", provincia:null,
        ciudad:null, telefono:"+593987654321", correoCuenta:"uno@test.com"
      } }
    });

  });


  it("debe responder FORBIDDEN igual para uno ajeno y uno inexistente", async()=>{

    const ajeno = await crear().getCriadero("user-2", "c1");

    expect(ajeno).toEqual({
      success:false, error:"FORBIDDEN", message:"No tiene permisos sobre este criadero"
    });
    expect(await crear().getCriadero("user-1", "no-existe")).toEqual(ajeno);

  });


});
