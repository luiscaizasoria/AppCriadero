/**
 * Llamadas de acceso: registro, inicio de sesion y criaderos del usuario.
 */

import {
    apiFetch
} from './apiClient';

import {
    guardarSesion,
    guardarCriadero
} from './sesion';


export async function iniciarSesion({
    email,
    password
}) {

    const data = await apiFetch(
        '/api/v1/auth/login',
        {
            method: 'POST',
            auth: false,
            body: { email, password }
        }
    );

    await guardarSesion(data);

}


export async function loginConGoogle(idToken) {

    const data = await apiFetch(
        '/api/v1/auth/google',
        {
            method: 'POST',
            auth: false,
            body: { idToken }
        }
    );

    await guardarSesion(data);

}


export async function registrarUsuario({
    nombre,
    email,
    password
}) {

    const data = await apiFetch(
        '/api/v1/auth/register',
        {
            method: 'POST',
            auth: false,
            body: { nombre, email, password }
        }
    );

    // Con verificación de correo activa la API no emite token: se devuelve
    // { verificationRequired, email, expiresIn, resendAfterSeconds } y no se inicia sesión.
    if (data?.verificationRequired) {

        return data;

    }

    await guardarSesion(data);

    return null;

}


// La contraseña se fija al verificar (el registro no la guarda).
export async function verifyEmail({
    email,
    code,
    password,
    nombre
}) {

    const body = { email, code, password };

    if (nombre) {
        body.nombre = nombre;
    }

    const data = await apiFetch(
        '/api/v1/auth/verification/verify',
        {
            method: 'POST',
            auth: false,
            body
        }
    );

    await guardarSesion(data);

}


export async function resendCode({
    email
}) {

    const data = await apiFetch(
        '/api/v1/auth/verification/resend',
        {
            method: 'POST',
            auth: false,
            body: { email }
        }
    );

    return data;

}


// Responde igual exista o no la cuenta: { expiresIn, resendAfterSeconds }.
export async function solicitarRecuperacion({
    email
}) {

    const data = await apiFetch(
        '/api/v1/auth/password/forgot',
        {
            method: 'POST',
            auth: false,
            body: { email }
        }
    );

    return data;

}


export async function restablecerContrasena({
    email,
    code,
    password
}) {

    const data = await apiFetch(
        '/api/v1/auth/password/reset',
        {
            method: 'POST',
            auth: false,
            body: { email, code, password }
        }
    );

    await guardarSesion(data);

}


export async function listarCriaderos() {

    const data = await apiFetch('/api/v1/criaderos');

    return data.criaderos;

}


/**
 * { id, nombre, pais, provincia, ciudad, telefono, correoCuenta }; los
 * opcionales sin dato llegan en null. `correoCuenta` es el de la cuenta.
 */
export async function obtenerCriadero(criaderoId) {

    const data = await apiFetch(
        `/api/v1/criaderos/${encodeURIComponent(criaderoId)}`
    );

    return data.criadero;

}


/** Obligatorios: nombre y pais; el resto se envia solo si tiene valor. */
export async function crearCriadero(datos) {

    const data = await apiFetch(
        '/api/v1/criaderos',
        {
            method: 'POST',
            body: datos
        }
    );

    return data.id;

}


export async function seleccionarCriadero(criaderoId) {

    await guardarCriadero(criaderoId);

}
