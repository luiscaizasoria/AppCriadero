/**
 * HTML A4 de la ficha de un ave (logica pura). Todo texto se escapa y solo se
 * admiten imagenes JPEG incrustadas: sin enlaces, scripts ni recursos externos.
 */

import {
    colors
} from '../../theme/colors';

import {
    formatearFecha
} from './fichaAveDatos';


const FOTOS_POR_FILA = 3;

const PREFIJO_JPEG = 'data:image/jpeg;base64,';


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


function fechaLocal(fecha) {

    const dos = numero => String(numero).padStart(2, '0');

    return formatearFecha(
        `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`
    );

}


const ESTILOS = `
@page { size: A4; margin: 14mm 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: sans-serif; font-size: 12px; line-height: 1.45; color: ${colors.text}; }
.encabezado { background: ${colors.primary}; color: ${colors.white}; border-radius: 12px; padding: 14px 18px; }
.encabezado .criadero { font-size: 20px; font-weight: bold; }
.titulo { margin: 16px 0 10px; }
.titulo .codigo { font-size: 26px; font-weight: bold; color: ${colors.primaryDark}; }
.titulo .raza { font-size: 14px; color: ${colors.textSecondary}; }
h2 { font-size: 15px; color: ${colors.primaryDark}; margin: 18px 0 8px; break-after: avoid; page-break-after: avoid; }
.bloque { break-inside: avoid; page-break-inside: avoid; }
.principal { display: table; width: 100%; table-layout: fixed; }
.principal > div { display: table-cell; vertical-align: top; }
.principal .foto { width: 42%; padding-right: 14px; }
.destacada { display: block; width: 100%; max-height: 300px; object-fit: contain; border-radius: 12px; background: ${colors.surfaceAlt}; }
.sin-foto { border: 1px dashed ${colors.border}; border-radius: 12px; padding: 60px 10px; text-align: center; color: ${colors.textSecondary}; }
table { width: 100%; border-collapse: collapse; }
tr { break-inside: avoid; page-break-inside: avoid; }
td { padding: 6px 8px; border-bottom: 1px solid ${colors.borderSoft}; vertical-align: top; overflow-wrap: anywhere; }
td.etiqueta { width: 42%; color: ${colors.textSecondary}; }
td.valor { font-weight: bold; white-space: pre-line; }
.arbol { text-align: center; }
.persona { display: inline-block; width: 44%; border: 1px solid ${colors.borderSoft}; background: ${colors.surfaceAlt}; border-radius: 12px; padding: 8px; overflow-wrap: anywhere; vertical-align: top; }
.persona .rotulo { font-size: 11px; color: ${colors.textSecondary}; }
.persona .nombre { font-size: 14px; font-weight: bold; color: ${colors.primaryDark}; }
.ramas { width: 47%; height: 12px; margin: 0 auto; border: 2px solid ${colors.kinship}; border-top: 0; }
.tronco { width: 2px; height: 12px; margin: 0 auto; background: ${colors.kinship}; }
.fila { display: table; width: 100%; table-layout: fixed; border-spacing: 8px 0; margin-bottom: 8px; break-inside: avoid; page-break-inside: avoid; }
.celda { display: table-cell; width: 33.33%; text-align: center; }
.tarjeta { border: 1px solid ${colors.borderSoft}; border-radius: 10px; padding: 6px; }
.tarjeta img { display: block; width: 100%; height: 170px; object-fit: contain; background: ${colors.surfaceAlt}; border-radius: 6px; }
.fecha { margin-top: 4px; color: ${colors.textSecondary}; }
.nota { color: ${colors.textSecondary}; margin: 4px 0; }
.pie { margin-top: 18px; padding-top: 8px; border-top: 1px solid ${colors.borderSoft}; color: ${colors.textSecondary}; font-size: 11px; text-align: center; }
`;


