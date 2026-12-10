/**
 * Reautenticacion con Google para acciones sensibles (eliminar cuenta).
 *
 * Misma libreria y webClientId que googleAuth.js, pero devuelve el ID token sin
 * llamar a /auth/google ni guardar sesion.
 *
 * obtenerIdTokenGoogle():
 *   string -> ID token recien emitido
 *   null   -> el usuario cancelo (sin error)
 * Lanza GoogleNoDisponibleError si falta la libreria o la configuracion.
 */

import {
    GoogleNoDisponibleError
} from './googleAuth';


const MENSAJE_NO_DISPONIBLE =
    'Confirmar con Google no está disponible en esta versión de la app.';


function cargarLibreria() {

    try {

        // eslint-disable-next-line global-require
        return require('@react-native-google-signin/google-signin');

    }
    catch (e) {

        return null;

    }

}


export async function obtenerIdTokenGoogle() {

    const webClientId =
        (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim();

    if (!webClientId) {

        throw new GoogleNoDisponibleError(MENSAJE_NO_DISPONIBLE);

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

        if (resultado?.type === 'cancelled') {

            return null;

        }

        idToken =
            resultado?.data?.idToken ||
            resultado?.idToken;

    }
    catch (err) {

        const codigo = String(err?.code ?? '');

        const cancelado =
            codigo === String(libreria?.statusCodes?.SIGN_IN_CANCELLED) ||
            codigo === 'SIGN_IN_CANCELLED' ||
            codigo === '12501' ||
            codigo === String(libreria?.statusCodes?.IN_PROGRESS);

        if (cancelado) {

            return null;

        }

        throw new GoogleNoDisponibleError(
            'No fue posible abrir Google. Intenta de nuevo.'
        );

    }

    if (!idToken) {

        throw new GoogleNoDisponibleError(
            'No fue posible obtener la cuenta de Google. Intenta de nuevo.'
        );

    }

    return idToken;

}


/**
 * Opcional tras borrar la cuenta: que la proxima vez Google pida elegir cuenta.
 * Nunca lanza.
 */
export async function cerrarSesionGoogle() {

    try {

        await cargarLibreria()?.GoogleSignin?.signOut();

    }
    catch (e) {

        // Sin efecto: la cuenta ya se elimino.

    }

}
