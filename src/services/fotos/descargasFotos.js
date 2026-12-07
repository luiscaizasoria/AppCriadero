/**
 * Descarga de las fotos que faltan: enlaces firmados por tandas de 20, como
 * maximo 4 descargas a la vez, sin duplicar una clave en curso, a un archivo
 * .part que se renombra al terminar. Nunca rechaza: sin foto devuelve null.
 */

export const TANDA_ENLACES = 20;

export const MAXIMO_DESCARGAS = 4;

const LIMITE_DESCARGA_MS = 30000;

// Sin secretos en el servidor no tiene sentido pedir enlaces en cada lectura.
const PAUSA_SIN_CONFIGURACION_MS = 5 * 60 * 1000;


export function conLimite(promesa, ms) {

    return new Promise(
        (resolver, rechazar) => {

            const temporizador = setTimeout(
                () => rechazar(new Error('TIEMPO_AGOTADO')),
                ms
            );

            promesa.then(
                valor => {
                    clearTimeout(temporizador);
                    resolver(valor);
                },
                error => {
                    clearTimeout(temporizador);
                    rechazar(error);
                }
            );

        }
    );

}


export function crearDescargas({
    fs,
    pedirEnlaces,
    vigente,
    ahora
}) {

    const enCurso = new Map();

    const espera = [];

    let activas = 0;

    let intento = 0;

    let pausaHasta = 0;


    function avanzar() {

        while (activas < MAXIMO_DESCARGAS && espera.length) {

            const tarea = espera.shift();

            activas += 1;

            tarea().finally(() => {

                activas -= 1;

                avanzar();

            });

        }

    }


    async function bajar(contexto, url, destino) {

        if (!vigente(contexto)) {

            return null;

        }

        intento += 1;

        const parcial = `${destino}.${intento}.part`;

        try {

            await fs.makeDirectoryAsync(
                destino.slice(0, destino.lastIndexOf('/') + 1),
                { intermediates: true }
            );

            const respuesta = await conLimite(
                fs.downloadAsync(url, parcial),
                LIMITE_DESCARGA_MS
            );

            if (respuesta?.status === 200 && vigente(contexto)) {

                await fs.moveAsync({ from: parcial, to: destino });

                return destino;

            }

        }
        catch (error) {

            console.warn('No fue posible descargar una foto.');

        }

        try {

            await fs.deleteAsync(parcial, { idempotent: true });

        }
        catch (error) {

            console.warn('No fue posible borrar una descarga incompleta.');

        }

        return null;

    }


    async function firmarYBajar(contexto, nuevas) {

        for (let i = 0; i < nuevas.length; i += TANDA_ENLACES) {

            const tanda = nuevas.slice(i, i + TANDA_ENLACES);

            let enlaces = null;

            if (vigente(contexto) && ahora() >= pausaHasta) {

                try {

                    enlaces = await pedirEnlaces(
                        contexto.criaderoId,
                        tanda.map(t => t.clave)
                    );

                }
                catch (error) {

                    if (error?.code === 'CONFIGURATION_ERROR') {

                        pausaHasta = ahora() + PAUSA_SIN_CONFIGURACION_MS;

                    }

                }

            }

            if (!enlaces) {

                nuevas.slice(i).forEach(t => t.terminar(null));

                return;

            }

            const urls = new Map(enlaces.map(e => [e.clave, e.url]));

            for (const tarea of tanda) {

                const url = urls.get(tarea.clave);

                if (!url) {

                    tarea.terminar(null);

                    continue;

                }

                espera.push(
                    () => bajar(contexto, url, tarea.destino)
                        .then(tarea.terminar)
                );

            }

            avanzar();

        }

    }


    /** Devuelve una promesa (ruta o null) por cada { clave, destino }. */
    function pedir(contexto, faltantes) {

        const nuevas = [];

        const promesas = faltantes.map(
            ({ clave, destino }) => {

                if (enCurso.has(destino)) {

                    return enCurso.get(destino);

                }

                let terminar;

                const promesa = new Promise(
                    resolver => {

                        terminar = ruta => {

                            enCurso.delete(destino);

                            resolver(ruta);

                        };

                    }
                );

                enCurso.set(destino, promesa);

                nuevas.push({ clave, destino, terminar });

                return promesa;

            }
        );

        if (nuevas.length) {

            firmarYBajar(contexto, nuevas)
                .catch(() => nuevas.forEach(t => t.terminar(null)));

        }

        return promesas;

    }


    return {
        pedir
    };

}
