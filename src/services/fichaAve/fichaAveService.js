/**
 * Ficha de un ave en PDF, generada en el telefono (solo modo API;
 * documents/specs/ficha-ave-pdf.md). Los errores se muestran con
 * mensajeErrorFicha() de fichaAveErrores.js.
 */

import * as FileSystem
    from 'expo-file-system/legacy';

import * as Sharing
    from 'expo-sharing';

import {
    requireOptionalNativeModule
} from 'expo';

import {
    USAR_API
} from '../../config/dataSource';

import {
    obtenerCriaderoId,
    obtenerEstado
} from '../../api/sesion';

import {
    obtenerCriadero
} from '../../api/accesoApi';

import {
    obtenerAvePorIdSinFoto,
    obtenerBajaAve
} from '../../repositories/AveRepository.api';

import {
    obtenerEvolucionesAve
} from '../../repositories/CicloVidaRepository.api';

import {
    obtenerTodasLasAves
} from '../../repositories/GenealogiaRepository.api';

import {
    accionesDeReduccion,
    cargarManipulador,
    esJpeg
} from '../ImageService';

import {
    aplicarPendientes,
    traducirFilas
} from '../fotos/puenteFotos';

import {
    conLimite
} from '../fotos/descargasFotos';

import {
    ESPERA_LECTURA_MS
} from '../fotos/motorFotos';

import {
    borrarFichas,
    rutaFichas
} from '../cuenta/limpiezaCuenta';

import {
    construirFicha,
    nombreArchivoFicha
} from './fichaAveDatos';

import {
    construirHtmlFicha
} from './fichaAveHtml';

import {
    FichaAveError
} from './fichaAveErrores';


const LADO_DESTACADA = 1000;

const LADO_HISTORIAL = 700;

// Fotos en circulo del arbol: el ave, su padre y su madre.
const LADO_ARBOL = 400;

const ESPERA_FOTOS_MS = 30000;

const PAUSA_REINTENTO_MS = 1500;

const INTENTOS_FOTOS = 6;

const ESPERA_PDF_MS = 60000;

const PDF = 'application/pdf';

// A4 en puntos (72 por pulgada).
const ANCHO_A4 = 595;

const ALTO_A4 = 842;


// Se comprueba antes del require: expo-print lanza al evaluarse sin su modulo
// nativo y Metro trata ese fallo como fatal.
function cargarImpresion() {

    try {

        if (!requireOptionalNativeModule('ExpoPrint')) {

            return null;

        }

        return require('expo-print');

    }
    catch (error) {

        return null;

    }

}


/** Para mostrar u ocultar el boton. */
export function puedeGenerarFicha() {

    return USAR_API && !!cargarImpresion();

}


async function borrar(uri) {

    try {

        await FileSystem.deleteAsync(uri, { idempotent: true });

    }
    catch (error) {

        console.warn('No fue posible borrar un archivo temporal de la ficha.');

    }

}


/**
 * Un dato que no es imprescindible: si falla la lectura, la ficha sale sin el y
 * `alFallar` lo anota. Un 401 (sesion caducada o cuenta eliminada) si se propaga,
 * como en el resto de la app: apiFetch ya cerro la sesion.
 */
async function opcional(lectura, alFallar) {

    try {

        return await lectura();

    }
    catch (error) {

        if (error?.status === 401) {

            throw error;

        }

        alFallar();

        return null;

    }

}


/** La foto recien tomada puede seguir en la cola de subida. */
async function conFotoPendiente(fila) {

    return (await aplicarPendientes([fila], { aveId: ave => ave.id }))[0];

}


/** Los datos de un padre son un extra: su codigo ya viene con el ave. */
async function leerPadre(id, alFallar) {

    if (!id) {

        return null;

    }

    return opcional(
        async () => {

            const padre = await obtenerAvePorIdSinFoto(id);

            return padre ? conFotoPendiente(padre) : null;

        },
        alFallar
    );

}


