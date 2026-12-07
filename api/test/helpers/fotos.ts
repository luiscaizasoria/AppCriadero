/**
 * Utilidades de las pruebas de fotos: JPEG sintetico, R2 falso en memoria y
 * configuracion con credenciales FALSAS.
 */

import type { BucketFotos, FotosConfig } from "../../src/fotos/fotos.types";


/** UUID v7 de prueba, distinto por numero. */
export function fotoId(n: number): string {
  return `0190a000-0000-7000-8000-${String(n).padStart(12, "0")}`;
}


/** JPEG minimo bien formado (SOI, APP0, SOF0, SOS, datos, EOI) del tamano pedido. */
export function jpeg(total = 200, ancho = 4, alto = 4): Uint8Array {

  const cabecera = [
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46,
    0xff, 0xc0, 0x00, 0x0b, 0x08, alto >> 8, alto & 0xff, ancho >> 8, ancho & 0xff, 0x01, 0x01, 0x11, 0x00,
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00
  ];

  const bytes = new Uint8Array(Math.max(total, cabecera.length + 3)).fill(0x55);

  bytes.set(cabecera, 0);
  bytes.set([0xff, 0xd9], bytes.length - 2);

  return bytes;

}


export class FakeBucket implements BucketFotos {

  objetos = new Map<string, Uint8Array>();

  puts: string[] = [];

  deletes: string[] = [];

  fallaPut = false;

  fallaDelete = false;


  async put(key: string, value: Uint8Array) {

    if (this.fallaPut) {
      throw new Error("R2 no disponible");
    }

    this.puts.push(key);
    this.objetos.set(key, value);

  }


  async delete(key: string) {

    if (this.fallaDelete) {
      throw new Error("R2 no disponible");
    }

    this.deletes.push(key);
    this.objetos.delete(key);

  }

}


export function configFotos(extra: Partial<FotosConfig> = {}): FotosConfig {

  return {
    maxBytes: 1_048_576,
    cuotaCriaderoBytes: 104_857_600,
    subidasPorHora: 60,
    subidasPorHoraCriaderoNuevo: 120,
    almacenGlobalBytes: 10_000_000_000,
    frenoPorcentaje: 80,
    subidasPorMes: 900_000,
    enlacesPorTanda: 20,
    enlaceSegundos: 600,
    bucketName: "bucket-falso",
    accountId: "cuentafalsa",
    accessKeyId: "AKIAFALSA",
    secretAccessKey: "secreto-falso-de-prueba",
    ...extra
  };

}
