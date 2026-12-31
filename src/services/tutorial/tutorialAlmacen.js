/**
 * Estado «visto» del tutorial guiado por cuenta (expo-secure-store). Nunca
 * lanza: ante cualquier fallo el tutorial se omite y la app sigue.
 */

import * as SecureStore from 'expo-secure-store';

import {
    obtenerToken
} from '../../api/sesion';

import {
    extraerSubDeToken
} from '../introduccion/introduccionLogica';

import {
    claveTutorial,
    cuentaValida,
    decidirTutorial,
    VALOR_TUTORIAL_VISTO
} from './tutorialLogica';


/** true solo si se pudo leer, la cuenta es valida y aun no lo ha visto. */
export async function debeMostrarTutorial() {

    try {

        const sub = extraerSubDeToken(await obtenerToken());

        if (!cuentaValida(sub)) {

            return false;

        }

        return decidirTutorial(
            sub,
            {
                ok: true,
                valor: await SecureStore.getItemAsync(claveTutorial(sub))
            }
        );

    }
    catch {

        return false;

    }

}


/** Devuelve true si se guardo. */
export async function marcarTutorialVisto() {

    try {

        const sub = extraerSubDeToken(await obtenerToken());

        if (!cuentaValida(sub)) {

            return false;

        }

        await SecureStore.setItemAsync(
            claveTutorial(sub),
            VALOR_TUTORIAL_VISTO
        );

        return true;

    }
    catch {

        return false;

    }

}