/** Solo la fecha: la causa y el detalle de la baja no van en la ficha. */
async function leerFechaMuerte(ave, alFallar) {

    if (ave?.estado !== 'FALLECIDA') {

        return null;

    }

    const baja = await opcional(() => obtenerBajaAve(ave.id), alFallar);

    return baja?.tipo === 'MUERTE' ? baja.fecha : null;

}


async function leerPadreConMuerte(id, alFallar) {

    const fila = await leerPadre(id, alFallar);

    return { fila, muerte: await leerFechaMuerte(fila, alFallar) };

}


async function leerDatos(aveId) {

    const criaderoId = await obtenerCriaderoId();

    if (!criaderoId) {

        throw new FichaAveError('FICHA_SIN_CRIADERO');

    }

    const leida = await obtenerAvePorIdSinFoto(aveId);

    if (!leida) {

        throw new FichaAveError('FICHA_AVE_NO_ENCONTRADA');

    }

    let datosIncompletos = false;

    const alFallar = () => {

        datosIncompletos = true;

    };

    const [ave, evoluciones, criadero, padre, madre, muerte, aves] = await Promise.all([
        conFotoPendiente(leida),
        obtenerEvolucionesAve(aveId),
        obtenerCriadero(criaderoId),
        leerPadreConMuerte(leida.padre_id, alFallar),
        leerPadreConMuerte(leida.madre_id, alFallar),
        leerFechaMuerte(leida, alFallar),
        opcional(obtenerTodasLasAves, alFallar)
    ]);

    return construirFicha({
        ave,
        evoluciones,
        criadero,
        padre: padre.fila,
        madre: madre.fila,
        aves,
        muertes: {
            ave: muerte,
            padre: padre.muerte,
            madre: madre.muerte
        },
        datosIncompletos
    });

}


/**
 * Clave -> ruta file:// con la cache de fotos de la app. Cada lectura espera
 * como mucho 8 s y la descarga sigue por detras, asi que se vuelve a preguntar
 * mientras no se pase del tope; las que falten se cuentan como omitidas.
 */
async function resolverRutas(claves) {

    const rutas = new Map();

    const fin = Date.now() + ESPERA_FOTOS_MS;

    let faltan = [...claves];

    const leer = async descargar => {

        const filas = await traducirFilas(
            faltan.map(clave => ({ foto_uri: clave })),
            { aveId: null, descargar }
        );

        filas.forEach(
            (fila, indice) => {

                if (fila.foto_uri?.startsWith('file:')) {

                    rutas.set(faltan[indice], fila.foto_uri);

                }

            }
        );

        faltan = faltan.filter(clave => !rutas.has(clave));

    };

    for (let intento = 1; faltan.length; intento += 1) {

        await leer(true);

        if (
            !faltan.length ||
            intento >= INTENTOS_FOTOS ||
            Date.now() + PAUSA_REINTENTO_MS + ESPERA_LECTURA_MS > fin
        ) {

            break;

        }

        await new Promise(
            resolver => setTimeout(resolver, PAUSA_REINTENTO_MS)
        );

    }

    if (faltan.length) {

        // Las que terminaron de bajar despues de la ultima espera.
        await leer(false);

    }

    return rutas;

}


/** JPEG reducido como data URI; null si no se pudo preparar. */
async function prepararImagen(uri, ladoMaximo) {

    if (!uri) {

        return null;

    }

    const manipulador = cargarManipulador();

    let reducida = null;

    try {

        if (manipulador) {

            reducida = (
                await manipulador.manipulateAsync(
                    uri,
                    await accionesDeReduccion(uri, ladoMaximo),
                    {
                        compress: 0.7,
                        format: manipulador.SaveFormat.JPEG
                    }
                )
            ).uri;

        }
        else if (!await esJpeg(uri)) {

            return null;

        }

        const base64 = await FileSystem.readAsStringAsync(
            reducida || uri,
            { encoding: 'base64' }
        );

        return base64
            ? `data:image/jpeg;base64,${base64}`
            : null;

    }
    catch (error) {

        console.warn('No fue posible preparar una foto de la ficha.');

        return null;

    }
    finally {

        // Nunca la original: es la de la cache o la pendiente de subir.
        if (reducida && reducida !== uri) {

            await borrar(reducida);

        }

    }

}


