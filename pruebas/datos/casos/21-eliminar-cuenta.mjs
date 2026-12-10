// ELIMINAR CUENTA (POST /auth/account/delete) contra el Worker de pruebas, con los clientes REST reales de la app.
// Usa cuentas desechables propias (A2 se borra, C2 prueba el limite) y la B de preparacion como testigo intacta.
// Registra 2 cuentas nuevas (limite register_ip: 5/h; la preparacion ya usa 2). Sin los secretos de R2 la parte de
// enlaces se marca OMITIDO. Nunca se imprimen tokens ni enlaces firmados.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { prueba, assert } from '../lib/arnes.mjs';
import { ctx, entrarComo } from '../lib/contexto.mjs';
import { http, registrar, crearCriaderoHttp } from '../lib/http.mjs';
import { urlApi, claveAleatoria, DOMINIO } from '../lib/entorno.mjs';

const G = 'eliminar-cuenta';
const POR_BORRAR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../informes/fotos-por-borrar.txt');
const sufijo = Date.now().toString(36);
const s = { A: null, C: null, r2: true, urlA: null, claveA: null, claveB: null, antesB: null };
const RUTA = '/api/v1/auth/account/delete';

const base = c => `/api/v1/criaderos/${c.criaderoId}`;

function uuidv7() {
    const b = randomBytes(16);
    b.writeUIntBE(Date.now(), 0, 6);
    b[6] = (b[6] & 0x0f) | 0x70;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = b.toString('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function jpeg(total = 2048) {
    const cab = [0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x04, 0x00, 0x04, 0x01, 0x01, 0x11, 0x00,
        0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00];
    const b = new Uint8Array(total).fill(0x55);
    b.set(cab, 0);
    b.set([0xff, 0xd9], total - 2);
    return b;
}

async function subirFoto(c, aveId) {
    const id = uuidv7();
    const r = await fetch(`${urlApi()}${base(c)}/fotos/${id}?${new URLSearchParams({ aveId, fotoAnterior: '' })}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'image/jpeg' },
        body: jpeg()
    });
    const json = await r.json().catch(() => null);
    assert.equal(r.status, 200, `subida: ${r.status} ${json?.error ?? ''}`);
    const clave = json.data.fotoKey;
    // Por si el caso falla antes de borrar: se anota para limpieza manual del bucket.
    fs.mkdirSync(path.dirname(POR_BORRAR), { recursive: true });
    fs.appendFileSync(POR_BORRAR, `${clave}\n`);
    return clave;
}

const enlace = (c, clave) => http('POST', `${base(c)}/fotos/enlaces`, { token: c.token, body: { claves: [clave] } });
const borrar = (token, body) => http('POST', RUTA, { token, body });

// Estado visible de una cuenta con sus propios clientes REST.
async function instantanea(c) {
    await entrarComo(c);
    const { aves, jaulas, finanzas } = ctx.clientes;
    return {
        aves: (await aves.obtenerAves()).map(a => a.id).sort(),
        jaulas: (await jaulas.obtenerJaulas()).map(j => j.id).sort(),
        movimientos: (await finanzas.obtenerMovimientosFinancieros()).map(m => m.id).sort()
    };
}

prueba(G, 'debe preparar A2 (jaula, ave con foto, egreso y venta con comprador) y la foto de B', async () => {
    const A = await registrar('datos-borrar', `datos-${sufijo}-borrar@${DOMINIO}`, claveAleatoria());
    A.criaderoId = await crearCriaderoHttp(A.token, 'Criadero a borrar');
    s.A = A;
    const j = await http('POST', `${base(A)}/jaulas`, { token: A.token, body: { codigo: 'DEL-J', nombre: 'Jaula DEL', ubicacion: 'x', tipo: 'Reproduccion' } });
    assert.equal(j.status, 201, JSON.stringify(j.json));
    const a = await http('POST', `${base(A)}/aves`, { token: A.token, body: { codigo: 'DEL-1', origen: 'COMPRADA', sexo: 'MACHO', jaulaId: j.data.jaula.id } });
    assert.equal(a.status, 201, JSON.stringify(a.json));
    const v = await http('POST', `${base(A)}/aves`, { token: A.token, body: { codigo: 'DEL-2', origen: 'COMPRADA', sexo: 'HEMBRA' } });
    assert.equal(v.status, 201, JSON.stringify(v.json));
    s.claveA = await subirFoto(A, a.data.ave.id);
    const e = await http('POST', `${base(A)}/finanzas/egresos`, { token: A.token, body: { categoria: 'ALIMENTO', valor: 5.5, detalle: 'DEL egreso', fecha: new Date().toISOString() } });
    assert.equal(e.status, 201, JSON.stringify(e.json));
    const venta = await http('POST', `${base(A)}/aves/${v.data.ave.id}/venta`, {
        token: A.token,
        body: { fecha: new Date().toISOString(), celular: '0991234567', comprador: 'Comprador DEL', ciudadDestino: 'Quito', valorVenta: 10 }
    });
    assert.ok([200, 201].includes(venta.status), JSON.stringify(venta.json));
    s.claveB = await subirFoto(ctx.B, ctx.sembradoB.aveId);
    // Enlaces antes de borrar (solo en memoria).
    const ea = await enlace(A, s.claveA);
    if (ea.error === 'CONFIGURATION_ERROR') {
        s.r2 = false;
        console.log('      OMITIDO (no probado): faltan los secretos de R2; no se comprueba el objeto');
    } else {
        assert.equal(ea.status, 200, JSON.stringify(ea.json));
        s.urlA = ea.data.enlaces[0].url;
        assert.equal((await fetch(s.urlA)).status, 200, 'la foto de A se descarga antes de borrar');
    }
    s.antesB = await instantanea(ctx.B);
    assert.ok(s.antesB.aves.length >= 1 && s.antesB.jaulas.length >= 1);
});

prueba(G, 'debe rechazar sin token (401) y con credencial incorrecta (403) sin borrar nada', async () => {
    assert.equal((await http('POST', RUTA, { body: { password: 'x' } })).status, 401);
    for (const body of [{ password: `${claveAleatoria()}x` }, {}, { password: 'a', idToken: 'b' }]) {
        const r = await borrar(s.A.token, body);
        assert.equal(r.status, Object.keys(body).length === 1 ? 403 : 400, JSON.stringify(r.json));
    }
    const r = await borrar(s.A.token, { password: `${claveAleatoria()}y` });
    assert.equal(r.error, 'INVALID_CREDENTIALS');
    const vivo = await http('GET', `${base(s.A)}/aves`, { token: s.A.token });
    assert.equal(vivo.status, 200);
    // GET /aves solo lista las ACTIVAS: DEL-2 se vendio en la preparacion (VENDIDA), asi que quedan 1 activa y 1 vendida.
    assert.equal(vivo.data.aves.length, 1, 'A conserva su ave activa');
    const vendidas = await http('GET', `${base(s.A)}/aves?estado=VENDIDA`, { token: s.A.token });
    assert.equal(vendidas.status, 200);
    assert.equal(vendidas.data.aves.length, 1, 'A conserva su ave vendida');
});

prueba(G, 'debe ignorar un userId ajeno en el cuerpo y borrar solo la cuenta del token', async () => {
    const ajeno = (await http('GET', '/api/v1/criaderos', { token: ctx.B.token })).status;
    assert.equal(ajeno, 200);
    // Contrasena de B + userId de B en el cuerpo, pero con el token de A: es credencial incorrecta para A.
    const r = await borrar(s.A.token, { password: ctx.B.password, userId: ctx.B.userId });
    assert.equal(r.status, 403, JSON.stringify(r.json));
    assert.equal((await http('GET', '/api/v1/criaderos', { token: ctx.B.token })).status, 200, 'B sigue viva');
});

prueba(G, 'debe eliminar la cuenta con la contrasena correcta (200)', async () => {
    const r = await borrar(s.A.token, { password: s.A.password, userId: ctx.B.userId });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.data.eliminada, true);
    assert.deepEqual(r.data.criaderoIds, [s.A.criaderoId]);
    if (s.r2) assert.ok(r.data.fotosEliminadas >= 1, 'borro la foto de R2');
});

prueba(G, 'debe invalidar el token viejo de A (401) y rechazar un nuevo login (INVALID_CREDENTIALS)', async () => {
    for (const ruta of ['/api/v1/criaderos', `${base(s.A)}/aves`]) {
        assert.equal((await http('GET', ruta, { token: s.A.token })).status, 401, ruta);
    }
    assert.equal((await enlace(s.A, s.claveA)).status, 401, 'fotos/enlaces');
    const l = await http('POST', '/api/v1/auth/login', { body: { email: s.A.email, password: s.A.password } });
    assert.ok([400, 401, 403].includes(l.status), JSON.stringify(l.json));
    assert.equal(l.error, 'INVALID_CREDENTIALS');
});

prueba(G, 'debe dejar intactos los datos de B y su foto descargable', async () => {
    assert.deepEqual(await instantanea(ctx.B), s.antesB);
    const e = await enlace(ctx.B, s.claveB);
    if (e.error === 'CONFIGURATION_ERROR') return console.log('      OMITIDO (no probado): sin secretos de R2');
    assert.equal(e.status, 200, JSON.stringify(e.json));
    const d = await fetch(e.data.enlaces[0].url);
    assert.equal(d.status, 200);
    assert.equal((await d.arrayBuffer()).byteLength, 2048);
});

prueba(G, 'debe haber borrado el objeto de R2 de A (OMITIDO si faltan los secretos)', async () => {
    if (!s.r2) return console.log('      OMITIDO (no probado): sin secretos de R2');
    const d = await fetch(s.urlA);
    assert.notEqual(d.status, 200, 'la foto de A no debe seguir descargandose');
    assert.ok([403, 404].includes(d.status), `estado inesperado ${d.status}`);
    await d.arrayBuffer().catch(() => null);
});

prueba(G, 'debe responder 401 al reintentar el borrado', async () => {
    const r = await borrar(s.A.token, { password: s.A.password });
    assert.equal(r.status, 401, JSON.stringify(r.json));
});

prueba(G, 'debe limitar los intentos: el sexto con contrasena incorrecta da 429 RATE_LIMITED', async () => {
    const C = await registrar('datos-limite', `datos-${sufijo}-limite@${DOMINIO}`, claveAleatoria());
    s.C = C;
    const mala = `${claveAleatoria()}z`;
    for (let i = 1; i <= 5; i++) {
        assert.equal((await borrar(C.token, { password: mala })).status, 403, `intento ${i}`);
    }
    const r = await borrar(C.token, { password: mala });
    assert.equal(r.status, 429, JSON.stringify(r.json));
    assert.equal(r.error, 'RATE_LIMITED');
    // Con el limite agotado ni la contrasena correcta pasa (y C no se borra).
    assert.equal((await borrar(C.token, { password: C.password })).status, 429);
});
