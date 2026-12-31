/**
 * Datos de la ficha en PDF de un ave (documents/specs/ficha-ave-pdf.md). Logica
 * pura. Solo usa campos que existen en el ave; no incluye jaula, sanidad,
 * alimentacion, huevos, salud, ventas ni importes.
 */

export const MAXIMO_FOTOS_HISTORIAL = 12;

const DESCONOCIDO = 'Desconocido';


const tieneValor = valor =>
    valor !== null && valor !== undefined && String(valor).trim() !== '';


const textoONull = valor =>
    tieneValor(valor) ? String(valor).trim() : null;


/** «2026-12-31...» -> «31/12/2026» (la parte de fecha, como el ciclo de vida). */
export function formatearFecha(fecha) {

    if (!tieneValor(fecha)) {

        return null;

    }

    const partes = String(fecha).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);

    return partes
        ? `${partes[3]}/${partes[2]}/${partes[1]}`
        : String(fecha).trim();

}


function formatearMedida(valor, unidad) {

    return tieneValor(valor) && Number.isFinite(Number(valor))
        ? `${Number(valor)} ${unidad}`
        : null;

}


function formatearEdad(meses) {

    if (!tieneValor(meses)) {

        return null;

    }

    return Number(meses) === 1 ? '1 mes' : `${meses} meses`;

}


function textoOrigen(origen) {

    switch (origen) {

        case 'NACIDA_CRIADERO':
            return 'Nacida en el criadero';

        case 'COMPRADA':
            return 'Comprada';

        default:
            return textoONull(origen);

    }

}


function textoSexo(sexo) {

    switch (sexo) {

        case 'MACHO':
            return 'Macho';

        case 'HEMBRA':
            return 'Hembra';

        default:
            return textoONull(sexo);

    }

}


function marcaDeTiempo(fecha) {

    const texto = String(fecha ?? '').trim();

    // CURRENT_TIMESTAMP de SQLite («AAAA-MM-DD HH:MM:SS») esta en UTC.
    const valor = Date.parse(
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(texto)
            ? `${texto.replace(' ', 'T')}Z`
            : texto
    );

    return Number.isFinite(valor) ? valor : 0;

}


/**
 * Fotos de las evoluciones, de la mas antigua (la inicial) a la mas nueva. Una
 * evolucion sin foto nueva copia la clave anterior: esa no se repite.
 *
 * @returns {Array<{ clave: string, fecha: string|null }>}
 */
export function construirHistorialFotos(evoluciones) {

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
                fecha: formatearFecha(item.fecha)
            })
        );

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


function construirPadre(rotulo, codigo, padre) {

    return {
        rotulo,
        codigo: textoONull(codigo) || textoONull(padre?.codigo) || DESCONOCIDO,
        raza: textoONull(padre?.raza)
    };

}


function construirDatos(ave) {

    const comprada = ave.origen === 'COMPRADA';

    return [
        ['Código', textoONull(ave.codigo)],
        ['Nombre', textoONull(ave.nombre)],
        ['Raza', textoONull(ave.raza)],
        ['Sexo', textoSexo(ave.sexo)],
        ['Fecha de nacimiento', formatearFecha(ave.fecha_nacimiento)],
        ['Origen', textoOrigen(ave.origen)],
        ['Edad al ingresar', comprada ? formatearEdad(ave.edad_meses_compra) : null],
        ['Fecha de ingreso', comprada ? formatearFecha(ave.fecha_ingreso) : null],
        ['Criadero de origen', comprada ? textoONull(ave.criadero_origen) : null],
        ['Peso', formatearMedida(ave.peso_gramos, 'g')],
        ['Altura', formatearMedida(ave.altura_cm, 'cm')],
        ['Largo', formatearMedida(ave.largo_cm, 'cm')],
        ['Características', textoONull(ave.caracteristicas)]
    ]
        .filter(([, valor]) => valor !== null)
        .map(([etiqueta, valor]) => ({ etiqueta, valor }));

}


/**
 * @param ave          fila snake_case; `foto_uri` es la clave de su foto actual
 * @param evoluciones  filas snake_case de GET .../evolucion
 * @param criadero     respuesta de obtenerCriadero()
 * @param padre,madre  filas snake_case o null (solo aportan la raza)
 *
 * @returns {{
 *   codigo: string, raza: string|null,
 *   criadero: { nombre, ciudad, correo },
 *   datos: Array<{ etiqueta, valor }>,
 *   padre: { rotulo, codigo, raza }, madre: { rotulo, codigo, raza },
 *   claveDestacada: string|null,
 *   fotos: Array<{ clave, fecha }>, totalFotos: number
 * }}
 */
export function construirFicha({
    ave,
    evoluciones = [],
    criadero = null,
    padre = null,
    madre = null
}) {

    const historial = construirHistorialFotos(evoluciones);

    return {
        codigo: textoONull(ave.codigo) || 'Sin código',
        raza: textoONull(ave.raza),
        criadero: {
            nombre: textoONull(criadero?.nombre) || 'Criadero',
            ciudad: textoONull(criadero?.ciudad),
            correo: textoONull(criadero?.correoCuenta)
        },
        datos: construirDatos(ave),
        padre: construirPadre('Padre', ave.padre_codigo, padre),
        madre: construirPadre('Madre', ave.madre_codigo, madre),
        claveDestacada:
            textoONull(ave.foto_uri) ||
            historial[historial.length - 1]?.clave ||
            null,
        fotos: limitarFotos(historial),
        totalFotos: historial.length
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
