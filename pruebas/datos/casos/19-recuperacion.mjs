// Recuperacion de contrasena. REGLA: ningun correo real. Todo forgot de una cuenta EXISTENTE lleva
// X-Verification-Test-Code y solo se pide despues de comprobar (al registrar la cuenta sin verificar) que el
// Worker reconoce el secreto. Sin secreto o con EMAIL_VERIFICATION_REQUIRED apagada, esos casos quedan OMITIDOS.
// El secreto, los codigos, los tokens y las contrasenas nunca se imprimen (los assert no vuelcan respuestas).
// Consumo por IP y ejecucion: register_ip 1, send_ip 4, reset_verify_ip 7 (sin secreto: 1).
import { prueba, assert } from '../lib/arnes.mjs';
import { ctx } from '../lib/contexto.mjs';
import { http, registrar, crearCriaderoHttp } from '../lib/http.mjs';
import { claveAleatoria, DOMINIO, secretoVerificacion } from '../lib/entorno.mjs';

const sufijo = Date.now().toString(36);
const correo = k => `recup-${sufijo}-${k}@${DOMINIO}`;
const A = { email: correo('a'), password: claveAleatoria(), nueva: claveAleatoria() }; // verificada
const U = { email: correo('u'), password: claveAleatoria(), nueva: claveAleatoria() }; // sin verificar
const FANTASMA = correo('nadie'); // nunca se registra
const FORGOT = '/api/v1/auth/password/forgot';
const RESET = '/api/v1/auth/password/reset';
let estado = null; // { activa, motivo } o { error }

// Solo estado y codigo de error: la respuesta puede traer codigoPrueba o accessToken.
const resumen = r => `status ${r.status} ${r.error ?? ''}`;
const otroCodigo = c => (c === '000000' ? '111111' : '000000');
const login = (email, password) => http('POST', '/api/v1/auth/login', { body: { email, password } });
const reset = (email, code, password) => http('POST', RESET, { body: { email, code, password } });

function esCodigoInvalido(r) {
    assert.equal(r.status, 400, resumen(r));
    assert.equal(r.error, 'INVALID_VERIFICATION_CODE', resumen(r));
}

async function preparar() {
    if (!secretoVerificacion()) return { activa: false, motivo: 'sin VERIFICATION_BYPASS_SECRET en el PC' };
    // Alta sin verificar: solo devuelve codigoPrueba si la bandera esta encendida y el secreto coincide.
    const u = await http('POST', '/api/v1/auth/register', { body: { nombre: 'recup-U', email: U.email, password: U.password }, testCode: true });
    if (u.data?.accessToken) return { activa: false, motivo: 'EMAIL_VERIFICATION_REQUIRED apagada en el Worker' };
    assert.ok(u.data?.codigoPrueba, `alta sin verificar sin codigo de prueba (${resumen(u)}): secreto distinto o limite por IP`);
    const cuenta = await registrar('recup-A', A.email, A.password);
    assert.ok(cuenta.token, 'el alta verificada no devolvio token');
    A.criaderoId = await crearCriaderoHttp(cuenta.token, 'Criadero recuperacion');
    return { activa: true, motivo: '' };
}

// Si la preparacion falla, ningun caso posterior pide codigos (no se reintenta).
function caso(nombre, fn) {
    prueba('recuperacion', nombre, async () => {
        if (!estado) {
            try { estado = await preparar(); } catch (e) { estado = { error: e.message }; }
        }
        assert.ok(!estado.error, `preparacion fallida: ${estado.error}`);
        if (!estado.activa) { console.log(`      OMITIDO: ${estado.motivo}`); return; }
        await fn();
    });
}

// Unica via para pedir codigo de una cuenta existente: siempre con la cabecera de prueba.
async function pedirCodigo(cuenta) {
    const r = await http('POST', FORGOT, { body: { email: cuenta.email }, testCode: true });
    assert.equal(r.status, 200, resumen(r));
    assert.ok(/^\d{6}$/.test(r.data?.codigoPrueba ?? ''), 'forgot no devolvio un codigo de prueba de 6 digitos');
    cuenta.codigo = r.data.codigoPrueba;
    return r;
}