async function crearPdf(impresion, html, nombreArchivo, sigueLaSesion) {

    // Carpeta propia que se vacia en cada ficha: no se acumulan PDF.
    const carpeta = rutaFichas(FileSystem.cacheDirectory);

    const destino = `${carpeta}${nombreArchivo}`;

    let temporal = null;

    let impresa = null;

    try {

        if (!sigueLaSesion()) {

            throw new Error('SESION_CAMBIADA');

        }

        await borrarFichas(FileSystem);

        await FileSystem.makeDirectoryAsync(carpeta, { intermediates: true });

        impresa = impresion.printToFileAsync({
            html,
            width: ANCHO_A4,
            height: ALTO_A4,
            // La letra grande del sistema no debe agrandar el PDF.
            textZoom: 100
        });

        // Si la vista web no termina, la promesa nativa no acaba nunca.
        temporal = (await conLimite(impresa, ESPERA_PDF_MS)).uri;

        await FileSystem.moveAsync({ from: temporal, to: destino });

        // Si la sesion se cerro entretanto, la limpieza ya paso: no queda la ficha.
        if (!sigueLaSesion()) {

            throw new Error('SESION_CAMBIADA');

        }

        return destino;

    }
    catch (error) {

        if (temporal) {

            await borrar(temporal);

            await borrar(destino);

        }
        else {

            // Una impresion que termina despues del tope tampoco deja su archivo.
            impresa?.then(
                resultado => borrar(resultado.uri),
                () => {}
            );

        }

        throw new FichaAveError('FICHA_PDF_FALLIDO');

    }

}


/**
 * @param alProgresar  ({ paso: 'datos'|'fotos'|'pdf', hechas, total }) => void
 * @returns {{ uri: string, nombreArchivo: string, fotosOmitidas: number }}
 */
