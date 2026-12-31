/**
 * HTML A4 de la ficha de un ave (logica pura). Todo texto se escapa y solo se
 * admiten imagenes JPEG incrustadas: sin enlaces, scripts ni recursos externos.
 *
 * Las paginas se arman aqui, una a una, para que nada se corte: portada; padres
 * e informacion adicional (en hoja aparte si las caracteristicas son largas); y
 * la linea de tiempo.
 */

import {
    fechaLocal,
    formatearFecha
} from './fichaAveEdad';

import {
    ESTILOS
} from './fichaAveEstilos';

import {
    icono,
    SVG_ADORNO,
    SVG_AVE,
    SVG_MASCOTA,
    SVG_RAMAS
} from './fichaAveIconos';


export const FOTOS_POR_PAGINA = 3;

const PREFIJO_JPEG = 'data:image/jpeg;base64,';

// Renglones de las caracteristicas que caben bajo el arbol, con y sin el panel
// de hermanos, y en una hoja propia.
const LINEAS_CON_HERMANOS = 3;

const LINEAS_SIN_HERMANOS = 7;

const LINEAS_HOJA_PROPIA = 28;

// Ancho util y letra del texto de las caracteristicas (mm).
const ANCHO_PARRAFO = 166;

const LETRA_PARRAFO = 3.6;

const MAXIMO_CODIGO = 40;

const MAXIMO_CODIGO_HERMANO = 24;

const COLORES_ICONO = 5;

const FOTO_NO_DISPONIBLE = 'Foto no disponible';

const AVISO_INCOMPLETOS =
    'Algunos datos no se pudieron cargar. Genera la ficha de nuevo con buena conexión.';


export function escaparHtml(texto) {

    return String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

}


export function esImagenPermitida(imagen) {

    return (
        typeof imagen === 'string' &&
        imagen.length > PREFIJO_JPEG.length &&
        imagen.startsWith(PREFIJO_JPEG) &&
        !/[^A-Za-z0-9+/=]/.test(imagen.slice(PREFIJO_JPEG.length))
    );

}


// ---------------------------------------------------------------- medidas

function recortar(texto, maximo) {

    const letras = Array.from(String(texto ?? ''));

    return letras.length > maximo
        ? `${letras.slice(0, maximo - 1).join('').trimEnd()}…`
        : letras.join('');

}


