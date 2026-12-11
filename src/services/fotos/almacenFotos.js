import {
    segmentoEliminado
} from '../cuenta/cuentaEliminada';


const CONSERVAR_BORRADOR_MS = 30 * 24 * 60 * 60 * 1000;


/** Momento de creacion guardado en el propio fotoId (UUID v7). */
const fechaDeId = fotoId =>
    parseInt(String(fotoId).replace(/-/g, '').slice(0, 12), 16) || 0;


/**
 * Archivos de fotos del telefono y cola persistente de subidas, separados por
 * cuenta y criadero:
 *
 *   micriadero/fotos/<cuenta>/<criadero>/propias/<fotoId>.jpg    tomadas aqui
 *   micriadero/fotos/<cuenta>/<criadero>/descargas/<fotoId>.jpg  cache
 *   micriadero/fotos/<cuenta>/<criadero>/pendientes.json         cola
 *
 * Una foto sin subir solo existe en propias/ y nunca se borra. Solo se borran
 * de propias/ las ya confirmadas (lista `subidas`) y los borradores de un
 * guardado que no llego a completarse en un arranque anterior.
 */

export function crearTurnos() {

    const colas = new Map();

    return (clave, tarea) => {

        const anterior = colas.get(clave) || Promise.resolve();

        const siguiente = anterior.then(() => tarea());

        const fin = siguiente.then(
            () => undefined,
            () => undefined
        );

        colas.set(clave, fin);

        fin.then(() => {

            if (colas.get(clave) === fin) {

                colas.delete(clave);

            }

        });

        return siguiente;

    };

}


function segmento(valor) {

    return String(valor).replace(/[^a-zA-Z0-9_-]/g, '_');

}


