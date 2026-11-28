import {
  ASUNTO_CODIGO,
  ASUNTO_RECUPERACION,
  construirHtmlCodigo,
  construirHtmlRecuperacion,
  construirTextoCodigo,
  construirTextoRecuperacion,
  type CodigoRecuperacionCorreo,
  type CodigoVerificacionCorreo,
  type EnvioCorreo,
} from './envio-correo';
import { construirMensajeMime, dominioDe } from './mensaje-mime';
import { socketCloudflare } from './socket-cloudflare';
import { SmtpClient, type SmtpSocketFactory } from './smtp-client';

export const GMAIL_SMTP_HOST = 'smtp.gmail.com';
export const GMAIL_SMTP_PORT = 465;
export const NOMBRE_REMITENTE_POR_DEFECTO = 'MiCriadero';

export interface EnvioCorreoSmtpOptions {
  user: string;
  password: string;
  /** Direccion remitente. */
  from: string;
  fromName?: string;
  host?: string;
  port?: number;
  socketFactory?: SmtpSocketFactory;
  now?: () => Date;
  connectTimeoutMs?: number;
  responseTimeoutMs?: number;
  totalTimeoutMs?: number;
}

/** Proveedor SMTP (Gmail, TLS implicito en 465). Cambiable por otra implementacion de EnvioCorreo. */
export class EnvioCorreoSmtp implements EnvioCorreo {
  constructor(private readonly options: EnvioCorreoSmtpOptions) {}

  async enviarCodigoVerificacion(
    datos: CodigoVerificacionCorreo
  ): Promise<void> {
    await this.enviar(
      datos.to,
      ASUNTO_CODIGO,
      construirTextoCodigo(datos),
      construirHtmlCodigo(datos)
    );
  }

  async enviarCodigoRecuperacion(
    datos: CodigoRecuperacionCorreo
  ): Promise<void> {
    await this.enviar(
      datos.to,
      ASUNTO_RECUPERACION,
      construirTextoRecuperacion(datos),
      construirHtmlRecuperacion(datos)
    );
  }

  private async enviar(
    to: string,
    asunto: string,
    texto: string,
    html: string
  ): Promise<void> {
    const { options } = this;
    const mensaje = construirMensajeMime({
      from: options.from,
      fromName: options.fromName?.trim() || NOMBRE_REMITENTE_POR_DEFECTO,
      to,
      asunto,
      texto,
      html,
      fecha: (options.now ?? (() => new Date()))(),
    });

    const cliente = new SmtpClient({
      host: options.host ?? GMAIL_SMTP_HOST,
      port: options.port ?? GMAIL_SMTP_PORT,
      socketFactory: options.socketFactory ?? socketCloudflare,
      ehloName: dominioDe(options.from),
      user: options.user,
      password: options.password,
      connectTimeoutMs: options.connectTimeoutMs,
      responseTimeoutMs: options.responseTimeoutMs,
      totalTimeoutMs: options.totalTimeoutMs,
    });

    await cliente.enviar({ from: options.from, to, mensaje });
  }
}