export async function generarFichaAve(aveId, { alProgresar } = {}) {

    const impresion = USAR_API ? cargarImpresion() : null;

    if (!impresion) {

        throw new FichaAveError('FICHA_NO_DISPONIBLE');

    }

    const avisar = (paso, hechas = 0, total = 0) => {

        try {

            alProgresar?.({ paso, hechas, total });

        }
        catch (error) {

            console.warn('No fue posible mostrar el avance de la ficha.');

        }

    };

    const { token, criaderoId } = obtenerEstado();

    const sigueLaSesion = () => {

        const actual = obtenerEstado();

        return actual.token === token && actual.criaderoId === criaderoId;

    };

    avisar('datos');

    const ficha = await leerDatos(aveId);

    // Cada foto se prepara una sola vez por tamaño, aunque salga en varios sitios.
    const identificar = (clave, lado) => `${lado}|${clave}`;

    const pedidas = new Map(
        [
            [ficha.claveDestacada, LADO_DESTACADA],
            [ficha.claveDestacada, LADO_ARBOL],
            [ficha.padre.clave, LADO_ARBOL],
            [ficha.madre.clave, LADO_ARBOL],
            ...ficha.fotos.map(({ clave }) => [clave, LADO_HISTORIAL])
        ]
            .filter(([clave]) => clave)
            .map(([clave, lado]) => [identificar(clave, lado), { clave, lado }])
    );

    const total = pedidas.size;

    avisar('fotos', 0, total);

    const rutas = await resolverRutas(
        new Set([...pedidas.values()].map(({ clave }) => clave))
    );

    // Una misma foto puede ir en varios sitios: si falta, se cuenta una vez.
    const omitidas = new Set();

    const imagenes = new Map();

    let hechas = 0;

    // De una en una para no agotar la memoria.
    for (const [id, { clave, lado }] of pedidas) {

        const imagen = await prepararImagen(rutas.get(clave), lado);

        if (imagen) {

            imagenes.set(id, imagen);

        }
        else {

            omitidas.add(clave);

        }

        hechas += 1;

        avisar('fotos', hechas, total);

    }

    const imagenDe = (clave, lado) =>
        imagenes.get(identificar(clave, lado)) || null;

    const fotos = ficha.fotos
        .map(foto => ({ ...foto, imagen: imagenDe(foto.clave, LADO_HISTORIAL) }))
        .filter(foto => foto.imagen);

    // Si falta la foto actual, la mas reciente del historial que si se preparo.
    const imagenDelAve = lado =>
        imagenDe(ficha.claveDestacada, lado) ||
        fotos[fotos.length - 1]?.imagen ||
        null;

    // La foto actual puede no estar en el historial (se cambio al editar): si
    // falta y se usa otra en su lugar, tambien se avisa en la ficha.
    const actualSustituida =
        fotos.length > 0 &&
        omitidas.has(ficha.claveDestacada) &&
        !ficha.fotos.some(foto => foto.clave === ficha.claveDestacada);

    avisar('pdf', total, total);

    const nombreArchivo = nombreArchivoFicha(ficha.codigo);

    const uri = await crearPdf(
        impresion,
        construirHtmlFicha({
            ficha,
            imagenDestacada: imagenDelAve(LADO_DESTACADA),
            imagenesArbol: {
                ave: imagenDelAve(LADO_ARBOL),
                padre: imagenDe(ficha.padre.clave, LADO_ARBOL),
                madre: imagenDe(ficha.madre.clave, LADO_ARBOL)
            },
            fotos,
            fotosOmitidas:
                ficha.fotos.length - fotos.length + (actualSustituida ? 1 : 0)
        }),
        nombreArchivo,
        sigueLaSesion
    );

    return {
        uri,
        nombreArchivo,
        fotosOmitidas: omitidas.size
    };

}


export async function compartirFicha(uri) {

    let disponible = false;

    try {

        disponible = await Sharing.isAvailableAsync();

    }
    catch (error) {

        disponible = false;

    }

    if (!disponible) {

        throw new FichaAveError('FICHA_COMPARTIR_NO_DISPONIBLE');

    }

    try {

        await Sharing.shareAsync(
            uri,
            {
                mimeType: PDF,
                dialogTitle: 'Compartir ficha del ave',
                UTI: 'com.adobe.pdf'
            }
        );

    }
    catch (error) {

        throw new FichaAveError('FICHA_COMPARTIR_FALLIDO');

    }

}


/**
 * La persona elige la carpeta (Storage Access Framework, sin permisos nuevos).
 * @returns {boolean} true si se guardo; false si cancelo.
 */
export async function guardarFichaEnTelefono(uri, nombreArchivo) {

    const marco = FileSystem.StorageAccessFramework;

    let creado = null;

    try {

        const permiso = await marco.requestDirectoryPermissionsAsync();

        if (!permiso?.granted) {

            return false;

        }

        const base64 = await FileSystem.readAsStringAsync(
            uri,
            { encoding: 'base64' }
        );

        // Android añade la extension segun el tipo.
        creado = await marco.createFileAsync(
            permiso.directoryUri,
            nombreArchivo.replace(/\.pdf$/i, ''),
            PDF
        );

        await FileSystem.writeAsStringAsync(
            creado,
            base64,
            { encoding: 'base64' }
        );

        return true;

    }
    catch (error) {

        if (creado) {

            // No se deja un PDF vacio en la carpeta elegida.
            await borrar(creado);

        }

        throw new FichaAveError('FICHA_GUARDAR_FALLIDO');

    }

}
