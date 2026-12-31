/** Errores de la ficha en PDF, con codigo estable y texto para la pantalla. */

export const MENSAJES_FICHA = {
    FICHA_NO_DISPONIBLE:
        'Esta versión de la app no puede generar la ficha.',
    FICHA_AVE_NO_ENCONTRADA:
        'No encontramos esta ave.',
    FICHA_SIN_CRIADERO:
        'Elige un criadero para generar la ficha.',
    FICHA_PDF_FALLIDO:
        'No fue posible crear el PDF. Intenta de nuevo.',
    FICHA_COMPARTIR_NO_DISPONIBLE:
        'Este teléfono no permite compartir archivos.',
    FICHA_COMPARTIR_FALLIDO:
        'No fue posible compartir la ficha. Intenta de nuevo.',
    FICHA_GUARDAR_FALLIDO:
        'No fue posible guardar la ficha en esa carpeta. Prueba con otra.',
    NETWORK_ERROR:
        'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.'
};


export class FichaAveError extends Error {

    constructor(code) {

        super(MENSAJES_FICHA[code]);

        this.name = 'FichaAveError';

        this.code = code;

    }

}


/** Texto para mostrar ante cualquier error de fichaAveService.js. */
export function mensajeErrorFicha(err) {

    if (err?.status === 401 && err.code !== 'ACCOUNT_DELETED') {

        return 'Tu sesión terminó. Inicia sesión de nuevo.';

    }

    return (
        MENSAJES_FICHA[err?.code] ||
        (err?.name === 'ApiError' && err.message) ||
        'No fue posible generar la ficha. Intenta de nuevo.'
    );

}
