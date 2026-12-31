// Version 1.0.4 contra el Worker de pruebas: criadero con campos opcionales, detalle del criadero (ficha PDF)
// y foto inicial en la linea de tiempo. Va despues de 20-fotos (reutiliza su ave FOTO-1).
import { prueba, assert } from '../lib/arnes.mjs';
import { ctx } from '../lib/contexto.mjs';
import { http } from '../lib/http.mjs';

const G = 'version-104';
const RUTA = '/api/v1/criaderos';

prueba(G, 'debe crear un criadero solo con nombre y pais, y leer su detalle con el correo de la cuenta', async () => {
    const alta = await http('POST', RUTA, { token: ctx.A.token, body: { nombre: 'Minimo', pais: 'Ecuador' } });
    assert.equal(alta.status, 201, JSON.stringify(alta.json));
    const r = await http('GET', `${RUTA}/${alta.data.id}`, { token: ctx.A.token });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(r.data.criadero, {
        id: alta.data.id, nombre: 'Minimo', pais: 'Ecuador', provincia: null, ciudad: null, telefono: null,
        correoCuenta: ctx.A.email
    });
});

prueba(G, 'debe guardar el telefono E.164 tal cual y seguir exigiendo nombre y pais', async () => {
    const alta = await http('POST', RUTA, { token: ctx.A.token, body: { nombre: 'Con telefono', pais: 'Ecuador', telefono: '+593987654321' } });
    assert.equal(alta.status, 201, JSON.stringify(alta.json));
    const r = await http('GET', `${RUTA}/${alta.data.id}`, { token: ctx.A.token });
    assert.equal(r.data.criadero.telefono, '+593987654321');
    for (const body of [{ nombre: 'Sin pais' }, { pais: 'Ecuador' }]) {
        const e = await http('POST', RUTA, { token: ctx.A.token, body });
        assert.equal(e.status, 400);
        assert.equal(e.error, 'VALIDATION_ERROR');
    }
});

prueba(G, 'debe negar el detalle de un criadero ajeno, inexistente o sin sesion', async () => {
    for (const id of [ctx.B.criaderoId, '00000000-0000-7000-8000-000000000000']) {
        const r = await http('GET', `${RUTA}/${id}`, { token: ctx.A.token });
        assert.equal(r.status, 403);
        assert.equal(r.error, 'FORBIDDEN');
        assert.ok(!JSON.stringify(r.json).includes('@'));
    }
    assert.equal((await http('GET', `${RUTA}/${ctx.A.criaderoId}`)).status, 401);
});

prueba(G, 'debe mostrar la foto inicial como primera evolucion en la linea de tiempo', async () => {
    const lista = await http('GET', `${RUTA}/${ctx.A.criaderoId}/aves?estado=ACTIVA`, { token: ctx.A.token });
    const ave = lista.data.aves.find(a => a.codigo === 'FOTO-1');
    assert.ok(ave, 'falta el ave FOTO-1 de 20-fotos');
    await ctx.clientes.sesion.guardarSesion({ accessToken: ctx.A.token, expiresIn: 3600 });
    await ctx.clientes.sesion.guardarCriadero(ctx.A.criaderoId);
    const evoluciones = (await ctx.clientes.ciclo.obtenerCicloVidaAve(ave.id)).filter(e => e.tipo === 'EVOLUCION');
    const primera = evoluciones[evoluciones.length - 1];
    assert.equal(primera.titulo, 'Registro inicial');
    assert.ok(primera.fotoUri, 'sin foto inicial');
});