export function crearAlmacen(fs, instancia) {

    const memoria = new Map();

    const turno = crearTurnos();

    const base = () => `${fs.documentDirectory}micriadero/fotos/`;

    const directorio = (sub, criaderoId) =>
        `${base()}${segmento(sub)}/${segmento(criaderoId)}/`;

    const propia = (dir, fotoId) => `${dir}propias/${fotoId}.jpg`;

    const descargada = (dir, fotoId) => `${dir}descargas/${fotoId}.jpg`;


    async function existe(ruta) {

        try {

            const info = await fs.getInfoAsync(ruta);

            return !!info.exists && info.size !== 0;

        }
        catch (error) {

            return false;

        }

    }


    async function borrar(ruta) {

        try {

            await fs.deleteAsync(ruta, { idempotent: true });

        }
        catch (error) {

            console.warn('No fue posible borrar un archivo de fotos.');

        }

    }


    /**
     * Cuenta eliminada en el servidor (cuentaEliminada.js): toda escritura bajo
     * su carpeta es no-op, para no recrear archivos tras la limpieza.
     */
    function deCuentaEliminada(ruta) {

        const raiz = base();

        return (
            typeof ruta === 'string' &&
            ruta.startsWith(raiz) &&
            segmentoEliminado(ruta.slice(raiz.length).split('/')[0])
        );

    }


    async function copiar(origen, destino) {

        if (deCuentaEliminada(destino)) {

            return;

        }

        await fs.makeDirectoryAsync(
            destino.slice(0, destino.lastIndexOf('/') + 1),
            { intermediates: true }
        );

        await fs.copyAsync({ from: origen, to: destino });

    }


    async function listar(ruta) {

        try {

            return await fs.readDirectoryAsync(ruta);

        }
        catch (error) {

            return [];

        }

    }


    async function leerJson(ruta) {

        try {

            const datos = JSON.parse(await fs.readAsStringAsync(ruta));

            return Array.isArray(datos?.entradas) ? datos : null;

        }
        catch (error) {

            return null;

        }

    }


    async function escribir(dir, cola) {

        if (deCuentaEliminada(dir)) {

            return;

        }

        const destino = `${dir}pendientes.json`;

        await fs.makeDirectoryAsync(dir, { intermediates: true });

        await fs.writeAsStringAsync(`${destino}.tmp`, JSON.stringify(cola));

        await fs.deleteAsync(destino, { idempotent: true });

        await fs.moveAsync({ from: `${destino}.tmp`, to: destino });

    }


    async function purgar(dir, cola) {

        for (const fotoId of cola.subidas) {

            await borrar(propia(dir, fotoId));

        }

        cola.subidas = [];

    }


    async function cargar(dir) {

        if (deCuentaEliminada(dir)) {

            // Sin leer ni guardar en memoria: la carpeta ya no existe.
            memoria.delete(dir);

            return { entradas: [], subidas: [] };

        }

        if (memoria.has(dir)) {

            return memoria.get(dir);

        }

        const destino = `${dir}pendientes.json`;

        const principal = await leerJson(destino);

        const respaldo = principal
            ? null
            : await leerJson(`${destino}.tmp`);

        const leida = principal || respaldo;

        if (!principal && await existe(destino)) {

            // Cola ilegible: se aparta sin tocar ningun archivo de fotos.
            await fs.moveAsync({
                from: destino,
                to: `${destino}.${Date.now()}.corrupta`
            });

        }

        if (respaldo) {

            // El .tmp es la unica copia buena: se asienta antes de que la
            // siguiente escritura lo sobrescriba.
            await fs.moveAsync({ from: `${destino}.tmp`, to: destino });

        }

        const cola = {
            entradas: leida?.entradas || [],
            subidas: leida?.subidas || []
        };

        if (leida) {

            // Un borrador de otro arranque puede ser de un guardado que si llego
            // al servidor: su archivo se conserva un tiempo, no se borra ya.
            const viejos = cola.entradas.filter(
                e =>
                    e.estado === 'borrador' &&
                    e.instancia !== instancia &&
                    Date.now() - fechaDeId(e.fotoId) > CONSERVAR_BORRADOR_MS
            );

            for (const entrada of viejos) {

                await borrar(propia(dir, entrada.fotoId));

            }

            const habia = viejos.length + cola.subidas.length;

            cola.entradas = cola.entradas.filter(e => !viejos.includes(e));

            await purgar(dir, cola);

            if (habia) {

                await escribir(dir, cola);

            }

        }

        memoria.set(dir, cola);

        return cola;

    }


    /** Copia de la cola actual. */
    function leer(dir) {

        return turno(
            dir,
            async () => JSON.parse(JSON.stringify(await cargar(dir)))
        );

    }


    /** Modifica la cola y la persiste; si no se puede guardar, no cambia. */
    function cambiar(dir, mutar) {

        return turno(
            dir,
            async () => {

                const copia = JSON.parse(JSON.stringify(await cargar(dir)));

                const resultado = await mutar(copia);

                if (deCuentaEliminada(dir)) {

                    // Cuenta eliminada durante la mutacion: no se persiste ni
                    // se guarda en memoria.
                    memoria.delete(dir);

                    return resultado;

                }

                await escribir(dir, copia);

                memoria.set(dir, copia);

                return resultado;

            }
        );

    }


    /** Borra lo descargado y lo ya subido de una cuenta; nunca lo pendiente. */
    async function limpiarCuenta(sub) {

        const raiz = `${base()}${segmento(sub)}/`;

        for (const criadero of await listar(raiz)) {

            const dir = `${raiz}${criadero.replace(/\/$/, '')}/`;

            await borrar(`${dir}descargas/`);

            await cambiar(dir, cola => purgar(dir, cola));

        }

    }


    async function limpiarOtrasCuentas(sub) {

        for (const nombre of await listar(base())) {

            const cuenta = nombre.replace(/\/$/, '');

            if (cuenta !== segmento(sub)) {

                await limpiarCuenta(cuenta);

            }

        }

    }


    return {
        directorio,
        propia,
        descargada,
        existe,
        borrar,
        copiar,
        leer,
        cambiar,
        limpiarCuenta,
        limpiarOtrasCuentas
    };

}
