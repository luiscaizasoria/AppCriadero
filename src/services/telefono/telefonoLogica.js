/**
 * Telefono del criadero en formato internacional E.164 y lista de paises del
 * selector. Logica pura: no importa React Native ni Expo.
 */

import {
    getCountries,
    getCountryCallingCode,
    parsePhoneNumberFromString
} from 'libphonenumber-js/min';

import {
    NOMBRES_PAISES
} from './paisesNombres';


export const PAIS_POR_DEFECTO = 'EC';

export const MENSAJE_TELEFONO_NO_VALIDO =
    'Revisa el número de teléfono: no parece válido para el código elegido.';

// Digitos, espacios y la puntuacion habitual de un telefono.
const CARACTERES_DE_TELEFONO = /^[\d\s+().\/\u2010-\u2015-]+$/;

let paises = null;


/** Bandera emoji a partir del codigo ISO de dos letras. */
export function banderaDe(iso) {

    return Array.from(
        iso,
        letra => String.fromCodePoint(0x1f1e6 + letra.charCodeAt(0) - 65)
    ).join('');

}


export function sinTildes(texto) {

    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

}


/** [{ iso, nombre, codigo, bandera }] por nombre; `codigo` va sin «+». */
export function listarPaises() {

    if (!paises) {

        paises = getCountries()
            .map(
                iso => ({
                    iso,
                    nombre: NOMBRES_PAISES[iso] || iso,
                    codigo: getCountryCallingCode(iso),
                    bandera: banderaDe(iso)
                })
            )
            .map(pais => ({ pais, orden: sinTildes(pais.nombre) }))
            .sort(
                (a, b) => a.orden < b.orden ? -1 : a.orden > b.orden ? 1 : 0
            )
            .map(({ pais }) => pais);

    }

    return paises;

}


/** Pais por ISO; si no existe, el pais por defecto. */
export function obtenerPais(iso) {

    return (
        listarPaises().find(p => p.iso === iso) ||
        listarPaises().find(p => p.iso === PAIS_POR_DEFECTO)
    );

}


/** Busca por nombre (sin tildes), por codigo («593» o «+593») o por ISO. */
export function buscarPaises(consulta) {

    const texto = sinTildes(consulta);

    if (!texto) {

        return listarPaises();

    }

    const digitos = texto.replace(/[\s+]/g, '');

    if (/^\d+$/.test(digitos)) {

        return listarPaises().filter(p => p.codigo.startsWith(digitos));

    }

    return listarPaises().filter(
        p =>
            sinTildes(p.nombre).includes(texto) ||
            p.iso.toLowerCase() === texto
    );

}


/**
 * Numero escrito -> E.164. Acepta el nacional con o sin el 0 inicial, con
 * espacios o guiones, y el completo con «+» (entonces manda su propio codigo).
 *
 * @returns {{ vacio: boolean, valido: boolean, e164: string|null }}
 *   vacio -> no hay que enviarlo; valido false -> mostrar error.
 */
export function normalizarTelefono(texto, iso = PAIS_POR_DEFECTO) {

    const limpio = String(texto ?? '').trim();

    if (!limpio) {

        return { vacio: true, valido: true, e164: null };

    }

    const numero = CARACTERES_DE_TELEFONO.test(limpio)
        ? parsePhoneNumberFromString(
            limpio,
            { defaultCountry: iso, extract: false }
        )
        : undefined;

    return numero?.isValid()
        ? { vacio: false, valido: true, e164: numero.number }
        : { vacio: false, valido: false, e164: null };

}