function htmlPersona(persona) {

    return `<div class="persona"><div class="rotulo">${escaparHtml(persona.rotulo)}</div>` +
        `<div class="nombre">${escaparHtml(persona.codigo)}</div>` +
        (persona.raza ? `<div>${escaparHtml(persona.raza)}</div>` : '') +
        '</div>';

}


function htmlFotos(fotos) {

    const filas = [];

    for (let i = 0; i < fotos.length; i += FOTOS_POR_FILA) {

        const celdas = fotos.slice(i, i + FOTOS_POR_FILA).map(
            foto =>
                `<div class="celda"><div class="tarjeta"><img src="${foto.imagen}" alt="">` +
                `<div class="fecha">${escaparHtml(foto.fecha || 'Sin fecha')}</div></div></div>`
        );

        while (celdas.length < FOTOS_POR_FILA) {

            celdas.push('<div class="celda"></div>');

        }

        filas.push(`<div class="fila">${celdas.join('')}</div>`);

    }

    return filas.join('');

}


function htmlNotas({ mostradas, total, omitidas }) {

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

    return notas.map(nota => `<p class="nota">${nota}</p>`).join('');

}


/**
 * @param ficha           resultado de construirFicha()
 * @param imagenDestacada data:image/jpeg;base64,... o null
 * @param fotos           Array<{ fecha, imagen }> ya reducidas, en orden
 * @param fotosOmitidas   cuantas fotos elegidas no se pudieron incluir
 */
export function construirHtmlFicha({
    ficha,
    imagenDestacada = null,
    fotos = [],
    fotosOmitidas = 0,
    generadoEn = new Date()
}) {

    const visibles = fotos.filter(foto => esImagenPermitida(foto.imagen));

    const { criadero } = ficha;

    const foto = esImagenPermitida(imagenDestacada)
        ? `<img class="destacada" src="${imagenDestacada}" alt="">`
        : '<div class="sin-foto">Sin fotografía</div>';

    const filas = ficha.datos.map(
        ({ etiqueta, valor }) =>
            `<tr><td class="etiqueta">${escaparHtml(etiqueta)}</td>` +
            `<td class="valor">${escaparHtml(valor)}</td></tr>`
    ).join('');

    const notas = htmlNotas({
        mostradas: visibles.length,
        total: ficha.totalFotos,
        omitidas: fotosOmitidas
    });

    return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">' +
        '<meta http-equiv="Content-Security-Policy" ' +
        'content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'">' +
        `<title>Ficha ${escaparHtml(ficha.codigo)}</title>` +
        `<style>${ESTILOS}</style></head><body>` +

        '<div class="encabezado bloque">' +
        `<div class="criadero">${escaparHtml(criadero.nombre)}</div>` +
        (criadero.ciudad ? `<div>${escaparHtml(criadero.ciudad)}</div>` : '') +
        (criadero.correo ? `<div>${escaparHtml(criadero.correo)}</div>` : '') +
        '</div>' +

        '<div class="titulo bloque">' +
        `<div class="codigo">${escaparHtml(ficha.codigo)}</div>` +
        (ficha.raza ? `<div class="raza">${escaparHtml(ficha.raza)}</div>` : '') +
        '</div>' +

        `<div class="principal"><div class="foto">${foto}</div>` +
        `<div><table>${filas}</table></div></div>` +

        '<div class="bloque"><h2>Padres</h2><div class="arbol">' +
        `${htmlPersona(ficha.padre)} ${htmlPersona(ficha.madre)}` +
        '<div class="ramas"></div><div class="tronco"></div>' +
        `${htmlPersona({ rotulo: 'Ave', codigo: ficha.codigo, raza: ficha.raza })}` +
        '</div></div>' +

        (
            visibles.length || notas
                ? `<h2>Historial de fotos</h2>${notas}${htmlFotos(visibles)}`
                : ''
        ) +

        `<div class="pie bloque">Ficha generada el ${fechaLocal(generadoEn)} con MiCriadero.</div>` +
        '</body></html>';

}
