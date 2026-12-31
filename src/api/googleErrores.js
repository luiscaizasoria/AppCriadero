/**
 * Errores de Google Sign-In en texto para la persona (logica pura: sin React
 * Native ni la libreria nativa).
 *
 * El mensaje termina con el codigo real para poder diagnosticar un build de
 * tienda sin consola. Nunca incluye err.message, tokens, correos ni el ID de
 * cliente.
 */

const LARGO_MAXIMO_CODIGO = 40;

const MENSAJE_GENERICO =
    'No fue posible abrir el inicio con Google. Intenta de nuevo.';


// Codigos de CommonStatusCodes / GoogleSignInStatusCodes (llegan como texto) y
// los propios de la libreria, que no tienen numero.
const ERRORES = [
    {
        numero: '10',
        nombre: 'DEVELOPER_ERROR',
        mensaje: 'Google rechazó el inicio de sesión en esta versión de la app.'
    },
    {
        numero: '7',
        nombre: 'NETWORK_ERROR',
        mensaje: 'No hay conexión con Google. Revisa tu internet e intenta de nuevo.'
    },
    {
        numero: '12500',
        nombre: 'SIGN_IN_FAILED',
        mensaje: 'Google no pudo completar el inicio de sesión. Actualiza los Servicios de Google Play e intenta de nuevo.'
    },
    {
        numero: '8',
        nombre: 'INTERNAL_ERROR',
        mensaje: 'Google tuvo un problema interno. Intenta de nuevo.'
    },
    {
        numero: '16',
        nombre: 'CANCELED',
        mensaje: 'Google detuvo el inicio de sesión. Intenta de nuevo.'
    },
    {
        numero: '4',
        nombre: 'SIGN_IN_REQUIRED',
        mensaje: 'Google necesita que vuelvas a elegir tu cuenta. Intenta de nuevo.'
    },
    {
        numero: '5',
        nombre: 'INVALID_ACCOUNT',
        mensaje: 'Google no aceptó esa cuenta. Prueba con otra.'
    },
    {
        numero: '13',
        nombre: 'ERROR',
        mensaje: MENSAJE_GENERICO
    },
    {
        numero: '14',
        nombre: 'INTERRUPTED',
        mensaje: MENSAJE_GENERICO
    },
    {
        numero: '15',
        nombre: 'TIMEOUT',
        mensaje: 'Google tardó demasiado en responder. Intenta de nuevo.'
    },
    {
        numero: '17',
        nombre: 'API_NOT_CONNECTED',
        mensaje: 'No fue posible conectar con los Servicios de Google Play. Intenta de nuevo.'
    },
    {
        numero: '12502',
        nombre: 'SIGN_IN_CURRENTLY_IN_PROGRESS',
        mensaje: 'Ya hay un inicio con Google en curso. Espera un momento.'
    },
    {
        nombre: 'PLAY_SERVICES_NOT_AVAILABLE',
        mensaje: 'Este teléfono necesita los Servicios de Google Play actualizados para continuar con Google.'
    },
    {
        nombre: 'SIN_ID_TOKEN',
        mensaje: 'No fue posible obtener la cuenta de Google. Intenta de nuevo.'
    }
];


/** Solo letras, numeros, guion y guion bajo; maximo 40 caracteres. */
export function sanearCodigo(codigo) {

    return String(codigo ?? '')
        .replace(/[^A-Za-z0-9_-]/g, '')
        .slice(0, LARGO_MAXIMO_CODIGO);

}


/** Añade «Código: X» a un mensaje; sin codigo lo deja igual. */
export function conCodigo(mensaje, codigo) {

    const limpio = sanearCodigo(codigo);

    return limpio
        ? `${mensaje} Código: ${limpio}`
        : mensaje;

}


function esCancelacion(codigo, statusCodes) {

    // IN_PROGRESS: un segundo toque reemplazo al primero; no es un fallo.
    return codigo !== '' && [
        '12501',
        'SIGN_IN_CANCELLED',
        statusCodes?.SIGN_IN_CANCELLED,
        statusCodes?.IN_PROGRESS
    ].some(
        valor => valor !== undefined && valor !== null && String(valor) === codigo
    );

}


/**
 * @param err          lo que lanzo la libreria (o { code: 'SIN_ID_TOKEN' })
 * @param statusCodes  `statusCodes` de la libreria, si esta cargada
 * @returns {{ cancelado: boolean, codigo: string, mensaje: string }}
 */
export function describirErrorGoogle(err, statusCodes) {

    const original = String(err?.code ?? '').trim();

    if (esCancelacion(original, statusCodes)) {

        return {
            cancelado: true,
            codigo: 'SIGN_IN_CANCELLED',
            mensaje: ''
        };

    }

    const conocido = ERRORES.find(
        e => e.numero === original || e.nombre === original
    );

    if (conocido) {

        const detalle = conocido.numero
            ? `${conocido.nombre} (${conocido.numero})`
            : conocido.nombre;

        return {
            cancelado: false,
            codigo: conocido.nombre,
            mensaje: `${conocido.mensaje} Código: ${detalle}`
        };

    }

    const codigo = sanearCodigo(original) || 'DESCONOCIDO';

    return {
        cancelado: false,
        codigo,
        mensaje: conCodigo(MENSAJE_GENERICO, codigo)
    };

}
