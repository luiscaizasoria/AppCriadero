import {
  EnvioCorreoError,
  type CodigoRecuperacionCorreo,
  type CodigoVerificacionCorreo,
  type EnvioCorreo,
} from './envio-correo';

/** Buzon en memoria para pruebas. No envia nada. */
export class EnvioCorreoSimulado implements EnvioCorreo {
  readonly buzon: CodigoVerificacionCorreo[] = [];

  /** Correos de recuperacion de contraseña (aparte de los de verificacion). */
  readonly buzonRecuperacion: CodigoRecuperacionCorreo[] = [];

  /** Si es true, el siguiente envio falla (simula caida del proveedor). */
  fallar = false;

  async enviarCodigoVerificacion(
    datos: CodigoVerificacionCorreo
  ): Promise<void> {
    this.guardar(this.buzon, datos);
  }

  async enviarCodigoRecuperacion(
    datos: CodigoRecuperacionCorreo
  ): Promise<void> {
    this.guardar(this.buzonRecuperacion, datos);
  }

  ultimo(): CodigoVerificacionCorreo | undefined {
    return this.buzon[this.buzon.length - 1];
  }

  private guardar(
    buzon: CodigoVerificacionCorreo[],
    datos: CodigoVerificacionCorreo
  ): void {
    if (this.fallar) {
      throw new EnvioCorreoError('Fallo simulado del proveedor');
    }
    buzon.push({ ...datos });
  }
}
