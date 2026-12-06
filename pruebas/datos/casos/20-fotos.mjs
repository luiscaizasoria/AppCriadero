// FOTOS en R2 contra el Worker de pruebas (HTTP crudo: la subida es binaria).
// Requiere la migracion 0015 y el binding FOTOS. Sin los secretos de R2 la firma da CONFIGURATION_ERROR y se
// marca OMITIDO (no cuenta como probado). Las claves que quedan en el bucket se anotan en
// pruebas/informes/fotos-por-borrar.txt.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { prueba, assert } from '../lib/arnes.mjs';
import { ctx } from '../lib/contexto.mjs';
import { http } from '../lib/http.mjs';
import { urlApi } from '../lib/entorno.mjs';

const G = 'fotos';
const POR_BORRAR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../informes/fotos-por-borrar.txt');
const f = {};

const base = (criaderoId = ctx.A.criaderoId) => `/api/v1/criaderos/${criaderoId}`;
const claveDe = id => `criaderos/${ctx.A.criaderoId}/fotos/${id}.jpg`;

function uuidv7() {
    const b = randomBytes(16);
    b.writeUIntBE(Date.now(), 0, 6);
    b[6] = (b[6] & 0x0f) | 0x70;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = b.toString('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// JPEG minimo bien formado (SOI, SOF0 4x4, SOS, datos, EOI) del tamano pedido.
function jpeg(total = 2048) {
    const cabecera = [0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x04, 0x00, 0x04, 0x01, 0x01, 0x11, 0x00,
        0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00];
    const b = new Uint8Array(total).fill(0x55);
    b.set(cabecera, 0);
    b.set([0xff, 0xd9], total - 2);
    return b;
}

function anotar(clave) {
    fs.mkdirSync(path.dirname(POR_BORRAR), { recursive: true });
    fs.appendFileSync(POR_BORRAR, `${clave}\n`);
}

async function subir(id, { criaderoId = ctx.A.criaderoId, aveId = f.aveId, anterior = '', evolucionId, cuerpo = jpeg() } = {}) {
    const q = new URLSearchParams({ aveId, fotoAnterior: anterior });
    if (evolucionId) q.append('evolucionId', evolucionId);
    const r = await fetch(`${urlApi()}${base(criaderoId)}/fotos/${id}?${q}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ctx.A.token}`, 'Content-Type': 'image/jpeg' },
        body: cuerpo
    });
    const json = await r.json().catch(() => null);
    if (r.status === 200 && json?.data?.vinculada) anotar(json.data.fotoKey);
    return { status: r.status, data: json?.data, error: json?.error };
}

const enlaces = (claves, criaderoId = ctx.A.criaderoId) =>
    http('POST', `${base(criaderoId)}/fotos/enlaces`, { token: ctx.A.token, body: { claves } });

const fotoDelAve = async () => (await http('GET', `${base()}/aves/${f.aveId}`, { token: ctx.A.token })).data.ave.fotoUri;

prueba(G, 'debe crear un ave sin foto aunque se envie una ruta local', async () => {
    const r = await http('POST', `${base()}/aves`, { token: ctx.A.token, body: { codigo: 'FOTO-1', origen: 'COMPRADA', fotoUri: 'file:///local.jpg' } });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.data.ave.fotoUri, null);
    assert.equal(r.data.fotoActual, null);
    f.aveId = r.data.ave.id;
    f.evolucionId = r.data.evolucionId;
    assert.ok(f.evolucionId);
});

prueba(G, 'debe subir un JPEG valido y vincularlo al ave y al registro inicial', async () => {
    const id = uuidv7();
    f.clave1 = claveDe(id);
    const r = await subir(id, { evolucionId: f.evolucionId });
    assert.equal(r.status, 200, JSON.stringify(r));
    assert.deepEqual(r.data, { fotoKey: f.clave1, vinculada: true });
    assert.equal(await fotoDelAve(), f.clave1);
    assert.equal((await subir(id, { evolucionId: f.evolucionId })).status, 200, 'reintento idempotente');
});

prueba(G, 'debe rechazar lo que no es JPEG y mas de 1 MB', async () => {
    for (const cuerpo of [new TextEncoder().encode('esto no es una foto'), jpeg(1048577)]) {
        const r = await subir(uuidv7(), { anterior: f.clave1, cuerpo });
        assert.equal(r.status, 400, JSON.stringify(r));
        assert.equal(r.error, 'VALIDATION_ERROR');
    }
});

prueba(G, 'debe impedir subir o firmar en un criadero ajeno y con un ave ajena', async () => {
    const ajeno = await subir(uuidv7(), { criaderoId: ctx.B.criaderoId, aveId: ctx.sembradoB.aveId });
    assert.equal(ajeno.status, 403);
    assert.equal((await subir(uuidv7(), { aveId: ctx.sembradoB.aveId })).status, 404);
    assert.equal((await enlaces([], ctx.B.criaderoId)).status, 403);
});

prueba(G, 'debe entregar enlaces solo de claves propias (OMITIDO si faltan los secretos de R2)', async () => {
    const r = await enlaces([f.clave1, `criaderos/${ctx.B.criaderoId}/fotos/${uuidv7()}.jpg`]);
    if (r.error === 'CONFIGURATION_ERROR') {
        console.log('      OMITIDO (no probado): faltan los secretos de R2 en el Worker de pruebas');
        return;
    }
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(r.data.enlaces.map(e => e.clave), [f.clave1]);
    const descarga = await fetch(r.data.enlaces[0].url);
    assert.equal(descarga.status, 200);
    assert.equal((await descarga.arrayBuffer()).byteLength, 2048);
});

prueba(G, 'debe conservar la foto usada por el historial y borrar la que nadie usa al reemplazar', async () => {
    const id2 = uuidv7();
    const id3 = uuidv7();
    assert.equal((await subir(id2, { anterior: f.clave1 })).data.vinculada, true);
    assert.equal((await subir(id3, { anterior: claveDe(id2) })).data.vinculada, true);
    assert.equal(await fotoDelAve(), claveDe(id3));
    const r = await enlaces([f.clave1, claveDe(id2), claveDe(id3)]);
    if (r.error === 'CONFIGURATION_ERROR') {
        console.log('      OMITIDO (no probado): el borrado no se puede comprobar sin los secretos de R2');
        return;
    }
    // La 1 sigue en el registro inicial; la 2 ya no la usa nadie.
    assert.deepEqual(r.data.enlaces.map(e => e.clave), [f.clave1, claveDe(id3)]);
});
