// Verificacion de correo. Solo corre si el Worker de pruebas tiene EMAIL_VERIFICATION_REQUIRED=true y hay
// VERIFICATION_BYPASS_SECRET en el PC; si no, cada caso se marca OMITIDO (paso) con el motivo. El secreto nunca se imprime.
import { prueba, assert } from '../lib/arnes.mjs';
import { http, registrarSinVerificar } from '../lib/http.mjs';
import { claveAleatoria, DOMINIO, secretoVerificacion } from '../lib/entorno.mjs';

const sufijo = Date.now().toString(36);
// Consumo de register_ip por ejecucion (limite 5/h por IP): sonda 1 + A 1 + B 1 = 3 en este caso (el 409 no cuenta);
// con el caso 19 (1) el total es 4.
const A = { email: `verif-${sufijo}-a@${DOMINIO}`, password: claveAleatoria(), duenio: claveAleatoria() };
const B = { email: `verif-${sufijo}-b@${DOMINIO}`, password: claveAleatoria() };
let estado = null; // { activa: boolean, motivo }

async function detectar() {
    if (estado) return estado;
    if (!secretoVerificacion()) return (estado = { activa: false, motivo: 'sin VERIFICATION_BYPASS_SECRET en el PC' });
    // Con la cabecera de codigo de prueba no se envia correo; devuelve token solo si la bandera esta apagada (cuenta desechable, la limpia el ejecutor).
    const sonda = await http('POST', '/api/v1/auth/register', { body: { nombre: 'verif-sonda', email: `verif-${sufijo}-sonda@${DOMINIO}`, password: claveAleatoria() }, testCode: true });
    if (sonda.data?.accessToken) return (estado = { activa: false, motivo: 'EMAIL_VERIFICATION_REQUIRED apagada en el Worker' });
    return (estado = { activa: true, motivo: '' });
}

// Registra la prueba; si la bandera esta apagada el caso queda OMITIDO (no falla).
function caso(nombre, fn) {
    prueba('verificacion', nombre, async () => {
        const e = await detectar();
        if (!e.activa) { console.log(`      OMITIDO: ${e.motivo}`); return; }
        await fn();
    });
}

// A es a la vez el "tercero" (A.password: la contrasena que un extraño intenta dejar al registrar el correo ajeno; el servidor
// la ignora) y el dueño (A.duenio: la que escribe al verificar). El codigoPrueba hace de buzon del dueño.
caso('debe crear la cuenta sin verificar con codigo de prueba y rechazar el login con 401 INVALID_CREDENTIALS', async () => {
    const r = await registrarSinVerificar('verif-A', A.email, A.password);
    assert.match(r.codigo, /^\d{6}$/);
    A.codigo = r.codigo;
    const login = await http('POST', '/api/v1/auth/login', { body: { email: A.email, password: A.password } });
    assert.equal(login.status, 401, JSON.stringify(login.json));
    assert.equal(login.error, 'INVALID_CREDENTIALS');
    assert.equal(login.data?.accessToken, undefined);
});

caso('debe rechazar un codigo incorrecto con 400', async () => {
    const mal = A.codigo === '000000' ? '111111' : '000000';
    const r = await http('POST', '/api/v1/auth/verification/verify', { body: { email: A.email, code: mal, password: A.duenio } });
    assert.equal(r.status, 400, JSON.stringify(r.json));
    assert.equal(r.error, 'INVALID_VERIFICATION_CODE');
});

caso('debe rechazar verify sin contrasena o con contrasena corta con 400 VALIDATION_ERROR sin gastar intentos', async () => {
    const sin = await http('POST', '/api/v1/auth/verification/verify', { body: { email: A.email, code: A.codigo } });
    assert.equal(sin.status, 400, JSON.stringify(sin.json));
    assert.equal(sin.error, 'VALIDATION_ERROR');
    const corta = await http('POST', '/api/v1/auth/verification/verify', { body: { email: A.email, code: A.codigo, password: 'Corta-1' } });
    assert.equal(corta.status, 400, JSON.stringify(corta.json));
    assert.equal(corta.error, 'VALIDATION_ERROR');
    // Las validaciones no gastan intentos: el codigo correcto sigue valiendo en el caso siguiente.
});

caso('debe rechazar los endpoints protegidos sin token con 401', async () => {
    const r = await http('GET', '/api/v1/criaderos');
    assert.ok([401, 403].includes(r.status), String(r.status));
});

caso('debe verificar con el codigo y la contrasena del dueño: entra con la suya y la del tercero da 401', async () => {
    const r = await http('POST', '/api/v1/auth/verification/verify', { body: { email: A.email, code: A.codigo, password: A.duenio } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.ok(r.data?.accessToken);
    const lista = await http('GET', '/api/v1/criaderos', { token: r.data.accessToken });
    assert.equal(lista.status, 200, JSON.stringify(lista.json));
    const login = await http('POST', '/api/v1/auth/login', { body: { email: A.email, password: A.duenio } });
    assert.equal(login.status, 200, JSON.stringify(login.json));
    assert.ok(login.data?.accessToken);
    const tercero = await http('POST', '/api/v1/auth/login', { body: { email: A.email, password: A.password } });
    assert.equal(tercero.status, 401, JSON.stringify(tercero.json));
    assert.equal(tercero.error, 'INVALID_CREDENTIALS');
});

caso('debe rechazar con 409 el registro de un correo ya verificado', async () => {
    // No consume register_ip (el 409 sale antes del limite).
    const r = await http('POST', '/api/v1/auth/register', { body: { nombre: 'verif-A2', email: A.email, password: claveAleatoria() }, testCode: true });
    assert.equal(r.status, 409, JSON.stringify(r.json));
    assert.equal(r.data?.accessToken, undefined);
});

caso('debe limitar el reenvio antes de 60 s con RATE_LIMITED', async () => {
    const r = await registrarSinVerificar('verif-B', B.email, B.password);
    B.codigo = r.codigo;
    const re = await http('POST', '/api/v1/auth/verification/resend', { body: { email: B.email } });
    assert.equal(re.status, 429, JSON.stringify(re.json));
    assert.equal(re.error, 'RATE_LIMITED');
});

caso('debe agotar los intentos tras 5 codigos fallidos con VERIFICATION_ATTEMPTS_EXCEEDED', async () => {
    const mal = B.codigo === '000000' ? '111111' : '000000';
    let ultimo = null;
    for (let i = 0; i < 6; i++) {
        ultimo = await http('POST', '/api/v1/auth/verification/verify', { body: { email: B.email, code: mal, password: B.password } });
        if (ultimo.error === 'VERIFICATION_ATTEMPTS_EXCEEDED') break;
    }
    assert.equal(ultimo.error, 'VERIFICATION_ATTEMPTS_EXCEEDED', JSON.stringify(ultimo.json));
    // Con el codigo correcto tampoco se entra: el codigo quedo invalidado.
    const r = await http('POST', '/api/v1/auth/verification/verify', { body: { email: B.email, code: B.codigo, password: B.password } });
    assert.notEqual(r.status, 200, JSON.stringify(r.json));
});

caso('debe responder 404 en la ruta retirada change-email', async () => {
    const r = await http('POST', '/api/v1/auth/verification/change-email', {
        body: { email: B.email, password: 'Incorrecta-1', nuevoEmail: `verif-${sufijo}-c@${DOMINIO}` }
    });
    assert.equal(r.status, 404, JSON.stringify(r.json));
});
