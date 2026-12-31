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
    obtenerAvePorIdSinFoto
} from '../../repositories/AveRepository.api';

import {
    obtenerEvolucionesAve
} from '../../repositories/CicloVidaRepository.api';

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

const LADO_HISTORIAL = 500;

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


/** La raza de un padre es un extra: si falla la lectura, se omite. */
async function leerPadre(id) {

    if (!id) {

        return null;

    }

    try {

        return await obtenerAvePorIdSinFoto(id);

    }
    catch (error) {

        return null;

    }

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

    // La foto recien tomada puede seguir en la cola de subida.
    const [[ave], evoluciones, criadero, padre, madre] = await Promise.all([
        aplicarPendientes([leida], { aveId: fila => fila.id }),
        obtenerEvolucionesAve(aveId),
        obtenerCriadero(criaderoId),
        leerPadre(leida.padre_id),
        leerPadre(leida.madre_id)
    ]);

    return construirFicha({ ave, evoluciones, criadero, padre, madre });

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

    const total = ficha.fotos.length + (ficha.claveDestacada ? 1 : 0);

    avisar('fotos', 0, total);

    const rutas = await resolverRutas(
        new Set(
            [ficha.claveDestacada, ...ficha.fotos.map(f => f.clave)]
                .filter(Boolean)
        )
    );

    // Una misma foto puede ir destacada y en el historial: se cuenta una vez.
    const omitidas = new Set();

    let hechas = 0;

    const preparar = async (clave, lado) => {

        const imagen = await prepararImagen(rutas.get(clave), lado);

        if (!imagen) {

            omitidas.add(clave);

        }

        hechas += 1;

        avisar('fotos', hechas, total);

        return imagen;

    };

    const imagenDestacada = ficha.claveDestacada
        ? await preparar(ficha.claveDestacada, LADO_DESTACADA)
        : null;

    const fotos = [];

    // De una en una para no agotar la memoria.
    for (const { clave, fecha } of ficha.fotos) {

        const imagen = await preparar(clave, LADO_HISTORIAL);

        if (imagen) {

            fotos.push({ fecha, imagen });

        }

    }

    avisar('pdf', total, total);

    const nombreArchivo = nombreArchivoFicha(ficha.codigo);

    const uri = await crearPdf(
        impresion,
        construirHtmlFicha({
            ficha,
            imagenDestacada,
            fotos,
            fotosOmitidas: omitidas.size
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
