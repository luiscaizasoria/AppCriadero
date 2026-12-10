import { describe, it, expect } from "vitest";
import { compararConInexistente, crearToken, pedir } from "./helpers/rutas-retiradas";


describe("Estado de onboarding retirado",()=>{


  it("debe responder GET onboarding igual que una ruta inexistente", async()=>{

    const resultados = await compararConInexistente("GET", "onboarding");

    for(const { retirada, inexistente } of resultados){
      expect(retirada).toEqual(inexistente);
    }

    expect(resultados.map(r => r.retirada.status))
      .toEqual([401, 401, 404]);

  });



  it("debe seguir devolviendo onboardingCompletado en GET criaderos", async()=>{

    const db = {
      prepare: () => ({
        bind: () => ({
          first: async() => ({ existe: 1 }),
          all: async() => ({
            results: [
              { id: "c1", nombre: "Uno", onboardingCompletado: 1 },
              { id: "c2", nombre: "Dos", onboardingCompletado: 0 }
            ]
          })
        })
      })
    };


    const respuesta = await pedir(
      "GET",
      "/api/v1/criaderos",
      `Bearer ${await crearToken()}`,
      db
    );


    expect(respuesta.status)
      .toBe(200);

    expect(JSON.parse(respuesta.body))
      .toEqual({
        success: true,
        data: {
          criaderos: [
            { id: "c1", nombre: "Uno", onboardingCompletado: true },
            { id: "c2", nombre: "Dos", onboardingCompletado: false }
          ]
        }
      });

  });


});
