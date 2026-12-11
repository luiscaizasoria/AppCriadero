/**
 * Fotos en modo API (documents/specs/fotos-r2.md): borradores, cola
 * persistente de subidas y traduccion de claves a rutas file://. Sin modulos
 * nativos: ImageService.js inyecta archivos, sesion, HTTP y avisos.
 *
 * Entrada de la cola:
 *   { fotoId, estado: borrador|pendiente|rechazada, aveId, evolucionIds,
 *     fotoAnterior ('' = sin foto), intentos, proximoIntento, noAntes,
 *     enviada, porVerificar, motivo, mensaje, avisado, reparacion, instancia }
 *
 * El orden de la lista es el orden de subida de cada ave. Un cerrojo por ave
 * impide que una subida y un guardado de esa ave se crucen.
 */

import {
    crearAlmacen,
    crearTurnos
} from './almacenFotos';

import {
    crearDescargas
} from './descargasFotos';

import {
    cuentaEliminada
} from '../cuenta/cuentaEliminada';


export const ESPERA_LECTURA_MS = 8000;

const SEGUNDO = 1000;

const HORA = 3600 * SEGUNDO;


export function uuidV7(milisegundos) {

    const bytes = new Uint8Array(16);

    if (globalThis.crypto?.getRandomValues) {

        globalThis.crypto.getRandomValues(bytes);

    }
    else {

        for (let i = 0; i < 16; i += 1) {

            bytes[i] = Math.floor(Math.random() * 256);

        }

    }

    let resto = milisegundos;

    for (let i = 5; i >= 0; i -= 1) {

        bytes[i] = resto % 256;

        resto = Math.floor(resto / 256);

    }

    bytes[6] = (bytes[6] & 0x0f) | 0x70;

    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    const hex = Array.from(
        bytes,
        b => b.toString(16).padStart(2, '0')
    ).join('');

    return [
        hex.slice(0, 8),
        hex.slice(8, 12),
        hex.slice(12, 16),
        hex.slice(16, 20),
        hex.slice(20)
    ].join('-');

}


const claveDe = (contexto, fotoId) =>
    `criaderos/${contexto.criaderoId}/fotos/${fotoId}.jpg`;


/** fotoId si el valor es una clave del criadero; si no (ruta antigua), null. */
function idDeClave(contexto, valor) {

    const prefijo = `criaderos/${contexto.criaderoId}/fotos/`;

    if (typeof valor !== 'string' || !valor.startsWith(prefijo)) {

        return null;

    }

    const resto = valor.slice(prefijo.length);

    return /^[0-9a-zA-Z-]+\.jpg$/.test(resto)
        ? resto.slice(0, -4)
        : null;

}


/** Entradas del ave que forman la cadena de reemplazos de su foto. */
const cadenaDe = (entradas, aveId) => entradas.filter(
    e => e.aveId === aveId && !e.reparacion
);


/**
 * Si la fila del servidor sigue en un punto de la cadena local, se muestra la
 * foto mas nueva del telefono; si otro dispositivo la cambio, manda el servidor.
 */
function claveEfectiva(contexto, cadena, valor) {

    // Una rechazada por el servidor se sigue viendo en este telefono.
    const vigentes = cadena.filter(
        e => e.estado === 'pendiente' || e.motivo === 'VALIDATION_ERROR'
    );

    if (!vigentes.length) {

        return valor;

    }

    const actual = idDeClave(contexto, valor) ? valor : '';

    const enCadena = vigentes.some(
        e => e.fotoAnterior === actual || claveDe(contexto, e.fotoId) === actual
    );

    return enCadena
        ? claveDe(contexto, vigentes[vigentes.length - 1].fotoId)
        : valor;

}


