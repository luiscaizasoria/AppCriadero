/**
 * Lo unico que usan los repositorios .api.js para las fotos. Sin modulos
 * nativos. Un fallo de foto nunca rompe la lectura ni el guardado.
 */

import './arranque';

import {
    obtenerMotorFotos
} from './registroFotos';


/**
 * Guarda un ave o una evolucion. `enviar(fotoNueva)` hace la peticion y
 * devuelve su `data`; sus errores se propagan sin cambios.
 */
export async function guardarConFoto({
    aveId = null,
    fotoUri,
    enviar
}) {

    const motor = obtenerMotorFotos();

    return motor
        ? motor.guardarConFoto({ aveId, fotoUri, enviar })
        : enviar(false);

}


/** Clave -> ruta file:// (o null) en el campo indicado de cada fila. */
export async function traducirFilas(filas, opciones = {}) {

    const motor = obtenerMotorFotos();

    if (!motor) {

        return filas;

    }

    const campo = opciones.campo || 'foto_uri';

    try {

        return await motor.traducirFilas(filas, opciones);

    }
    catch (error) {

        console.warn('No fue posible preparar las fotos:', error?.message);

        return filas.map(
            fila => campo in fila ? { ...fila, [campo]: null } : fila
        );

    }

}


/** Pone en las filas la clave de la foto pendiente de subir, si la hay. */
export async function aplicarPendientes(filas, opciones = {}) {

    const motor = obtenerMotorFotos();

    if (!motor) {

        return filas;

    }

    try {

        return await motor.aplicarPendientes(filas, opciones);

    }
    catch (error) {

        return filas;

    }

}


/** Traduce solo los nodos con foto_uri presentes en el objeto devuelto. */
export async function traducirArbol(raiz) {

    if (!obtenerMotorFotos()) {

        return raiz;

    }

    const nodos = [];

    const vistos = new Set();

    const recorrer = valor => {

        if (!valor || typeof valor !== 'object' || vistos.has(valor)) {

            return;

        }

        vistos.add(valor);

        if ('foto_uri' in valor) {

            nodos.push(valor);

        }

        Object.values(valor).forEach(recorrer);

    };

    recorrer(raiz);

    const traducidos = await traducirFilas(nodos);

    nodos.forEach(
        (nodo, indice) => {

            nodo.foto_uri = traducidos[indice].foto_uri;

        }
    );

    return raiz;

}
