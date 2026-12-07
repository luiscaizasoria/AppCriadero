import { describe, it, expect } from "vitest";
import { CriaderoService } from "../src/criaderos/criaderos.service";
import { FakeCriaderoRepository } from "./helpers/fake-criadero.repository";
import { compararConInexistente } from "./helpers/rutas-retiradas";


describe("Configuración del criadero sin endpoint propio",()=>{


  it("debe responder PUT configuracion igual que una ruta inexistente", async()=>{

    const resultados = await compararConInexistente("PUT", "configuracion");

    for(const { retirada, inexistente } of resultados){
      expect(retirada).toEqual(inexistente);
    }

    expect(resultados.map(r => r.retirada.status))
      .toEqual([401, 401, 404]);

  });



  it("debe seguir creando la configuración vacía al crear el criadero", async()=>{

    const repository = new FakeCriaderoRepository();
    const sentencias: { sql: string; params: unknown[] }[] = [];

    repository.getDb = () => ({
      prepare: (sql: string) => ({
        bind: (...params: unknown[]) => ({ sql, params })
      })
    });

    repository.executeBatch = async(statements?: typeof sentencias) => {
      sentencias.push(...(statements ?? []));
    };


    const result = await new CriaderoService(repository).createCriadero(
      "user-123",
      {
        nombre: "Criadero Test",
        pais: "Ecuador",
        provincia: "Pichincha",
        ciudad: "Quito",
        telefono: "0999999999",
        correoContacto: "test@test.com"
      }
    );


    expect(result.success)
      .toBe(true);

    const configuracion = sentencias.filter(
      s => s.sql.includes("INSERT INTO criadero_configuracion")
    );

    expect(configuracion)
      .toHaveLength(1);

    if(result.success){
      expect(configuracion[0].params[1])
        .toBe(result.data.id);
    }

  });


});
