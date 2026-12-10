/**
 * Eliminar cuenta (solo modo API; documents/specs/auth-eliminar-cuenta.md).
 *
 * eliminarCuenta({ password } | { idToken })
 *   -> { eliminada: true, criaderoIds: string[], fotosEliminadas: number }
 *
 * Lanza ApiError con el code y el message del servidor (INVALID_CREDENTIALS,
 * INVALID_GOOGLE_TOKEN, RATE_LIMITED...), o NETWORK_ERROR sin conexion.
 * No cierra la sesion ni limpia nada local: lo hace la pantalla al tener exito.
 * Las credenciales incorrectas llegan como 403 (nunca 401) para que apiFetch
 * no expire la sesion.
 */

import {
    apiFetch
} from './apiClient';


export async function eliminarCuenta(credencial) {

    const tienePassword =
        typeof credencial?.password === 'string' &&
        credencial.password !== '';

    const tieneToken =
        typeof credencial?.idToken === 'string' &&
        credencial.idToken !== '';

    // Exactamente una credencial, igual que exige el servidor.
    if (tienePassword === tieneToken) {

        throw new Error('Se requiere la contraseña o la cuenta de Google.');

    }

    const data = await apiFetch(
        '/api/v1/auth/account/delete',
        {
            method: 'POST',
            body: tienePassword
                ? { password: credencial.password }
                : { idToken: credencial.idToken },
            timeoutMs: 30000
        }
    );

    return {
        eliminada: data?.eliminada === true,
        criaderoIds: Array.isArray(data?.criaderoIds)
            ? data.criaderoIds
            : [],
        fotosEliminadas: Number(data?.fotosEliminadas) || 0
    };

}
