/**
 * Dibujos SVG en linea de la ficha en PDF (logica pura, sin datos del usuario).
 * Sin xmlns: dentro de HTML no hace falta.
 */

import {
    colors
} from '../../theme/colors';


const NARANJA = '#FF8A1F';


/** Las mismas formas que src/components/Mascota.js. */
export const SVG_MASCOTA =
    '<svg viewBox="0 0 100 100">' +
    `<path d="M42 82 L42 94 M36 94 L48 94 M60 82 L60 94 M54 94 L66 94" stroke="${NARANJA}" stroke-width="4" stroke-linecap="round" fill="none"/>` +
    `<ellipse cx="42" cy="22" rx="6" ry="9" fill="${colors.coral}"/>` +
    `<ellipse cx="52" cy="19" rx="6" ry="10" fill="${colors.coral}"/>` +
    `<ellipse cx="62" cy="23" rx="5" ry="8" fill="${colors.coral}"/>` +
    `<ellipse cx="50" cy="56" rx="32" ry="28" fill="${colors.turquesa}"/>` +
    '<ellipse cx="46" cy="66" rx="18" ry="14" fill="#FFFFFF" opacity="0.35"/>' +
    '<path d="M26 54 Q36 44 44 58 Q36 72 24 66 Z" fill="#0E9AA0"/>' +
    '<circle cx="64" cy="46" r="7" fill="#FFFFFF"/>' +
    `<circle cx="66" cy="46" r="3.5" fill="${colors.text}"/>` +
    `<path d="M79 50 L95 56 L79 62 Z" fill="${NARANJA}"/>` +
    '</svg>';


/** Ave de perfil para la portada y el arbol cuando no hay foto. */
export const SVG_AVE =
    '<svg viewBox="0 0 120 120">' +
    `<path d="M60 90 L60 108 M54 108 L67 108 M72 90 L72 108 M66 108 L79 108" stroke="${NARANJA}" stroke-width="3" stroke-linecap="round" fill="none"/>` +
    `<path d="M46 76 C30 80 13 71 7 53 C21 57 37 59 52 65 Z" fill="${colors.turquesa}"/>` +
    `<path d="M46 71 C29 66 14 49 17 25 C27 35 42 43 54 59 Z" fill="${colors.turquesaProfundo}"/>` +
    `<path d="M48 67 C38 54 33 34 42 15 C49 29 56 43 60 58 Z" fill="${colors.secondary}"/>` +
    `<circle cx="80" cy="24" r="4.6" fill="${colors.coral}"/>` +
    `<circle cx="86" cy="21" r="5" fill="${colors.coral}"/>` +
    `<circle cx="92" cy="24" r="4.2" fill="${colors.coral}"/>` +
    `<path d="M95 31 L107 35 L95 39 Z" fill="${NARANJA}"/>` +
    `<ellipse cx="94" cy="44" rx="3.4" ry="5.4" fill="${colors.coral}"/>` +
    `<path d="M40 66 C46 56 62 58 70 50 C74 44 74 36 78 30 C82 24 92 24 95 31 C98 40 97 54 94 66 C90 84 76 94 62 93 C46 92 36 80 40 66 Z" fill="${colors.primary}"/>` +
    '<path d="M50 68 C59 62 74 64 79 74 C72 84 58 86 49 78 C53 77 52 72 50 68 Z" fill="#FFFFFF" opacity="0.3"/>' +
    '<circle cx="87.5" cy="33" r="2.9" fill="#FFFFFF"/>' +
    `<circle cx="88.3" cy="33" r="1.5" fill="${colors.text}"/>` +
    '</svg>';


/** Trazo bajo el titulo: linea, rombo y linea. */
export const SVG_ADORNO =
    '<svg viewBox="0 0 90 6">' +
    `<path d="M4 3 L36 3" stroke="${colors.primary}" stroke-width="0.7" stroke-linecap="round"/>` +
    `<path d="M54 3 L86 3" stroke="${colors.secondary}" stroke-width="0.7" stroke-linecap="round"/>` +
    `<path d="M45 0.4 L47.6 3 L45 5.6 L42.4 3 Z" fill="${colors.coral}"/>` +
    `<circle cx="39" cy="3" r="0.9" fill="${colors.turquesa}"/>` +
    `<circle cx="51" cy="3" r="0.9" fill="${colors.turquesa}"/>` +
    '</svg>';


/**
 * Une el centro de las dos tarjetas de los padres (40 y 136) con el del ave (88),
 * en milimetros: el dibujo mide lo mismo que en el papel.
 */
export const SVG_RAMAS =
    '<svg viewBox="0 0 176 13">' +
    `<path d="M40 0 L40 3 Q40 6.5 43.5 6.5 L132.5 6.5 Q136 6.5 136 3 L136 0 M88 6.5 L88 13" stroke="${colors.kinship}" stroke-width="0.8" fill="none"/>` +
    `<circle cx="88" cy="6.5" r="2" fill="${colors.coral}"/>` +
    '</svg>';


const TRAZOS = {
    nombre: '<path d="M4 5h9l7 7-8 8-8-8z"/><circle cx="8.5" cy="9.5" r="1.2"/>',
    macho: '<circle cx="10" cy="14" r="5.5"/><path d="M14 10l6-6M15 4h5v5"/>',
    hembra: '<circle cx="12" cy="9" r="5.5"/><path d="M12 14.5V22M8.5 18.5h7"/>',
    sexo: '<circle cx="12" cy="12" r="5"/><path d="M12 2v5M12 17v5M9 20h6"/>',
    nacimiento: '<path d="M12 3c4 0 7 6 7 10.5a7 7 0 0 1-14 0C5 9 8 3 12 3z"/><path d="M5.5 13l3-2 3 2.5 3.5-2.5 3.5 2"/>',
    origen: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>',
    edadIngreso: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
    ingreso: '<path d="M14 4h5v16h-5M4 12h11M11 8l4 4-4 4"/>',
    procedencia: '<path d="M3.500 11.500L12 4l8.500 7.500M6 9.500V20h12V9.500M10 20v-5.500h4V20"/>',
    peso: '<path d="M6 9h12l2.500 11h-17z"/><circle cx="12" cy="6" r="2.500"/>',
    altura: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>',
    largo: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>',
    edad: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
    estado: '<circle cx="12" cy="12" r="9"/><path d="M8 12.500l2.800 2.800L16.200 9.500"/>',
    registro: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8.500 3v4M15.500 3v4"/>',
    hijos: '<circle cx="12" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M12 9v3M6 15v-3h12v3"/>',
    hermanos: '<circle cx="8.500" cy="8" r="3.500"/><circle cx="16.500" cy="9" r="2.800"/><path d="M2.500 20c0-4 2.500-6.500 6-6.500s6 2.500 6 6.500M16.500 14.500c3 0 5 2 5 5.500"/>',
    caracteristicas: '<path d="M20 4C11 4 6 9 6 17M6 17c8 0 13-4 14-13M4 21l2-4M6 17l7-7"/>'
};


export function icono(nombre) {

    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
        `stroke-linecap="round" stroke-linejoin="round">${TRAZOS[nombre] || TRAZOS.registro}</svg>`;

}
