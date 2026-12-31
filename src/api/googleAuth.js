/**
 * Inicio de sesion con Google (solo modo API).
 *
 * La libreria nativa `@react-native-google-signin/google-signin` NO esta instalada
 * y se carga de forma perezosa: `require` dentro de `try`. Metro trata un `require`
 * dentro de `try/catch` como dependencia opcional, asi que el bundle no falla si el
 * modulo falta, y en Expo Go (sin el modulo nativo) el `require` lanza y se captura.
 *
 * Resultado de `iniciarSesionConGoogle()`:
 *   true   -> sesion guardada
 *   false  -> el usuario cancelo (sin error)
 * Lanza `GoogleNoDisponibleError` si falta la libreria/configuracion, o el
 * `ApiError` de la API (codigos GOOGLE_*, NETWORK_ERROR).
 */

import {
    loginConGoogle
} from './accesoApi';

import {
    conCodigo,
    describirErrorGoogle
} from './googleErrores';


export class GoogleNoDisponibleError extends Error {

    constructor(message, codigoGoogle = null) {

        super(message);

        this.name = 'GoogleNoDisponibleError';

        this.code = 'GOOGLE_NO_DISPONIBLE';

        this.codigoGoogle = codigoGoogle;

    }

}


const MENSAJE_NO_DISPONIBLE =
    'Inicio con Google no disponible en esta versión de la app.';


const MENSAJES_POR_CODIGO = {
    INVALID_GOOGLE_TOKEN:
        'No fue posible iniciar sesión con Google. Intenta de nuevo.',
    GOOGLE_EMAIL_NOT_VERIFIED:
        'Tu correo de Google no está verificado.',
    GOOGLE_NOT_CONFIGURED:
        'Inicio con Google no disponible en este momento.',
    GOOGLE_UNAVAILABLE:
        'No fue posible validar con Google. Intenta de nuevo.',
    GOOGLE_ACCOUNT_CONFLICT:
        'Ese correo ya está asociado a otra cuenta de Google.',
    NETWORK_ERROR:
        'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.'
};


export function mensajeErrorGoogle(err) {

    const mensaje =
        MENSAJES_POR_CODIGO[err?.code] ||
        err?.message ||
        'No fue posible iniciar sesión con Google.';

    // Los de la libreria ya traen su codigo; sin conexion no aporta nada.
    if (
        err?.code === 'NETWORK_ERROR' ||
        err?.code === 'GOOGLE_NO_DISPONIBLE'
    ) {

        return mensaje;

    }

    return conCodigo(mensaje, err?.code);

}


function cargarLibreria() {

    try {

        // eslint-disable-next-line global-require
        return require('@react-native-google-signin/google-signin');

    }
    catch (e) {

        return null;

    }

}


export async function iniciarSesionConGoogle() {

    const webClientId =
        (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim();

    if (!webClientId) {

        throw new GoogleNoDisponibleError(MENSAJE_NO_DISPONIBLE);

    }

    if (__DEV__) {

        console.log('[google] webClientId configurado: sí');

    }

    const libreria = cargarLibreria();

    const GoogleSignin = libreria?.GoogleSignin;

    if (!GoogleSignin) {

        throw new GoogleNoDisponibleError(MENSAJE_NO_DISPONIBLE);

    }

    let idToken;

    try {

        GoogleSignin.configure({ webClientId });

        await GoogleSignin.hasPlayServices();

        const resultado = await GoogleSignin.signIn();

        // Versiones nuevas: { type: 'success' | 'cancelled', data }; antiguas: { idToken }.
        if (resultado?.type === 'cancelled') {

            return false;

        }

        idToken =
            resultado?.data?.idToken ||
            resultado?.idToken;

    }
    catch (err) {

        if (__DEV__) {

            console.warn(
                `[google] signIn falló: code=${err?.code} name=${err?.name}`,
                String(err?.message ?? '').slice(0, 200)
            );

        }

        const descripcion =
            describirErrorGoogle(err, libreria?.statusCodes);

        if (descripcion.cancelado) {

            return false;

        }

        throw new GoogleNoDisponibleError(
            descripcion.mensaje,
            descripcion.codigo
        );

    }

    if (__DEV__) {

        console.log(`[google] idToken recibido: ${idToken ? 'sí' : 'no'}`);

    }

    if (!idToken) {

        const descripcion =
            describirErrorGoogle({ code: 'SIN_ID_TOKEN' });

        throw new GoogleNoDisponibleError(
            descripcion.mensaje,
            descripcion.codigo
        );

    }

    try {

        await loginConGoogle(idToken);

    }
    catch (err) {

        if (__DEV__) {

            console.warn(
                `[google] Worker respondió: status=${err?.status} code=${err?.code}`
            );

        }

        throw err;

    }

    return true;

}
