import { describe, it, expect } from "vitest";
import { Hono } from "hono";
import { createApp } from "../src/app";
import { jwtMiddleware } from "../src/auth/auth.middleware";
import { SignJWT } from "jose";
import { pedir } from "./helpers/rutas-retiradas";


const jwtSecret = "secret-test-key-0123456789-abcdefghij";


function createFakeCriaderosRouter(){

  const router = new Hono<{
    Bindings:{
      JWT_SECRET:string;
    };
    Variables:{
      user:{
        id:string;
        email:string;
      };
    };
  }>();


  router.use("*", jwtMiddleware);


  router.post("/", async(c)=>{

    const user = c.get("user");


    return c.json({
      success:true,
      data:{
        userId:user.id,
        nombre:"Criadero Test"
      }
    },201);

  });



  return router;

}



async function createToken(
  userId:string
){

  return await new SignJWT({
    email:"test@test.com"
  })
  .setProtectedHeader({
    alg:"HS256"
  })
  .setSubject(userId)
  .setIssuedAt()
  .setExpirationTime("1h")
  .sign(
    new TextEncoder().encode(jwtSecret)
  );

}



describe("HTTP Criaderos Routes",()=>{


  it("debe rechazar creación sin token", async()=>{


    const app = createApp({
      criaderosRouter:createFakeCriaderosRouter()
    });


    const response = await app.request(
      "/api/v1/criaderos",
      {
        method:"POST"
      },
      {
        JWT_SECRET:jwtSecret
      }
    );


    expect(response.status)
      .toBe(401);

  });



  it("debe crear criadero con JWT válido", async()=>{


    const token = await createToken(
      "user-123"
    );


    const app = createApp({
      criaderosRouter:createFakeCriaderosRouter()
    });


    const response = await app.request(
      "/api/v1/criaderos",
      {
        method:"POST",
        headers:{
          Authorization:`Bearer ${token}`
        }
      },
      {
        JWT_SECRET:jwtSecret
      }
    );


    expect(response.status)
      .toBe(201);


    const body = await response.json();


    expect(body.data.userId)
      .toBe("user-123");

  });



});



describe("GET /criaderos/:criaderoId con el router real",()=>{


  const fila = {
    id:"c1", nombre:"Uno", pais:"Ecuador", provincia:null,
    ciudad:null, telefono:null, correoCuenta:"uno@test.com"
  };


  /** D1 falso: el usuario del JWT existe y el criadero c1 es de user-1. */
  const dbCon = (falla = false) => ({
    prepare:(sql:string)=>({
      bind:(...valores:unknown[])=>({
        first:async()=>{
          if(sql.includes("AS existe FROM users")) return { existe:1 };
          if(falla) throw new Error("D1 no disponible");
          return valores[0] === "c1" && valores[1] === "user-1" ? fila : null;
        }
      })
    })
  });


  const autorizacion = async(userId:string) => `Bearer ${await createToken(userId)}`;


  it("debe devolver el criadero propio", async()=>{

    const r = await pedir("GET", "/api/v1/criaderos/c1", await autorizacion("user-1"), dbCon());

    expect(r.status).toBe(200);
    expect(JSON.parse(r.body)).toEqual({ success:true, data:{ criadero:fila } });

  });


  it("debe responder 403 si es ajeno o no existe", async()=>{

    for(const [usuario, id] of [["user-2", "c1"], ["user-1", "no-existe"]]){

      const r = await pedir("GET", `/api/v1/criaderos/${id}`, await autorizacion(usuario), dbCon());

      expect(r.status).toBe(403);
      expect(JSON.parse(r.body)).toEqual({
        success:false, error:"FORBIDDEN", message:"No tiene permisos sobre este criadero"
      });

    }

  });


  it("debe responder 401 sin token y con token inválido", async()=>{

    const sinToken = await pedir("GET", "/api/v1/criaderos/c1");
    const invalido = await pedir("GET", "/api/v1/criaderos/c1", "Bearer no-es-un-token");

    expect([sinToken.status, invalido.status]).toEqual([401, 401]);

  });


  it("debe responder 500 INTERNAL_ERROR si falla la base", async()=>{

    const r = await pedir("GET", "/api/v1/criaderos/c1", await autorizacion("user-1"), dbCon(true));

    expect(r.status).toBe(500);
    expect(JSON.parse(r.body).error).toBe("INTERNAL_ERROR");

  });


});
