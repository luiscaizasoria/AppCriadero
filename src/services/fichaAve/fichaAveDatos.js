/**
 * Datos de la ficha en PDF de un ave (documents/specs/ficha-ave-pdf.md). Logica
 * pura. Solo usa campos que existen en el ave; no incluye jaula, sanidad,
 * alimentacion, huevos, salud, comprador, causa de muerte ni importes.
 */

import {
    diaElegido,
    diaLocal,
    edadDelAve,
    fechaLocal,
    formatearFecha,
    instanteDeFecha
} from './fichaAveEdad';


export const MAXIMO_FOTOS_HISTORIAL = 12;

const DESCONOCIDO = 'Desconocido';


const tieneValor = valor =>
    valor !== null && valor !== undefined && String(valor).trim() !== '';


const textoONull = valor =>
    tieneValor(valor) ? String(valor).trim() : null;


function formatearMedida(valor, unidad) {

    return tieneValor(valor) && Number.isFinite(Number(valor))
        ? `${Number(valor)} ${unidad}`
        : null;

}


function formatearMeses(meses) {

    if (!tieneValor(meses)) {

        return null;

    }

    return Number(meses) === 1 ? '1 mes' : `${meses} meses`;

}


const ORIGENES = {
    NACIDA_CRIADERO: 'Nacida en el criadero',
    COMPRADA: 'Comprada'
};

const SEXOS = {
    MACHO: 'Macho',
    HEMBRA: 'Hembra'
};

const ESTADOS = {
    ACTIVA: 'Activa',
    VENDIDA: 'Vendida',
    FALLECIDA: 'Fallecida'
};


/** Texto de un codigo de V1; uno desconocido se muestra tal cual. */
function traducir(textos, valor) {

    return Object.prototype.hasOwnProperty.call(textos, valor)
        ? textos[valor]
        : textoONull(valor);

}


function marcaDeTiempo(fecha) {

    const valor =
        instanteDeFecha(fecha) ?? Date.parse(String(fecha ?? '').trim());

    return Number.isFinite(valor) ? valor : 0;

}


/**
 * Fotos de las evoluciones, de la mas antigua (la inicial) a la mas nueva. Una
 * evolucion sin foto nueva copia la clave anterior: esa no se repite. La edad es
 * la que tenia el ave ese dia. «Foto inicial» es la del registro y «Más
 * reciente» la foto actual del ave: si esa se puso al editar no esta aqui (no
 * tiene fecha) y ninguna lleva la etiqueta.
 *
 * @returns {Array<{ clave: string, fecha: string|null, edad: string|null,
 *   etiqueta: 'Foto inicial'|'Más reciente'|null }>}
 */
export function construirHistorialFotos(evoluciones, ave = null) {

    const vistas = new Set();

    return [...(evoluciones || [])]
        .sort(
            (a, b) =>
                marcaDeTiempo(a.fecha) - marcaDeTiempo(b.fecha) ||
                // Los ids son UUID v7: crecen con el tiempo.
                (String(a.id) < String(b.id) ? -1 : 1)
        )
        .filter(
            item => {

                const clave = textoONull(item.foto_uri);

                if (!clave || vistas.has(clave)) {

                    return false;

                }

                vistas.add(clave);

                return true;

            }
        )
        .map(
            item => ({
                clave: textoONull(item.foto_uri),
                fecha: formatearFecha(diaLocal(item.fecha)),
                edad: edadDelAve(ave, item.fecha),
                etiqueta: etiquetaDeFoto(item, ave)
            })
        );

}


function etiquetaDeFoto(item, ave) {

    if (String(item.observacion ?? '').trim().toLowerCase() === 'registro inicial') {

        return 'Foto inicial';

    }

    return textoONull(item.foto_uri) === textoONull(ave?.foto_uri)
        ? 'Más reciente'
        : null;

}


/** Conserva la primera y la ultima y reparte el resto de forma uniforme. */
export function limitarFotos(fotos, maximo = MAXIMO_FOTOS_HISTORIAL) {

    if (fotos.length <= maximo) {

        return [...fotos];

    }

    if (maximo < 2) {

        return fotos.slice(fotos.length - Math.max(0, maximo));

    }

    return Array.from(
        { length: maximo },
        (_, i) => fotos[Math.round(i * (fotos.length - 1) / (maximo - 1))]
    );

}


/**
 * Edad de hoy o, en un ave fallecida, la que tenia al fallecer. Sin la fecha de
 * la baja se omite: la edad de hoy seria falsa.
 */
function construirEdad(ave, fechaMuerte, hoy) {

    const fallecida = ave?.estado === 'FALLECIDA';

    const valor = edadDelAve(ave, fallecida ? fechaMuerte : hoy);

    return valor
        ? { etiqueta: fallecida ? 'Edad al fallecer' : 'Edad actual', valor }
        : null;

}


function construirPadre(rotulo, codigo, padre, fechaMuerte, hoy) {

    const conocido = textoONull(codigo) || textoONull(padre?.codigo);

    return {
        rotulo,
        codigo: conocido || DESCONOCIDO,
        conocido: !!conocido,
        raza: textoONull(padre?.raza),
        sexo: traducir(SEXOS, padre?.sexo),
        edad: construirEdad(padre, fechaMuerte, hoy),
        clave: textoONull(padre?.foto_uri)
    };

}


/** Descarta los datos sin valor. */
function conValor(datos) {

    return datos
        .filter(([, , valor]) => tieneValor(valor))
        .map(([clave, etiqueta, valor]) => ({ clave, etiqueta, valor }));

}


