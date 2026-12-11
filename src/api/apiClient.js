/**
 * Cliente HTTP de la API (modo API). Devuelve `data` de las respuestas
 * { success: true, data } y lanza ApiError con el mensaje de la API en los
 * errores { success: false, error, message }.
 */

import {
    API_BASE_URL
} from '../config/dataSource';

import {
    obtenerToken,
    expirarSesion,
    descartarCriadero,
    obtenerEstado
} from './sesion';

import {
    procesarCuentaEliminada
} from '../services/cuenta/cuentaEliminada';


export class ApiError extends Error {

    constructor(message, {
        status = 0,
        code = 'ERROR',
        data = null
    } = {}) {

        super(message);

        this.name = 'ApiError';

        this.status = status;

        this.code = code;

        this.data = data;

    }

}


export async function apiFetch(path, {
    method = 'GET',
    body,
    auth = true,
    timeoutMs = 15000
} = {}) {

    if (!API_BASE_URL) {

        throw new ApiError(
            'No está configurada la dirección del servidor (EXPO_PUBLIC_API_URL).',
            { code: 'API_URL_NO_CONFIGURADA' }
        );

    }

    const headers = {
        Accept: 'application/json'
    };

    let tokenUsado;

    if (body !== undefined) {

        headers['Content-Type'] = 'application/json';

    }

    if (auth) {

        const token = await obtenerToken();

        if (!token) {

            throw new ApiError(
                'Debes iniciar sesión.',
                { status: 401, code: 'UNAUTHORIZED' }
            );

        }

        tokenUsado = token;

        headers.Authorization = `Bearer ${token}`;

    }

    const controlador = new AbortController();

    const temporizador = setTimeout(
        () => controlador.abort(),
        timeoutMs
    );

    let respuesta;

    try {

        respuesta = await fetch(
            `${API_BASE_URL}${path}`,
            {
                method,
                headers,
                body: body === undefined
                    ? undefined
                    : JSON.stringify(body),
                signal: controlador.signal
            }
        );

    }
    catch (error) {

        throw new ApiError(
            'No fue posible conectar con el servidor.',
            { code: 'NETWORK_ERROR' }
        );

    }
    finally {

        clearTimeout(temporizador);

    }

    let json = null;

    try {

        json = await respuesta.json();

    }
    catch (error) {

        json = null;

    }

    if (!respuesta.ok || !json || json.success !== true) {

        throw await errorDeRespuesta({
            status: respuesta.status,
            json,
            path,
            auth,
            token: tokenUsado
        });

    }

    return json.data;

}


/**
 * Trato comun de una respuesta de error (sesion y criadero) y el ApiError que
 * corresponde. Lo usa tambien la subida binaria de fotos.
 */
export async function errorDeRespuesta({
    status,
    json,
    path,
    auth,
    token
}) {

    // Con `token` (el que se uso en la peticion) se sabe si la sesion sigue
    // siendo la de esa peticion; sin el (llamadas antiguas) se asume que si.
    const sesionDeLaPeticion =
        token === undefined || obtenerEstado().token === token;

    // Token vencido o inválido: se vuelve al inicio de sesión.
    if (status === 401 && auth) {

        // Cuenta eliminada (p. ej. desde otro teléfono): se limpian los datos
        // locales de ESA cuenta (la del token de la peticion) antes de cerrar.
        // Cualquier otro 401 no borra nada.
        if (json?.error === 'ACCOUNT_DELETED' && token) {

            await procesarCuentaEliminada({
                token,
                status,
                code: json.error,
                criaderoIds: (
                    sesionDeLaPeticion &&
                    obtenerEstado().criaderoId
                )
                    ? [obtenerEstado().criaderoId]
                    : []
            });

        }

        // Un 401 tardio de un token ya reemplazado no cierra la sesión nueva.
        if (sesionDeLaPeticion) {

            await expirarSesion();

        }

    }

    // Criadero guardado inexistente o ajeno: se vuelve a elegir criadero.
    // Un 404 de un ítem concreto (JAULA_NOT_FOUND, etc.) no entra aquí.
    if (
        auth &&
        sesionDeLaPeticion &&
        (
            json?.error === 'FORBIDDEN' ||
            json?.error === 'CRIADERO_NOT_FOUND'
        ) &&
        (status === 403 || status === 404)
    ) {

        const coincide = path.match(/\/criaderos\/([^/?#]+)/);

        if (
            coincide &&
            coincide[1] === obtenerEstado().criaderoId
        ) {

            await descartarCriadero();

        }

    }

    return new ApiError(
        json?.message || `Error del servidor (${status}).`,
        {
            status,
            code: json?.error || 'ERROR',
            data: json
        }
    );

}
