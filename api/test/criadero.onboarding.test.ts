import { describe, it, expect } from "vitest";
import { compararConInexistente, pedir } from "./helpers/rutas-retiradas";


describe("Completar onboarding retirado",()=>{


  it("debe responder POST onboarding/complete igual que una ruta inexistente", async()=>{

    const resultados = await compararConInexistente("POST", "onboarding/complete");

    for(const { retirada, inexistente } of resultados){
      expect(retirada).toEqual(inexistente);
    }

    expect(resultados.map(r => r.retirada.status))
      .toEqual([401, 401, 404]);

  });



  it("debe seguir exigiendo token en POST y GET criaderos", async()=>{

    for(const metodo of ["POST", "GET"]){

      const sinToken = await pedir(metodo, "/api/v1/criaderos");
      const tokenInvalido = await pedir(metodo, "/api/v1/criaderos", "Bearer no-es-un-token");

      expect(sinToken.status).toBe(401);
      expect(JSON.parse(sinToken.body).error).toBe("UNAUTHORIZED");
      expect(tokenInvalido.status).toBe(401);
      expect(JSON.parse(tokenInvalido.body).error).toBe("INVALID_TOKEN");

    }

  });


});