export function crearMotorFotos({
    fs,
    sesion,
    subDeToken,
    api,
    avisar,
    ahora = () => Date.now()
}) {

    const instancia = uuidV7(ahora());

    const almacen = crearAlmacen(fs, instancia);

    const enAve = crearTurnos();

    const pausas = new Map();

    const pasadas = new Set();

    let cuentaRevisada = null;

    let sesionAtendida = null;


    function vigente(contexto) {

        const estado = sesion.obtenerEstado();

        return (
            !!estado.token &&
            !cuentaEliminada(contexto.sub) &&
            estado.criaderoId === contexto.criaderoId &&
            subDeToken(estado.token) === contexto.sub
        );

    }


    const descargas = crearDescargas({
        fs,
        pedirEnlaces: api.pedirEnlaces,
        vigente,
        ahora
    });


    function revisarCuenta(sub) {

        if (cuentaRevisada?.sub !== sub) {

            cuentaRevisada = {
                sub,
                lista: almacen.limpiarOtrasCuentas(sub).catch(
                    () => console.warn('No fue posible limpiar fotos de otra cuenta.')
                )
            };

        }

        return cuentaRevisada.lista;

    }


    async function obtenerContexto() {

        const sub = subDeToken(await sesion.obtenerToken());

        const criaderoId = await sesion.obtenerCriaderoId();

        if (!sub || !criaderoId || cuentaEliminada(sub)) {

            return null;

        }

        await revisarCuenta(sub);

        return {
            sub,
            criaderoId,
            dir: almacen.directorio(sub, criaderoId)
        };

    }


    const turnoAve = (contexto, aveId, tarea) =>
        enAve(`${contexto.dir}${aveId}`, tarea);


    // ------------------------------------------------------------------
    // Guardado
    // ------------------------------------------------------------------

    async function crearBorrador(uri) {

        const contexto = await obtenerContexto();

        if (!contexto) {

            throw new Error('CRIADERO_NO_SELECCIONADO');

        }

        const fotoId = uuidV7(ahora());

        const destino = almacen.propia(contexto.dir, fotoId);

        await almacen.copiar(uri, destino);

        await almacen.cambiar(
            contexto.dir,
            cola => {

                cola.entradas.push({
                    fotoId,
                    estado: 'borrador',
                    aveId: null,
                    evolucionIds: [],
                    fotoAnterior: '',
                    intentos: 0,
                    proximoIntento: 0,
                    noAntes: 0,
                    enviada: false,
                    porVerificar: [],
                    instancia,
                    fecha: new Date(ahora()).toISOString()
                });

            }
        );

        return destino;

    }


    async function buscarBorrador(contexto, fotoUri) {

        if (!fotoUri) {

            return null;

        }

        const cola = await almacen.leer(contexto.dir);

        return cola.entradas.find(
            e =>
                e.estado === 'borrador' &&
                almacen.propia(contexto.dir, e.fotoId) === fotoUri
        )?.fotoId || null;

    }


    /** Asocia el borrador y la evolucion nueva con las subidas del ave. */
    async function anotar(contexto, aveId, data, borradorId) {

        await almacen.cambiar(
            contexto.dir,
            cola => {

                const cadena = cadenaDe(cola.entradas, aveId)
                    .filter(e => e.estado === 'pendiente');

                const actual = data.fotoActual || '';

                // Hasta `reflejada` el servidor ya tiene la foto confirmada.
                const reflejada = cadena.findIndex(
                    e => claveDe(contexto, e.fotoId) === actual
                );

                if (data.evolucionId) {

                    for (const entrada of cadena.slice(reflejada + 1)) {

                        entrada.evolucionIds.push(data.evolucionId);

                        if (entrada.enviada) {

                            entrada.porVerificar.push(data.evolucionId);

                        }

                    }

                }

                if (!borradorId) {

                    return;

                }

                const indice = cola.entradas.findIndex(
                    e => e.fotoId === borradorId
                );

                if (indice < 0) {

                    return;

                }

                const [nueva] = cola.entradas.splice(indice, 1);

                const encadena =
                    cadena.length > 0 &&
                    (
                        reflejada >= 0 ||
                        cadena.some(e => e.fotoAnterior === actual)
                    );

                nueva.estado = 'pendiente';

                nueva.aveId = aveId;

                nueva.fotoAnterior = encadena
                    ? claveDe(contexto, cadena[cadena.length - 1].fotoId)
                    : actual;

                nueva.evolucionIds = data.evolucionId
                    ? [data.evolucionId]
                    : [];

                cola.entradas.push(nueva);

            }
        );

    }


    async function guardarConFoto({
        aveId,
        fotoUri,
        enviar
    }) {

        let contexto = null;

        let borradorId = null;

        try {

            contexto = await obtenerContexto();

            if (contexto) {

                borradorId = await buscarBorrador(contexto, fotoUri);

            }

        }
        catch (error) {

            console.warn('No fue posible leer la cola de fotos.');

        }

        if (!contexto) {

            return enviar(false);

        }

        let id = aveId;

        const guardar = async () => {

            const data = await enviar(!!borradorId);

            id = id || data?.ave?.id;

            try {

                await anotar(contexto, id, data || {}, borradorId);

            }
            catch (error) {

                console.warn('No fue posible anotar la foto pendiente.');

            }

            return data;

        };

        // Espera a la subida en curso del ave antes de guardar.
        const data = aveId
            ? await turnoAve(contexto, aveId, guardar)
            : await guardar();

        const subida = subirTrasGuardar(contexto, id, borradorId).catch(
            () => console.warn('La foto queda pendiente de subir.')
        );

        // Con foto nueva no se devuelve hasta que la subida termina o falla.
        if (borradorId) {

            await subida;

        }

        return data;

    }


    async function subirTrasGuardar(contexto, aveId, borradorId) {

        const opciones = { forzar: true, avisado: false };

        await procesarAve(contexto, aveId, opciones);

        if (!borradorId || opciones.avisado) {

            return;

        }

        const cola = await almacen.leer(contexto.dir);

        const pendientes = cola.entradas.filter(
            e => e.estado === 'pendiente' && e.aveId === aveId
        );

        // La nueva espera detras de otra que un tope ya rechazo.
        if (
            pendientes[0]?.motivo &&
            pendientes.some(e => e.fotoId === borradorId)
        ) {

            avisar(pendientes[0].motivo, pendientes[0].mensaje);

        }

    }


    // ------------------------------------------------------------------
    // Subida
    // ------------------------------------------------------------------

    const modificar = (contexto, fotoId, mutar) => almacen.cambiar(
        contexto.dir,
        cola => {

            const entrada = cola.entradas.find(e => e.fotoId === fotoId);

            if (entrada) {

                mutar(entrada, cola);

            }

        }
    );


    async function rechazar(contexto, fotoId, motivo) {

        await modificar(
            contexto,
            fotoId,
            (entrada, cola) => {

                entrada.estado = 'rechazada';

                entrada.motivo = motivo;

                const clave = claveDe(contexto, fotoId);

                for (const otra of cola.entradas) {

                    if (
                        otra.aveId === entrada.aveId &&
                        otra.fotoAnterior === clave
                    ) {

                        otra.fotoAnterior = entrada.fotoAnterior;

                    }

                }

            }
        );

    }


    async function completar(contexto, fotoId) {

        try {

            // Si la sesion se cerro durante la subida no se rehace la cache.
            if (vigente(contexto)) {

                await almacen.copiar(
                    almacen.propia(contexto.dir, fotoId),
                    almacen.descargada(contexto.dir, fotoId)
                );

            }

        }
        catch (error) {

            console.warn('No fue posible copiar la foto subida a la caché.');

        }

        // El original se borra en el siguiente arranque o al cerrar sesion:
        // alguna pantalla puede estar mostrandolo todavia.
        await almacen.cambiar(
            contexto.dir,
            cola => {

                cola.entradas = cola.entradas.filter(e => e.fotoId !== fotoId);

                cola.subidas.push(fotoId);

            }
        );

    }


    /**
     * El servidor no vincula evoluciones nuevas al reintentar una foto ya
     * confirmada: se comprueban y, si alguna quedo atras, se sube otra vez la
     * misma imagen con un id nuevo solo para ellas.
     */
    async function verificarEvoluciones(contexto, entrada) {

        const filas = await api.listarEvolucion(
            contexto.criaderoId,
            entrada.aveId
        );

        const clave = claveDe(contexto, entrada.fotoId);

        const faltan = entrada.porVerificar.filter(
            id => {

                const fila = filas.find(f => f.id === id);

                const valor = fila?.fotoUri || '';

                return !!fila && valor !== clave && valor === entrada.fotoAnterior;

            }
        );

        if (!faltan.length) {

            return;

        }

        await almacen.cambiar(
            contexto.dir,
            async cola => {

                const grupos = new Map();

                for (const id of faltan) {

                    const origen = [...cola.entradas].reverse().find(
                        e =>
                            e.estado === 'pendiente' &&
                            e.evolucionIds.includes(id)
                    );

                    if (origen) {

                        grupos.set(
                            origen.fotoId,
                            [...(grupos.get(origen.fotoId) || []), id]
                        );

                    }

                }

                for (const e of cola.entradas) {

                    if (e.fotoId !== entrada.fotoId) {

                        e.evolucionIds = e.evolucionIds.filter(
                            id => !faltan.includes(id)
                        );

                    }

                }

                for (const [origenId, ids] of grupos) {

                    const fotoId = uuidV7(ahora());

                    await almacen.copiar(
                        almacen.propia(contexto.dir, origenId),
                        almacen.propia(contexto.dir, fotoId)
                    );

                    cola.entradas.splice(
                        cola.entradas.findIndex(e => e.fotoId === origenId) + 1,
                        0,
                        {
                            fotoId,
                            estado: 'pendiente',
                            aveId: entrada.aveId,
                            evolucionIds: ids,
                            fotoAnterior: entrada.fotoAnterior,
                            intentos: 0,
                            proximoIntento: 0,
                            noAntes: 0,
                            enviada: false,
                            porVerificar: [],
                            reparacion: true,
                            instancia,
                            fecha: new Date(ahora()).toISOString()
                        }
                    );

                }

            }
        );

    }


    /** Devuelve true si se puede seguir con la siguiente foto. */
    async function tratarFallo(contexto, entrada, error, opciones) {

        const tipo = api.tipoDeError(error);

        if (tipo === 'sesion') {

            return false;

        }

        if (tipo === 'rechazo') {

            await rechazar(contexto, entrada.fotoId, error.code);

            if (error.code === 'VALIDATION_ERROR') {

                avisar(error.code);

                opciones.avisado = true;

            }

            return true;

        }

        const tope = tipo === 'tope';

        const intentos = entrada.intentos + 1;

        const noAntes = error.retryAfter
            ? ahora() + error.retryAfter * SEGUNDO
            : 0;

        const proximoIntento = noAntes || ahora() + Math.min(
            (tope ? HORA : 30 * SEGUNDO) * (2 ** (intentos - 1)),
            tope ? 24 * HORA : HORA
        );

        const avisa = tope && entrada.avisado !== error.code;

        // El del cuerpo: `error.message` trae un generico si el servidor no envia.
        const mensaje = tope ? error.data?.message || null : null;

        await modificar(
            contexto,
            entrada.fotoId,
            actual => {

                actual.intentos = intentos;

                actual.proximoIntento = proximoIntento;

                actual.noAntes = noAntes;

                actual.motivo = tope ? error.code : null;

                actual.mensaje = mensaje;

                actual.avisado = tope ? error.code : actual.avisado;

            }
        );

        // Un tope o la red afectan a todas: no se insiste con las demas.
        pausas.set(contexto.dir, tope ? proximoIntento : 0);

        opciones.detener = true;

        if (avisa) {

            avisar(error.code, mensaje);

            opciones.avisado = true;

        }

        return false;

    }


    async function subirEntrada(contexto, entrada, opciones) {

        const uri = almacen.propia(contexto.dir, entrada.fotoId);

        if (!await almacen.existe(uri)) {

            await rechazar(contexto, entrada.fotoId, 'SIN_ARCHIVO');

            return true;

        }

        await modificar(
            contexto,
            entrada.fotoId,
            actual => {

                actual.enviada = true;

            }
        );

        let respuesta;

        try {

            respuesta = await api.subirFoto({
                sub: contexto.sub,
                criaderoId: contexto.criaderoId,
                fotoId: entrada.fotoId,
                aveId: entrada.aveId,
                evolucionIds: entrada.evolucionIds,
                fotoAnterior: entrada.fotoAnterior,
                uri
            });

            if (entrada.porVerificar.length) {

                await verificarEvoluciones(contexto, entrada);

            }

        }
        catch (error) {

            return tratarFallo(contexto, entrada, error, opciones);

        }

        if (respuesta.vinculada) {

            await completar(contexto, entrada.fotoId);

        }
        else {

            await rechazar(contexto, entrada.fotoId, 'SUPERADA');

        }

        return true;

    }


    /**
     * Un turno del ave por cada entrada: un guardado que llegue entretanto solo
     * espera a la subida en curso, no a toda la cola.
     */
    async function procesarAve(contexto, aveId, opciones) {

        for (;;) {

            const seguir = await turnoAve(
                contexto,
                aveId,
                async () => {

                    if (!vigente(contexto)) {

                        return false;

                    }

                    const cola = await almacen.leer(contexto.dir);

                    const entrada = cola.entradas.find(
                        e => e.estado === 'pendiente' && e.aveId === aveId
                    );

                    if (
                        !entrada ||
                        entrada.noAntes > ahora() ||
                        (!opciones.forzar && entrada.proximoIntento > ahora())
                    ) {

                        return false;

                    }

                    return subirEntrada(contexto, entrada, opciones);

                }
            );

            if (!seguir) {

                return;

            }

        }

    }


    /** Reintento en segundo plano de todo lo pendiente del criadero. */
    async function procesarPendientes(contexto, { forzar = false } = {}) {

        if (pasadas.has(contexto.dir)) {

            return;

        }

        if (!forzar && pausas.get(contexto.dir) > ahora()) {

            return;

        }

        pasadas.add(contexto.dir);

        try {

            const cola = await almacen.leer(contexto.dir);

            const aves = new Set(
                cola.entradas
                    .filter(e => e.estado === 'pendiente')
                    .map(e => e.aveId)
            );

            for (const aveId of aves) {

                const opciones = { forzar };

                await procesarAve(contexto, aveId, opciones);

                if (opciones.detener) {

                    break;

                }

            }

        }
        catch (error) {

            console.warn('No fue posible reintentar las fotos pendientes.');

        }
        finally {

            pasadas.delete(contexto.dir);

        }

    }


    // ------------------------------------------------------------------
    // Lectura
    // ------------------------------------------------------------------

    async function resolverRutas(contexto, claves, descargar, limite) {

        const rutas = new Map();

        const faltan = [];

        await Promise.all(
            [...new Set(claves)].map(
                async clave => {

                    const fotoId = idDeClave(contexto, clave);

                    const cache = almacen.descargada(contexto.dir, fotoId);

                    const propia = almacen.propia(contexto.dir, fotoId);

                    if (await almacen.existe(cache)) {

                        rutas.set(clave, cache);

                    }
                    else if (await almacen.existe(propia)) {

                        rutas.set(clave, propia);

                    }
                    else {

                        faltan.push({ clave, destino: cache });

                    }

                }
            )
        );

        if (!descargar || !faltan.length) {

            return rutas;

        }

        const promesas = descargas.pedir(contexto, faltan).map(
            (promesa, indice) => promesa.then(
                ruta => {

                    if (ruta) {

                        rutas.set(faltan[indice].clave, ruta);

                    }

                }
            )
        );

        let temporizador;

        await Promise.race([
            Promise.all(promesas),
            new Promise(
                resolver => {

                    temporizador = setTimeout(
                        resolver,
                        Math.max(0, limite - ahora())
                    );

                }
            )
        ]);

        clearTimeout(temporizador);

        // Copia: lo que llegue despues se vera en la siguiente lectura.
        return new Map(rutas);

    }


    async function aplicarPendientes(filas, {
        campo = 'foto_uri',
        aveId = null,
        evolucionId = null
    } = {}) {

        const contexto = await obtenerContexto();

        if (!contexto) {

            return filas;

        }

        const { entradas } = await almacen.leer(contexto.dir);

        return filas.map(
            fila => {

                if (!(campo in fila)) {

                    return fila;

                }

                const cadena = evolucionId
                    ? entradas.filter(
                        e => e.evolucionIds.includes(evolucionId(fila))
                    )
                    : cadenaDe(entradas, aveId(fila));

                return {
                    ...fila,
                    [campo]: claveEfectiva(contexto, cadena, fila[campo])
                };

            }
        );

    }


    /** `aveId: null` si las filas ya traen la clave definitiva. */
    async function traducirFilas(filas, {
        campo = 'foto_uri',
        aveId = fila => fila.id,
        descargar = true
    } = {}) {

        const limite = ahora() + ESPERA_LECTURA_MS;

        const contexto = await obtenerContexto();

        const efectivas = contexto && aveId
            ? await aplicarPendientes(filas, { campo, aveId })
            : filas;

        const claves = efectivas.map(
            fila => contexto && idDeClave(contexto, fila[campo])
                ? fila[campo]
                : null
        );

        const rutas = contexto
            ? await resolverRutas(
                contexto,
                claves.filter(Boolean),
                descargar,
                limite
            )
            : new Map();

        if (contexto && descargar) {

            procesarPendientes(contexto);

        }

        return efectivas.map(
            (fila, indice) => campo in fila
                ? { ...fila, [campo]: rutas.get(claves[indice]) || null }
                : fila
        );

    }


    // ------------------------------------------------------------------
    // Sesion
    // ------------------------------------------------------------------

    async function atenderSesion(estado) {

        const sub = subDeToken(estado.token);

        if (!sub) {

            sesionAtendida = null;

            return;

        }

        await revisarCuenta(sub);

        const marca = `${estado.token}|${estado.criaderoId}`;

        if (!estado.criaderoId || marca === sesionAtendida) {

            return;

        }

        sesionAtendida = marca;

        const contexto = await obtenerContexto();

        if (contexto) {

            await procesarPendientes(contexto, { forzar: true });

        }

    }


    function iniciar() {

        sesion.suscribir(
            estado => {

                atenderSesion(estado).catch(
                    () => console.warn('No fue posible revisar las fotos pendientes.')
                );

            }
        );

        sesion.alCerrarSesionExplicito(
            async ({ token }) => {

                const sub = subDeToken(token);

                cuentaRevisada = null;

                if (sub) {

                    await almacen.limpiarCuenta(sub);

                }

            }
        );

    }


    return {
        iniciar,
        crearBorrador,
        guardarConFoto,
        traducirFilas,
        aplicarPendientes
    };

}