function construirDatos(ave) {

    const comprada = ave.origen === 'COMPRADA';

    return conValor([
        ['nombre', 'Nombre', textoONull(ave.nombre)],
        ['sexo', 'Sexo', traducir(SEXOS, ave.sexo)],
        [
            'nacimiento',
            comprada ? 'Nacimiento estimado' : 'Fecha de nacimiento',
            formatearFecha(diaElegido(ave.fecha_nacimiento))
        ],
        ['origen', 'Origen', traducir(ORIGENES, ave.origen)],
        ['edadIngreso', 'Edad al ingresar', comprada ? formatearMeses(ave.edad_meses_compra) : null],
        ['ingreso', 'Fecha de ingreso', comprada ? formatearFecha(diaElegido(ave.fecha_ingreso)) : null],
        ['procedencia', 'Criadero de origen', comprada ? textoONull(ave.criadero_origen) : null],
        ['peso', 'Peso', formatearMedida(ave.peso_gramos, 'g')],
        ['altura', 'Altura', formatearMedida(ave.altura_cm, 'cm')],
        ['largo', 'Largo', formatearMedida(ave.largo_cm, 'cm')]
    ]);

}


/**
 * Cuantos hijos tiene y que hermanos comparten su padre Y su madre, a partir de
 * todas las aves del criadero (en cualquier estado).
 *
 * @returns {{ hijos: number, hermanos: { total: number, codigos: string[] }|null }}
 */
export function construirFamilia(ave, aves) {

    const id = String(ave.id);

    const vistas = new Set([id]);

    // Sin la propia ave ni repetidas.
    const otras = (aves || []).filter(
        item => {

            const suyo = String(item.id);

            if (vistas.has(suyo)) {

                return false;

            }

            vistas.add(suyo);

            return true;

        }
    );

    const es = (valor, esperado) =>
        tieneValor(valor) && tieneValor(esperado) && String(valor) === String(esperado);

    const hermanos = otras.filter(
        item => es(item.padre_id, ave.padre_id) && es(item.madre_id, ave.madre_id)
    );

    return {
        hijos: otras.filter(
            item => es(item.padre_id, id) || es(item.madre_id, id)
        ).length,
        hermanos: hermanos.length
            ? {
                total: hermanos.length,
                codigos: hermanos.map(item => textoONull(item.codigo)).filter(Boolean)
            }
            : null
    };

}


/**
 * @param ave          fila snake_case; `foto_uri` es la clave de su foto actual
 * @param evoluciones  filas snake_case de GET .../evolucion
 * @param criadero     respuesta de obtenerCriadero()
 * @param padre,madre  filas snake_case o null; `foto_uri` es la clave de su foto
 * @param aves         todas las aves del criadero (id, codigo, padre_id, madre_id)
 *                     o null si no se pudieron leer
 * @param muertes      { ave, padre, madre }: fecha de la baja por muerte o null
 * @param hoy          «AAAA-MM-DD» del telefono
 * @param datosIncompletos  true si fallo la lectura de algun dato opcional
 *
 * @returns {{
 *   codigo: string, raza: string|null, sexo: string|null,
 *   estado: { codigo: string, texto: string }|null,
 *   edad: { etiqueta: string, valor: string }|null,
 *   criadero: { nombre, ciudad, correo },
 *   datos: Array<{ clave, etiqueta, valor }>,
 *   adicional: Array<{ clave, etiqueta, valor }>,
 *   hermanos: { total: number, codigos: string[] }|null,
 *   caracteristicas: string|null,
 *   padre: { rotulo, codigo, conocido, raza, sexo, edad, clave }, madre: (igual),
 *   claveDestacada: string|null,
 *   fotos: Array<{ clave, fecha, edad, etiqueta }>, totalFotos: number,
 *   datosIncompletos: boolean
 * }}
 */
export function construirFicha({
    ave,
    evoluciones = [],
    criadero = null,
    padre = null,
    madre = null,
    aves = null,
    muertes = {},
    hoy = fechaLocal(new Date()),
    datosIncompletos = false
}) {

    const historial = construirHistorialFotos(evoluciones, ave);

    const estado = traducir(ESTADOS, ave.estado);

    const edad = construirEdad(ave, muertes.ave, hoy);

    const { hijos, hermanos } = construirFamilia(ave, aves);

    return {
        codigo: textoONull(ave.codigo) || 'Sin código',
        raza: textoONull(ave.raza),
        sexo: traducir(SEXOS, ave.sexo),
        estado: estado ? { codigo: String(ave.estado).trim(), texto: estado } : null,
        edad,
        criadero: {
            nombre: textoONull(criadero?.nombre) || 'Criadero',
            ciudad: textoONull(criadero?.ciudad),
            correo: textoONull(criadero?.correoCuenta)
        },
        datos: construirDatos(ave),
        adicional: conValor([
            ['edad', edad?.etiqueta, edad?.valor],
            ['estado', 'Estado', estado],
            ['registro', 'Fecha de registro', formatearFecha(diaLocal(ave.fecha_creacion))],
            ['hijos', 'Hijos registrados', hijos > 0 ? String(hijos) : null]
        ]),
        hermanos,
        caracteristicas: textoONull(ave.caracteristicas),
        padre: construirPadre('Padre', ave.padre_codigo, padre, muertes.padre, hoy),
        madre: construirPadre('Madre', ave.madre_codigo, madre, muertes.madre, hoy),
        claveDestacada:
            textoONull(ave.foto_uri) ||
            historial[historial.length - 1]?.clave ||
            null,
        fotos: limitarFotos(historial),
        totalFotos: historial.length,
        datosIncompletos
    };

}


/** «A-01/ñ» -> «Ficha_A-01_n.pdf». */
export function nombreArchivoFicha(codigo) {

    const limpio = String(codigo ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .replace(/[^A-Za-z0-9_-]+/g, '_')
        .slice(0, 60);

    return `Ficha_${limpio || 'ave'}.pdf`;

}
