/**
 * Logica pura de la introduccion para usuarios nuevos (solo modo API).
 * No importa React Native ni Expo: se puede probar sola.
 */

export const TOTAL_PASOS = 3;

export const VALOR_RECORRIDO_VISTO = 'visto';
export const VALOR_TARJETA_OCULTA = 'oculta';
export const VALOR_TARJETA_COMPLETADA = 'completada';

const CUENTA_DISPOSITIVO = 'dispositivo';

const CARACTERES_NO_VALIDOS = /[^A-Za-z0-9._-]/g;

const ALFABETO =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';


/** Deja solo letras, numeros, punto, guion y guion bajo (claves de SecureStore). */
export function sanitizarClave(texto) {

    return String(texto).replace(CARACTERES_NO_VALIDOS, '_');

}


/** Decodifica base64 o base64url a texto (ASCII/UTF-8) sin depender de atob. */
export function decodificarBase64Url(entrada) {

    if (typeof entrada !== 'string' || entrada.length === 0) {

        return null;

    }

    const limpio = entrada
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .replace(/=+$/, '');

    if (/[^A-Za-z0-9+/]/.test(limpio) || limpio.length % 4 === 1) {

        return null;

    }

    const bytes = [];

    let acumulado = 0;
    let bits = 0;

    for (const letra of limpio) {

        acumulado = (acumulado << 6) | ALFABETO.indexOf(letra);
        bits += 6;

        if (bits >= 8) {

            bits -= 8;

            bytes.push((acumulado >> bits) & 0xff);

            acumulado &= (1 << bits) - 1;

        }

    }

    let texto = '';

    for (let i = 0; i < bytes.length; i++) {

        const b = bytes[i];

        if (b < 0x80) {

            texto += String.fromCharCode(b);

        }
        else if (b >= 0xc0 && b < 0xe0 && i + 1 < bytes.length) {

            texto += String.fromCharCode(
                ((b & 0x1f) << 6) | (bytes[++i] & 0x3f)
            );

        }
        else if (b >= 0xe0 && b < 0xf0 && i + 2 < bytes.length) {

            texto += String.fromCharCode(
                ((b & 0x0f) << 12) |
                ((bytes[++i] & 0x3f) << 6) |
                (bytes[++i] & 0x3f)
            );

        }
        else {

            texto += '�';

        }

    }

    return texto;

}


/**
 * `sub` del payload de un JWT (sin verificar la firma: solo forma claves).
 * Devuelve null si el token no tiene el formato esperado.
 */
export function extraerSubDeToken(token) {

    try {

        if (typeof token !== 'string') {

            return null;

        }

        const partes = token.split('.');

        if (partes.length !== 3) {

            return null;

        }

        const json = decodificarBase64Url(partes[1]);

        if (!json) {

            return null;

        }

        const sub = JSON.parse(json)?.sub;

        if (typeof sub !== 'string' || sub.trim() === '') {

            return null;

        }

        return sub;

    }
    catch {

        return null;

    }

}


/** Identificador de cuenta para las claves; sin `sub` valido, el del dispositivo. */
export function identificadorCuenta(sub) {

    if (typeof sub !== 'string' || sub.trim() === '') {

        return CUENTA_DISPOSITIVO;

    }

    return sanitizarClave(sub);

}


export function claveRecorrido(sub) {

    return `kikirikis.intro.recorrido.${identificadorCuenta(sub)}`;

}


export function claveTarjeta(sub, criaderoId) {

    return `kikirikis.intro.tarjeta.${identificadorCuenta(sub)}.${sanitizarClave(criaderoId ?? 'sin-criadero')}`;

}


/** Tutorial guiado (services/tutorial): aqui con las demas claves por cuenta. */
export function claveTutorial(sub) {

    return `kikirikis.tutorial.${identificadorCuenta(sub)}`;

}


/**
 * Pasos de la tarjeta a partir del dashboard que Inicio ya carga.
 * Sin datos devuelve null (la tarjeta no se muestra).
 */
export function calcularPasos(data) {

    if (!data || typeof data !== 'object') {

        return null;

    }

    const numero = valor => {

        const n = Number(valor);

        return Number.isFinite(n) ? n : 0;

    };

    const hayJaula =
        numero(data.jaulas?.total) > 0;

    const hayAve =
        numero(data.aves?.activas) +
        numero(data.aves?.vendidas) +
        numero(data.aves?.fallecidas) > 0;

    const pasos = [
        {
            id: 'criadero',
            titulo: 'Crear tu criadero',
            hecho: true
        },
        {
            id: 'jaula',
            titulo: 'Crear tu primera jaula',
            hecho: hayJaula
        },
        {
            id: 'ave',
            titulo: 'Registrar tu primera ave',
            hecho: hayAve
        }
    ];

    const listos = pasos.filter(p => p.hecho).length;

    return {
        pasos,
        listos,
        total: TOTAL_PASOS,
        completo: listos === TOTAL_PASOS
    };

}


/**
 * ¿Se muestra el recorrido antes de crear el criadero?
 * `lectura` es {ok, valor}: si no se pudo leer, no se muestra.
 */
export function debeMostrarRecorrido(listaCriaderos, lectura) {

    return (
        Array.isArray(listaCriaderos) &&
        listaCriaderos.length === 0 &&
        !!lectura &&
        lectura.ok === true &&
        lectura.valor !== VALOR_RECORRIDO_VISTO
    );

}


/**
 * Decide que muestra Inicio.
 * - accion: 'nada' | 'tarjeta' | 'listo'
 * - guardar: valor a persistir ('completada') o null
 * `vistaIncompleta`: la tarjeta ya se mostro incompleta en esta sesion, asi que
 * completar ahora merece el aviso «¡Listo!»; si no (cuenta que ya lo tenia todo),
 * se marca completada sin mostrar nada.
 */
export function decidirTarjeta({
    data,
    lectura,
    vistaIncompleta = false
}) {

    const nada = {
        accion: 'nada',
        pasos: null,
        guardar: null
    };

    const pasos = calcularPasos(data);

    if (!pasos || !lectura || lectura.ok !== true) {

        return nada;

    }

    if (
        lectura.valor === VALOR_TARJETA_OCULTA ||
        lectura.valor === VALOR_TARJETA_COMPLETADA
    ) {

        return nada;

    }

    if (!pasos.completo) {

        return {
            accion: 'tarjeta',
            pasos,
            guardar: null
        };

    }

    return {
        accion: vistaIncompleta ? 'listo' : 'nada',
        pasos,
        guardar: VALOR_TARJETA_COMPLETADA
    };

}
