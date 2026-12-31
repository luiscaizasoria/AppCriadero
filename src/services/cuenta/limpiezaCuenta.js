/**
 * Limpieza local tras eliminar la cuenta en el servidor (solo modo API;
 * documents/specs/auth-eliminar-cuenta.md). No cierra la sesion: eso lo hace
 * la pantalla al final.
 *
 * Cada paso va en su propio try/catch para que uno que falle no impida el otro.
 *   1. Fotos: borra TODO micriadero/fotos/<cuenta>/ (descargas, fotos propias,
 *      incluidas las no subidas, y pendientes.json).
 *      También la última ficha PDF que quede en la caché.
 *   2. SecureStore: claves del recorrido, del tutorial y de la tarjeta de
 *      «Primeros pasos».
 */

import {
    claveRecorrido,
    claveTarjeta,
    claveTutorial
} from '../introduccion/introduccionLogica';

import {
    marcarCuentaEliminada
} from './cuentaEliminada';


/**
 * Decide si un error de eliminarCuenta() autoriza a borrar los datos locales.
 * Solo el 401 ACCOUNT_DELETED (el servidor confirma que la cuenta ya no existe).
 * Un 401 por token vencido o inválido (UNAUTHORIZED, INVALID_TOKEN, sin code) NO
 * limpia: la cuenta sigue existiendo y la cola de fotos sin subir debe conservarse.
 */
export function debeLimpiarPorError(err, sub) {

    return (
        err?.status === 401 &&
        err?.code === 'ACCOUNT_DELETED' &&
        typeof sub === 'string' &&
        sub.trim() !== ''
    );

}


/** Carpeta de las fichas PDF generadas (fichaAveService.js). */
export function rutaFichas(cacheDirectory) {

    return `${cacheDirectory}fichas/`;

}


/** Borra las fichas PDF y los temporales de expo-print (`Print/`). */
export async function borrarFichas(fs) {

    await fs.deleteAsync(
        rutaFichas(fs.cacheDirectory),
        { idempotent: true }
    );

    await fs.deleteAsync(
        `${fs.cacheDirectory}Print/`,
        { idempotent: true }
    );

}


/** Mismo criterio que almacenFotos.js para el nombre de carpeta de la cuenta. */
export function segmentoCuenta(sub) {

    return String(sub).replace(/[^a-zA-Z0-9_-]/g, '_');

}


export function rutaFotosCuenta(documentDirectory, sub) {

    return `${documentDirectory}micriadero/fotos/${segmentoCuenta(sub)}/`;

}


/**
 * @param {{ sub: string|null, criaderoIds?: string[] }} datos
 * @param {{ fs, secureStore }} deps  fs: expo-file-system/legacy; secureStore: expo-secure-store
 * @returns {{ fotos: boolean, introduccion: boolean }} que pasos terminaron bien
 */
export async function limpiarDatosLocalesCuenta(
    { sub, criaderoIds = [] },
    { fs, secureStore }
) {

    const resultado = {
        fotos: false,
        introduccion: false
    };

    if (typeof sub !== 'string' || sub.trim() === '') {

        // Sin cuenta identificable no se borra nada (evita tocar otra carpeta).
        return resultado;

    }

    try {

        await fs.deleteAsync(
            rutaFotosCuenta(fs.documentDirectory, sub),
            { idempotent: true }
        );

        if (fs.cacheDirectory) {

            await borrarFichas(fs);

        }

        resultado.fotos = true;

    }
    catch (error) {

        console.warn('No fue posible borrar las fotos locales de la cuenta.');

    }

    try {

        const claves = [
            claveRecorrido(sub),
            claveTutorial(sub),
            ...criaderoIds.map(id => claveTarjeta(sub, id))
        ];

        let todas = true;

        for (const clave of claves) {

            try {

                await secureStore.deleteItemAsync(clave);

            }
            catch (error) {

                todas = false;

            }

        }

        resultado.introduccion = todas;

    }
    catch (error) {

        console.warn('No fue posible borrar los datos de introducción.');

    }

    return resultado;

}


/** Versión de la app: carga los módulos nativos solo al usarse. */
export async function limpiarDatosLocalesDeLaApp(datos) {

    // eslint-disable-next-line global-require
    const fs = require('expo-file-system/legacy');

    // eslint-disable-next-line global-require
    const secureStore = require('expo-secure-store');

    // La marca va antes de borrar: detiene escrituras de fotos en vuelo.
    marcarCuentaEliminada(datos?.sub);

    return limpiarDatosLocalesCuenta(datos, { fs, secureStore });

}
