/**
 * HTTP de las fotos (modo API): enlaces de lectura y subida binaria. La subida
 * usa expo-file-system porque apiFetch solo envia JSON; el trato de sesion y
 * de errores es el mismo.
 */

import * as FileSystem
    from 'expo-file-system/legacy';

import {
    API_BASE_URL
} from '../config/dataSource';

import {
    apiFetch,
    ApiError,
    errorDeRespuesta
} from './apiClient';

import {
    obtenerToken,
    obtenerEstado
} from './sesion';

import {
    extraerSubDeToken
} from '../services/introduccion/introduccionLogica';


const LIMITE_SUBIDA_MS = 30000;


/** Motivo legible de cada rechazo, para el aviso al usuario. */
export const MOTIVOS_FOTO = {
    FOTO_CUOTA_CRIADERO:
        'El criadero alcanzó su espacio máximo para fotos.',
    FOTO_LIMITE_HORA:
        'Solo se permiten 60 fotos por hora. Espera un poco para subir la siguiente tanda.',
    FOTO_ALMACEN_LLENO:
        'El almacenamiento de fotos del servicio está lleno.',
    FOTO_LIMITE_MENSUAL:
        'El servicio alcanzó su límite de fotos de este mes.',
    VALIDATION_ERROR:
        'El servidor no aceptó la foto.'
};


const TOPES = new Set([
    'FOTO_CUOTA_CRIADERO',
    'FOTO_LIMITE_HORA',
    'FOTO_ALMACEN_LLENO',
    'FOTO_LIMITE_MENSUAL'
]);


/** tope | rechazo (no se reintenta) | sesion | reintento */
export function tipoDeError(error) {

    if (TOPES.has(error?.code)) {

        return 'tope';

    }

    if (
        error?.code === 'VALIDATION_ERROR' ||
        error?.code === 'AVE_NO_ENCONTRADA'
    ) {

        return 'rechazo';

    }

    return error?.status === 401
        ? 'sesion'
        : 'reintento';

}


const rutaCriadero = criaderoId =>
    `/api/v1/criaderos/${encodeURIComponent(criaderoId)}`;


export async function pedirEnlaces(criaderoId, claves) {

    const data = await apiFetch(
        `${rutaCriadero(criaderoId)}/fotos/enlaces`,
        {
            method: 'POST',
            body: { claves }
        }
    );

    return data.enlaces;

}


export async function listarEvolucion(criaderoId, aveId) {

    const data = await apiFetch(
        `${rutaCriadero(criaderoId)}/aves/${encodeURIComponent(aveId)}/evolucion`
    );

    return data.evolucion;

}


function conTiempoLimite(promesa) {

    return new Promise(
        (resolver, rechazar) => {

            const temporizador = setTimeout(
                () => rechazar(new Error('TIEMPO_AGOTADO')),
                LIMITE_SUBIDA_MS
            );

            promesa.then(
                valor => {
                    clearTimeout(temporizador);
                    resolver(valor);
                },
                error => {
                    clearTimeout(temporizador);
                    rechazar(error);
                }
            );

        }
    );

}


export async function subirFoto({
    sub,
    criaderoId,
    fotoId,
    aveId,
    evolucionIds,
    fotoAnterior,
    uri
}) {

    const token = await obtenerToken();

    // Una foto pendiente solo se sube con su cuenta y su criadero.
    if (
        !token ||
        extraerSubDeToken(token) !== sub ||
        obtenerEstado().criaderoId !== criaderoId
    ) {

        throw new ApiError(
            'Debes iniciar sesión.',
            { status: 401, code: 'UNAUTHORIZED' }
        );

    }

    const consulta = [
        `aveId=${encodeURIComponent(aveId)}`,
        ...evolucionIds.map(
            id => `evolucionId=${encodeURIComponent(id)}`
        ),
        `fotoAnterior=${encodeURIComponent(fotoAnterior)}`
    ].join('&');

    const path =
        `${rutaCriadero(criaderoId)}/fotos/${fotoId}?${consulta}`;

    let respuesta;

    try {

        respuesta = await conTiempoLimite(
            FileSystem.uploadAsync(
                `${API_BASE_URL}${path}`,
                uri,
                {
                    httpMethod: 'PUT',
                    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'image/jpeg',
                        Authorization: `Bearer ${token}`
                    }
                }
            )
        );

    }
    catch (error) {

        throw new ApiError(
            'No fue posible conectar con el servidor.',
            { code: 'NETWORK_ERROR' }
        );

    }

    let json = null;

    try {

        json = JSON.parse(respuesta.body);

    }
    catch (error) {

        json = null;

    }

    const correcta =
        respuesta.status >= 200 &&
        respuesta.status < 300 &&
        json?.success === true;

    if (correcta) {

        return json.data;

    }

    // Un 401 de un token que ya fue reemplazado no cierra la sesion nueva
    // (errorDeRespuesta lo decide con `token`); ACCOUNT_DELETED limpia la
    // cuenta de ESE token.
    const error = await errorDeRespuesta({
        status: respuesta.status,
        json,
        path,
        auth: true,
        token
    });

    const cabecera = Object.entries(respuesta.headers || {}).find(
        ([nombre]) => nombre.toLowerCase() === 'retry-after'
    );

    error.retryAfter = Number(cabecera?.[1]) || 0;

    throw error;

}