prueba('recuperacion', 'debe rechazar una contrasena corta con 400 VALIDATION_ERROR', async () => {
    const r = await reset(FANTASMA, '123456', 'Corta-1');
    assert.equal(r.status, 400, resumen(r));
    assert.equal(r.error, 'VALIDATION_ERROR');
    assert.equal(r.json?.message, 'La contraseña debe tener al menos 8 caracteres');
});

prueba('recuperacion', 'debe rechazar el cambio de un correo inexistente con 400 INVALID_VERIFICATION_CODE', async () => {
    esCodigoInvalido(await reset(FANTASMA, '123456', claveAleatoria()));
});

caso('debe responder igual a forgot de una cuenta existente y de un correo inexistente', async () => {
    const existe = await pedirCodigo(A);
    // Sin cabecera: el correo no existe, no hay envio posible.
    const nadie = await http('POST', FORGOT, { body: { email: FANTASMA } });
    assert.equal(nadie.status, existe.status, resumen(nadie));
    const { codigoPrueba, ...sinCodigo } = existe.data;
    assert.deepEqual(nadie.data, sinCodigo);
    assert.deepEqual(nadie.data, { expiresIn: 600, resendAfterSeconds: 60 });
});

caso('debe limitar un segundo forgot antes de 60 s con 429 RATE_LIMITED', async () => {
    const r = await http('POST', FORGOT, { body: { email: A.email }, testCode: true });
    assert.equal(r.status, 429, resumen(r));
    assert.equal(r.error, 'RATE_LIMITED');
});

caso('debe rechazar un codigo erroneo con la misma respuesta que un correo inexistente', async () => {
    const mal = otroCodigo(A.codigo);
    const existe = await reset(A.email, mal, A.nueva);
    esCodigoInvalido(existe);
    const nadie = await reset(FANTASMA, mal, A.nueva);
    esCodigoInvalido(nadie);
    assert.deepEqual(existe.json, nadie.json);
});

caso('no debe aceptar el codigo de una cuenta para cambiar la contrasena de otra', async () => {
    const previo = await login(U.email, U.password);
    assert.equal(previo.status, 401, resumen(previo));
    assert.equal(previo.error, 'INVALID_CREDENTIALS');
    await pedirCodigo(U);
    // Coincidencia casual de dos codigos (1 entre un millon): no se puede comprobar.
    if (U.codigo === A.codigo) { console.log('      OMITIDO: los dos codigos coinciden'); return; }
    esCodigoInvalido(await reset(U.email, A.codigo, U.nueva));
});

caso('debe cambiar la contrasena con el cliente real y listar los criaderos con el token devuelto', async () => {
    const { acceso, sesion } = ctx.clientes;
    await sesion.cerrarSesion();
    await acceso.restablecerContrasena({ email: A.email, code: A.codigo, password: A.nueva });
    assert.ok(await sesion.obtenerToken(), 'el cliente no guardo la sesion');
    const lista = await acceso.listarCriaderos();
    assert.deepEqual(lista.map(c => c.id), [A.criaderoId]);
    await sesion.cerrarSesion();
});

caso('debe entrar con la contrasena nueva y rechazar la anterior', async () => {
    const nueva = await login(A.email, A.nueva);
    assert.equal(nueva.status, 200, resumen(nueva));
    assert.ok(nueva.data?.accessToken, 'el login no devolvio token');
    const anterior = await login(A.email, A.password);
    assert.equal(anterior.status, 401, resumen(anterior));
    assert.equal(anterior.error, 'INVALID_CREDENTIALS');
});

caso('debe rechazar un codigo ya usado', async () => {
    esCodigoInvalido(await reset(A.email, A.codigo, claveAleatoria()));
});

caso('debe dejar verificada una cuenta sin verificar al recuperar y permitirle entrar', async () => {
    const r = await reset(U.email, U.codigo, U.nueva);
    assert.equal(r.status, 200, resumen(r));
    assert.ok(r.data?.accessToken, 'reset no devolvio token');
    const entra = await login(U.email, U.nueva);
    assert.equal(entra.status, 200, resumen(entra));
    assert.ok(entra.data?.accessToken, 'el login no devolvio token');
});
