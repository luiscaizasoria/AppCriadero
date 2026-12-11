/**
 * Cuentas eliminadas en el servidor (modo API). Sin modulos nativos.
 *
 * 1) Marca en memoria: desde que se sabe que una cuenta ya no existe, el
 *    almacen y el motor de fotos ignoran toda escritura de ESA cuenta (guardar
 *    pendientes, copiar a propias/descargas, crear carpetas) para que subidas o
 *    descargas en vuelo no recreen archivos en la carpeta recien borrada. La
 *    marca es por cuenta (`sub`): no afecta a otras cuentas, asi que entrar con
 *    otra o registrar otra no necesita levantarla; una cuenta eliminada no puede
 *    volver a entrar. `levantarMarca` queda para pruebas.
 *
 * 2) procesarCuentaEliminada: punto central que llama apiClient.errorDeRespuesta
 *    ante 401 ACCOUNT_DELETED (cualquier peticion, tambien la subida de fotos).
 *    Marca y limpia solo la cuenta del token con el que se hizo la peticion.
 */

import {
    extraerSubDeToken
} from '../introduccion/introduccionLogica';


const marcadas = new Set();

const segmento = sub => String(sub).replace(/[^a-zA-Z0-9_-]/g, '_');


export function marcarCuentaEliminada(sub) {

    if (typeof sub === 'string' && sub.trim() !== '') {

        marcadas.add(segmento(sub));

    }

}


export function levantarMarca(sub) {

    marcadas.delete(segmento(sub));

}


export function cuentaEliminada(sub) {

    return typeof sub === 'string' && marcadas.has(segmento(sub));

}


/** Igual que cuentaEliminada pero con el nombre de carpeta (ya saneado). */
export function segmentoEliminado(nombre) {

    return marcadas.has(String(nombre));

}


export function reiniciarMarcas() {

    marcadas.clear();

}


/**
 * @param {{ token: string, criaderoIds?: string[] }} datos
 * @param {{ limpiar?: Function }} [deps] limpiar(datos) borra los datos locales;
 *        por defecto limpiarDatosLocalesDeLaApp (require perezoso).
 * @returns {Promise<string|null>} sub limpiado, o null si no se pudo identificar
 */
export async function procesarCuentaEliminada(
    { token, status = 401, code = 'ACCOUNT_DELETED', criaderoIds = [] },
    { limpiar } = {}
) {

    const sub = extraerSubDeToken(token);

    // eslint-disable-next-line global-require
    const limpieza = require('./limpiezaCuenta');

    // Solo 401 ACCOUNT_DELETED con cuenta identificable; nada mas limpia.
    if (!limpieza.debeLimpiarPorError({ status, code }, sub)) {

        return null;

    }

    // Primero la marca: detiene escrituras en vuelo antes de borrar.
    marcarCuentaEliminada(sub);

    try {

        const borrar = limpiar || limpieza.limpiarDatosLocalesDeLaApp;

        await borrar({ sub, criaderoIds });

    }
    catch (error) {

        console.warn('No fue posible limpiar los datos locales de la cuenta eliminada.');

    }

    return sub;

}
