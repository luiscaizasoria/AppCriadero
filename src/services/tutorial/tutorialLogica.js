/**
 * Logica pura del tutorial guiado (solo modo API;
 * documents/specs/tutorial-guiado.md). No importa React Native ni Expo.
 */

export {
    claveTutorial
} from '../introduccion/introduccionLogica';


export const VALOR_TUTORIAL_VISTO = 'visto';


export function cuentaValida(sub) {

    return typeof sub === 'string' && sub.trim() !== '';

}


/**
 * ¿Se muestra el tutorial? `lectura` es {ok, valor}. Sin cuenta conocida o sin
 * poder leer no se muestra: no habria donde recordar que ya se vio.
 */
export function decidirTutorial(sub, lectura) {

    return (
        cuentaValida(sub) &&
        !!lectura &&
        lectura.ok === true &&
        lectura.valor !== VALOR_TUTORIAL_VISTO
    );

}