/** Ancho aproximado, por exceso, en veces el tamaño de la letra. */
function anchoLetra(letra) {

    if (/[\s.,;:'|!()ijl]/.test(letra)) {

        return 0.34;

    }

    if (/[mwMW@%]/.test(letra)) {

        return 0.98;

    }

    if (/[A-ZÁÉÍÓÚÜÑ0-9]/.test(letra)) {

        return 0.7;

    }

    return letra.codePointAt(0) > 0x2e80 ? 1.3 : 0.58;

}


function anchoTexto(texto) {

    return Array.from(texto).reduce((suma, letra) => suma + anchoLetra(letra), 0);

}


/**
 * Renglones que ocupa un texto con saltos de linea y, si pasa del maximo, el
 * texto cortado con «…». La estimacion va por exceso: en el PDF sobra sitio.
 */
export function ajustarALineas(texto, maximo) {

    const tope = ANCHO_PARRAFO / LETRA_PARRAFO;

    const limpio = String(texto ?? '').trim()
        .replace(/\r\n?/g, '\n')
        .replace(/\n{3,}/g, '\n\n');

    let lineas = 1;

    let usado = 0;

    let hasta = 0;

    for (const trozo of limpio.match(/\n|[^\S\n]+|\S+/g) || []) {

        const inicioLinea = lineas;

        const ancho = anchoTexto(trozo);

        if (trozo === '\n') {

            lineas += 1;

            usado = 0;

        }
        else {

            if (/\S/.test(trozo) && usado > 0 && usado + ancho > tope) {

                lineas += 1;

                usado = 0;

            }

            usado += ancho;

            while (usado > tope) {

                lineas += 1;

                usado -= tope;

            }

        }

        if (lineas > maximo) {

            // Una palabra de varios renglones se parte; las demas se quitan enteras.
            const cabe = ancho > tope
                ? ` ${recortar(trozo, Math.max(2, Math.floor((maximo - inicioLinea + 1) * tope / 1.3)))}`
                : '…';

            return {
                texto: `${limpio.slice(0, hasta).trimEnd()}${cabe}`.trim(),
                lineas: maximo
            };

        }

        hasta += trozo.length;

    }

    return { texto: limpio, lineas };

}


/** Los codigos que caben en dos renglones; el resto se cuenta en `resto`. */
function elegirCodigos({ total, codigos }) {

    const tope = ANCHO_PARRAFO;

    // Sitio reservado en el segundo renglon para «y N más».
    const reserva = 24;

    const elegidos = [];

    let linea = 1;

    let usado = 0;

    for (const codigo of codigos) {

        const texto = recortar(codigo, MAXIMO_CODIGO_HERMANO);

        // Letra de 3,2 mm, relleno de 5,2 y separacion de 1,6.
        const ancho = anchoTexto(texto) * 3.2 + 6.8;

        if (usado + ancho > (linea === 1 ? tope : tope - reserva)) {

            if (linea === 2) {

                break;

            }

            linea = 2;

            usado = 0;

        }

        usado += ancho;

        elegidos.push(texto);

    }

    return { elegidos, resto: total - elegidos.length };

}


// ---------------------------------------------------------------- piezas

const caja = (clase, contenido) => `<div class="${clase}">${contenido}</div>`;


/** `clave`: la de la foto que deberia ir; si hay clave y no imagen, no se pudo cargar. */
const imagenOAve = (imagen, clave = null) => {

    if (esImagenPermitida(imagen)) {

        return `<img src="${imagen}" alt="">`;

    }

    return clave
        ? caja('dibujo falta', `${SVG_AVE}${FOTO_NO_DISPONIBLE}`)
        : caja('dibujo', SVG_AVE);

};


function htmlTarjetas(datos, clase = '', sexo = null) {

    const tarjetas = datos.map(
        ({ clave, etiqueta, valor }, indice) => {

            const dibujo = clave === 'sexo'
                ? { Macho: 'macho', Hembra: 'hembra' }[sexo] || 'sexo'
                : clave;

            return caja(
                'tarjeta',
                caja(`icono t${indice % COLORES_ICONO}`, icono(dibujo)) +
                caja(
                    'textos',
                    caja('rotulo corta', escaparHtml(etiqueta)) +
                    caja('valor', escaparHtml(valor))
                )
            );

        }
    );

    return caja(`tarjetas ${clase}`.trim(), tarjetas.join(''));

}


function htmlPersona(persona, imagen, clase = '') {

    const codigo = recortar(persona.codigo, MAXIMO_CODIGO);

    const cinta = [persona.rotulo, persona.sexo].filter(Boolean).join(' · ');

    const edad = persona.edad
        ? `${persona.edad.etiqueta}: ${persona.edad.valor}`
        : null;

    return caja(
        `persona ${clase}`.trim(),
        caja('circulo', `<div>${imagenOAve(imagen, persona.clave)}</div>`) +
        `<span class="cinta corta">${escaparHtml(cinta)}</span>` +
        caja(
            `nombre corta${anchoTexto(codigo) > 12 ? ' largo' : ''}`,
            escaparHtml(codigo)
        ) +
        (persona.raza ? caja('detalle corta', escaparHtml(persona.raza)) : '') +
        (edad ? caja('detalle corta', escaparHtml(edad)) : '')
    );

}


function textoNotas({ mostradas, total, omitidas }) {

    const notas = [];

    if (total > mostradas) {

        notas.push(`Se muestran ${mostradas} de ${total} fotos.`);

    }

    if (omitidas > 0) {

        notas.push(
            omitidas === 1
                ? 'No fue posible incluir 1 foto.'
                : `No fue posible incluir ${omitidas} fotos.`
        );

    }

    return notas.join(' ');

}


// ---------------------------------------------------------------- paginas

function paginaPortada(ficha, imagenDestacada, nota) {

    const { criadero, estado, edad } = ficha;

    const codigo = recortar(ficha.codigo, MAXIMO_CODIGO);

    const ancho = anchoTexto(codigo);

    let tamano = 'c4';

    if (ancho <= 11) {

        tamano = 'c1';

    }
    else if (ancho <= 15) {

        tamano = 'c2';

    }
    else if (ancho <= 21) {

        tamano = 'c3';

    }

    // Con pocas tarjetas la foto ocupa el sitio libre.
    const filas = Math.ceil(ficha.datos.length / 3);

    let alto = 'baja';

    if (filas <= 2) {

        alto = 'alta';

    }
    else if (filas === 3) {

        alto = 'media';

    }

    const etiquetas = [
        estado
            ? `<span class="etiqueta corta${/^[A-Z]+$/.test(estado.codigo) ? ` ${estado.codigo}` : ''}">${escaparHtml(estado.texto)}</span>`
            : '',
        edad
            ? `<span class="etiqueta corta">${escaparHtml(`${edad.etiqueta}: ${edad.valor}`)}</span>`
            : ''
    ].join('');

    const foto = esImagenPermitida(imagenDestacada)
        ? imagenOAve(imagenDestacada)
        : caja(
            'dibujo',
            `${SVG_AVE}${ficha.claveDestacada ? FOTO_NO_DISPONIBLE : 'Sin fotografía'}`
        );

    return {
        banda:
            caja(
                'banda grande',
                caja('logo', SVG_MASCOTA) +
                caja('marca', 'MiCriadero') +
                caja(
                    'lado',
                    caja('principal corta', escaparHtml(criadero.nombre)) +
                    (criadero.ciudad ? caja('corta', escaparHtml(criadero.ciudad)) : '')
                )
            ),
        contenido: caja(
            'contenido',
            caja(
                'titulo',
                caja('previo', 'Ficha del ave') +
                '<h1>Certificado de pedigrí</h1>' +
                caja('adorno', SVG_ADORNO)
            ) +
            caja(`zona-foto ${alto}`, caja('marco-foto', `<div>${foto}</div>`)) +
            caja(
                'identidad',
                caja(`codigo corta ${tamano}`, escaparHtml(codigo)) +
                (
                    ficha.raza
                        ? caja('etiquetas', `<span class="etiqueta raza corta">${escaparHtml(ficha.raza)}</span>`)
                        : ''
                ) +
                (etiquetas ? caja('etiquetas', etiquetas) : '')
            ) +
            (nota ? caja('nota', nota) : '') +
            (ficha.datos.length ? htmlTarjetas(ficha.datos, '', ficha.sexo) : '') +
            // En la portada sobran mas de 15 mm con cualquier numero de tarjetas.
            (ficha.datosIncompletos ? caja('nota aviso', AVISO_INCOMPLETOS) : '')
        )
    };

}


function htmlArbol(ficha, { ave, padre, madre }) {

    const pariente = (persona, imagen) =>
        htmlPersona(persona, imagen, persona.conocido ? '' : 'desconocida');

    return '<h2>Árbol genealógico</h2><div>' +
        caja('padres', pariente(ficha.padre, padre) + pariente(ficha.madre, madre)) +
        caja('ramas', SVG_RAMAS) +
        htmlPersona({ ...ficha, rotulo: 'Ave', clave: ficha.claveDestacada }, ave, 'hija') +
        '</div>';

}


function htmlInformacion(ficha, caracteristicas) {

    const paneles = [];

    if (ficha.adicional.length) {

        paneles.push(htmlTarjetas(ficha.adicional, 'cuatro'));

    }

    if (ficha.hermanos) {

        const { elegidos, resto } = elegirCodigos(ficha.hermanos);

        paneles.push(
            caja(
                'panel',
                caja(
                    'cabeza',
                    `${icono('hermanos')}Hermanos del mismo padre y madre: ${Number(ficha.hermanos.total)}`
                ) +
                (
                    elegidos.length
                        ? caja(
                            'codigos',
                            elegidos.map(codigo => `<span>${escaparHtml(codigo)}</span>`).join('') +
                            (resto > 0 ? `<span class="mas">y ${resto} más</span>` : '')
                        )
                        : ''
                )
            )
        );

    }

    if (caracteristicas) {

        paneles.push(
            caja(
                'panel',
                caja('cabeza', `${icono('caracteristicas')}Características`) +
                `<div class="parrafo" style="-webkit-line-clamp:${caracteristicas.maximo}">` +
                `${escaparHtml(caracteristicas.texto)}</div>`
            )
        );

    }

    return paneles.length
        ? caja('informacion', `<h2>Información adicional</h2>${paneles.join('')}`)
        : '';

}


/** Arbol e informacion juntos o, si las caracteristicas no caben, en dos hojas. */
function paginasPadres(ficha, imagenesArbol) {

    const arbol = htmlArbol(ficha, imagenesArbol);

    const maximo = ficha.hermanos ? LINEAS_CON_HERMANOS : LINEAS_SIN_HERMANOS;

    const ajustado = ficha.caracteristicas
        ? ajustarALineas(ficha.caracteristicas, LINEAS_HOJA_PROPIA)
        : null;

    const juntos = !ajustado || ajustado.lineas <= maximo;

    const informacion = htmlInformacion(
        ficha,
        ajustado && {
            texto: ajustado.texto,
            maximo: juntos ? maximo : LINEAS_HOJA_PROPIA
        }
    );

    if (juntos) {

        return [caja('contenido', arbol + informacion)];

    }

    return [
        caja('contenido', arbol),
        caja('contenido tiempo', informacion)
    ];

}


function htmlHito(foto, indice) {

    return caja(
        `hito${indice % 2 ? ' vuelta' : ''}`,
        caja('mitad', caja('foto', imagenOAve(foto.imagen))) +
        caja(
            'mitad texto',
            (foto.etiqueta ? `<span class="chapa">${escaparHtml(foto.etiqueta)}</span>` : '') +
            caja('fecha corta', escaparHtml(foto.fecha || 'Sin fecha')) +
            (foto.edad ? caja('edad corta', escaparHtml(foto.edad)) : '')
        ) +
        '<div class="brazo"></div><div class="punto"></div>'
    );

}


function paginasHistorial(fotos, nota) {

    const paginas = [];

    for (let i = 0; i < fotos.length; i += FOTOS_POR_PAGINA) {

        paginas.push(
            caja(
                'contenido tiempo',
                `<h2>Historial de fotos</h2>${i === 0 && nota ? caja('nota', nota) : ''}` +
                caja(
                    'linea',
                    '<div class="eje"></div>' +
                    fotos.slice(i, i + FOTOS_POR_PAGINA)
                        .map((foto, j) => htmlHito(foto, i + j))
                        .join('')
                )
            )
        );

    }

    return paginas;

}


function htmlPie({ nombre, ciudad, correo }, generada, numero, total) {

    return caja(
        'pie',
        caja(
            'quien',
            caja('corta', `<b>${escaparHtml(nombre)}</b>${ciudad ? ` · ${escaparHtml(ciudad)}` : ''}`) +
            (correo ? caja('corta', escaparHtml(correo)) : '')
        ) +
        caja(
            'cuando',
            `<div>Generada el ${escaparHtml(generada)}</div>` +
            (total > 1 ? `<div>Página ${numero} de ${total}</div>` : '')
        )
    );

}


/**
 * @param ficha           resultado de construirFicha()
 * @param imagenDestacada data:image/jpeg;base64,... o null
 * @param imagenesArbol   { ave, padre, madre }: data:image/jpeg;base64,... o null
 * @param fotos           Array<{ fecha, edad, etiqueta, imagen }> ya reducidas, en orden
 * @param fotosOmitidas   cuantas fotos del ave no se pudieron incluir; las
 *                        de los padres se avisan en su sitio
 */
export function construirHtmlFicha({
    ficha,
    imagenDestacada = null,
    imagenesArbol = {},
    fotos = [],
    fotosOmitidas = 0,
    generadoEn = new Date()
}) {

    const visibles = fotos.filter(foto => esImagenPermitida(foto.imagen));

    const nota = textoNotas({
        mostradas: visibles.length,
        total: ficha.totalFotos,
        omitidas: fotosOmitidas
    });

    // Sin linea de tiempo, el aviso de las fotos que faltan va en la portada.
    const portada = paginaPortada(ficha, imagenDestacada, visibles.length ? '' : nota);

    const banda = caja(
        'banda',
        caja('logo', SVG_MASCOTA) +
        caja('marca', 'MiCriadero') +
        caja(
            'lado',
            caja(
                'principal corta',
                escaparHtml([recortar(ficha.codigo, MAXIMO_CODIGO), ficha.raza].filter(Boolean).join(' · '))
            )
        )
    );

    const hojas = [
        portada.banda + portada.contenido,
        ...paginasPadres(ficha, imagenesArbol).map(contenido => banda + contenido),
        ...paginasHistorial(visibles, nota).map(contenido => banda + contenido)
    ];

    const generada = formatearFecha(fechaLocal(generadoEn));

    const paginas = hojas.map(
        (hoja, indice) =>
            '<section class="pagina"><div class="marco"><div class="hoja">' +
            hoja +
            htmlPie(ficha.criadero, generada, indice + 1, hojas.length) +
            '</div></div></section>'
    );

    return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">' +
        '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; ' +
        'img-src data:; font-src data:; style-src \'unsafe-inline\'">' +
        `<title>Ficha ${escaparHtml(ficha.codigo)}</title>` +
        `<style>${ESTILOS}</style></head><body>${paginas.join('')}</body></html>`;

}
