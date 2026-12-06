/**
 * Persistencia en el telefono (expo-secure-store) del recorrido y de la tarjeta
 * «Primeros pasos». Nunca lanza: si leer falla devuelve {ok:false} y la
 * introduccion se omite; si escribir falla devuelve false y la app sigue.
 */

import * as SecureStore from 'expo-secure-store';

import {
    obtenerToken
} from '../../api/sesion';

import {
    extraerSubDeToken,
    claveRecorrido,
    claveTarjeta,
    VALOR_RECORRIDO_VISTO
} from './introduccionLogica';


async function subDeLaSesion() {

    try {

        return extraerSubDeToken(await obtenerToken());

    }
    catch {

        return null;

    }

}


async function leer(clave) {

    try {

        return {
            ok: true,
            valor: await SecureStore.getItemAsync(clave)
        };

    }
    catch {

        return {
            ok: false,
            valor: null
        };

    }

}


async function escribir(clave, valor) {

    try {

        await SecureStore.setItemAsync(clave, valor);

        return true;

    }
    catch {

        return false;

    }

}


export async function leerRecorrido() {

    return leer(claveRecorrido(await subDeLaSesion()));

}


export async function marcarRecorridoVisto() {

    return escribir(
        claveRecorrido(await subDeLaSesion()),
        VALOR_RECORRIDO_VISTO
    );

}


export async function leerTarjeta(criaderoId) {

    return leer(claveTarjeta(await subDeLaSesion(), criaderoId));

}


export async function guardarTarjeta(criaderoId, valor) {

    return escribir(
        claveTarjeta(await subDeLaSesion(), criaderoId),
        valor
    );

}
