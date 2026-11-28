import { describe, it, expect } from "vitest";
import { EnvioCorreoSmtp } from "../src/auth/correo/envio-correo-smtp";
import {
  EnvioCorreoHttp,
  EnvioCorreoNoConfigurado
} from "../src/auth/correo/envio-correo-http";
import { EnvioCorreoSimulado } from "../src/auth/correo/envio-correo-simulado";
import { EnvioCorreoConfigError } from "../src/auth/correo/envio-correo";
import { FakeSmtpServer } from "./helpers/fake-smtp-socket";


const ASUNTO = "Tu código para cambiar la contraseña de MiCriadero";

const TEXTO =
  "Hola <b>Ana</b>, tu código para cambiar la contraseña de MiCriadero es: 482916. " +
  "Vence en 10 minutos. Si no lo pediste, ignora este mensaje: tu contraseña no cambia.";

const datos = {
  to: "destino@example.test",
  nombre: "<b>Ana</b>",
  codigo: "482916",
  expiraEnMinutos: 10
};


function decodificar(base64: string){

  return new TextDecoder().decode(
    Uint8Array.from(atob(base64.replace(/\r\n/g, "")), (c) => c.charCodeAt(0))
  );

}


describe("Correo de recuperacion de contraseña", () => {


  it("debe enviar por SMTP el asunto, el texto exacto y el HTML escapado", async () => {

    const servidor = new FakeSmtpServer();
    const correo = new EnvioCorreoSmtp({
      user: "usuario@example.test",
      password: "clave-de-prueba",
      from: "remitente@example.test",
      socketFactory: servidor.factory()
    });

    await correo.enviarCodigoRecuperacion(datos);

    const asunto = [...servidor.datos.split("\r\n\r\n")[0].matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)]
      .map((p) => decodificar(p[1]))
      .join("");
    expect(asunto).toBe(ASUNTO);

    const [texto, html] = [...servidor.datos.matchAll(
      /Content-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--/g
    )].map((m) => decodificar(m[1]));

    expect(texto).toBe(TEXTO);
    expect(html).toContain("&lt;b&gt;Ana&lt;/b&gt;");
    expect(html).not.toContain("<b>Ana</b>");
    expect(html).toContain("482916");
    expect(servidor.comandos).toContain("RCPT TO:<destino@example.test>");

  });


  it("debe enviar por HTTP el asunto, el texto exacto y el HTML escapado", async () => {

    const cuerpos: string[] = [];
    const correo = new EnvioCorreoHttp({
      apiKey: "clave-prueba",
      from: "x@example.test",
      fetchFn: async (_url, init) => {
        cuerpos.push(init.body);
        return { ok: true, status: 200 };
      }
    });

    await correo.enviarCodigoRecuperacion(datos);

    const cuerpo = JSON.parse(cuerpos[0]);
    expect(cuerpo.to).toEqual(["destino@example.test"]);
    expect(cuerpo.subject).toBe(ASUNTO);
    expect(cuerpo.text).toBe(TEXTO);
    expect(cuerpo.html).toContain("&lt;b&gt;Ana&lt;/b&gt;");
    expect(cuerpo.html).not.toContain("<b>Ana</b>");

  });


  it("debe guardar la recuperacion en su propio buzon simulado", async () => {

    const correo = new EnvioCorreoSimulado();

    await correo.enviarCodigoRecuperacion(datos);

    expect(correo.buzonRecuperacion).toHaveLength(1);
    expect(correo.buzon).toHaveLength(0);

  });


  it("debe fallar con error de configuracion si no hay proveedor", async () => {

    await expect(new EnvioCorreoNoConfigurado().enviarCodigoRecuperacion())
      .rejects.toBeInstanceOf(EnvioCorreoConfigError);

  });


});
