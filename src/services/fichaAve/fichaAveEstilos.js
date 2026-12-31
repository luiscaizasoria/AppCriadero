/**
 * Hoja de estilos de la ficha en PDF (logica pura). Todo se mide en milimetros:
 * cada `.pagina` es una hoja A4 y las alturas suman menos que ella, asi que el
 * numero de paginas lo decide fichaAveHtml.js y no la vista web.
 *
 * Las sombras no llevan desenfoque: al imprimir, un desenfoque se convierte en
 * una imagen de baja resolucion.
 */

import {
    colors
} from '../../theme/colors';

import {
    FUENTES_FICHA
} from './fichaAveFuentes';


const DEGRADADO = `linear-gradient(120deg, ${colors.gradienteCabecera.join(', ')})`;

const DEGRADADO_VIVO =
    `linear-gradient(135deg, ${colors.primary}, ${colors.secondary} 55%, ${colors.coral})`;

const SOMBRA = '0 0.3mm 0 0.1mm rgba(63,29,143,0.05), 0 0.9mm 0 rgba(63,29,143,0.08)';

const TITULOS = "'Fredoka', sans-serif";

const CUERPO = "'Nunito', sans-serif";


const FUENTES = FUENTES_FICHA.map(
    ({ familia, peso, base64 }) =>
        `@font-face { font-family: '${familia}'; font-weight: ${peso}; font-style: normal; ` +
        `font-display: swap;src: url(data:font/woff2;base64,${base64}) format('woff2'); }`
).join('\n');


export const ESTILOS = `
${FUENTES}
@page { size: A4; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { background: ${colors.white}; }
body { font-family: ${CUERPO}; font-size: 3.6mm; line-height: 1.35; color: ${colors.text}; }
svg { display: block; width: 100%; height: 100%; }
.corta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* 296 mm y no 297: con el redondeo de la vista web saldria una hoja en blanco. */
.pagina { width: 100%; max-width: 210mm; height: 296mm; padding: 6mm; overflow: hidden; break-inside: avoid; page-break-inside: avoid; }
.pagina + .pagina { break-before: page; page-break-before: always; }
.marco { height: 284mm; padding: 0.8mm; border-radius: 6mm; background: ${DEGRADADO_VIVO}; }
.hoja { height: 282.4mm; border-radius: 5.2mm; background: ${colors.white}; overflow: hidden; display: flex; flex-direction: column; }
.contenido { flex: 1 1 0; min-height: 0; padding: 0 10mm; overflow: hidden; display: flex; flex-direction: column; justify-content: space-evenly; }
.contenido > * { flex: none; }

.banda { flex: none; height: 15mm; padding: 0 10mm; background: ${DEGRADADO}; color: ${colors.white}; display: flex; align-items: center; }
.banda .logo { flex: none; width: 10mm; height: 10mm; padding: 1mm; border-radius: 50%; background: ${colors.white}; }
.banda .marca { flex: none; margin-left: 3mm; font-family: ${TITULOS}; font-weight: 700; font-size: 5mm; }
.banda .lado { flex: 1 1 0; min-width: 0; margin-left: 8mm; text-align: right; }
.banda .principal { font-family: ${TITULOS}; font-weight: 600; font-size: 4.4mm; }
.banda.grande { height: 25mm; }
.banda.grande .logo { width: 18mm; height: 18mm; padding: 1.6mm; }
.banda.grande .marca { font-size: 8mm; }
.banda.grande .principal { font-size: 5.6mm; }

.pie { flex: none; height: 14mm; margin: 0 10mm; border-top: 0.3mm solid ${colors.borderSoft}; display: flex; align-items: center; font-size: 3mm; color: ${colors.textSecondary}; }
.pie .quien { flex: 1 1 0; min-width: 0; margin-right: 6mm; }
.pie .cuando { flex: none; text-align: right; }
.pie b { color: ${colors.primaryDark}; }

.titulo { text-align: center; }
.titulo .previo { font-size: 3.2mm; font-weight: 700; letter-spacing: 0.9mm; text-transform: uppercase; color: ${colors.secondary}; line-height: 4mm; }
.titulo h1 { font-family: ${TITULOS}; font-weight: 700; font-size: 9mm; line-height: 10mm; color: ${colors.primaryDark}; }
.titulo .adorno { width: 66mm; height: 4.4mm; margin: 0.6mm auto 0; }
h2 { height: 9mm; font-family: ${TITULOS}; font-weight: 700; font-size: 6.4mm; line-height: 9mm; color: ${colors.primaryDark}; display: flex; align-items: center; }
h2::after { content: ''; flex: 1 1 0; height: 0.5mm; margin-left: 4mm; border-radius: 1mm; background: ${DEGRADADO}; }

/* Portada */
.zona-foto { display: flex; align-items: center; justify-content: center; }
.zona-foto.alta { height: 116mm; }
.zona-foto.media { height: 106mm; }
.zona-foto.baja { height: 92mm; }
.marco-foto { flex: none; padding: 2.4mm; border-radius: 6mm; background: ${DEGRADADO_VIVO}; }
.marco-foto > div { padding: 1.2mm; border-radius: 4.4mm; background: ${colors.white}; }
.marco-foto img { display: block; width: auto; height: auto; max-width: 150mm; border-radius: 3.4mm; }
.alta .marco-foto img { max-height: 108mm; }
.media .marco-foto img { max-height: 98mm; }
.baja .marco-foto img { max-height: 84mm; }
.marco-foto .dibujo { width: 104mm; height: 84mm; padding: 5mm 0 4mm; border-radius: 3.4mm; background: linear-gradient(160deg, ${colors.gradienteFondo.join(', ')}); text-align: center; color: ${colors.textSecondary}; font-size: 3.4mm; }
.marco-foto .dibujo svg { height: 68mm; }
.identidad { text-align: center; }
.codigo { height: 15mm; line-height: 15mm; font-family: ${TITULOS}; font-weight: 700; color: ${colors.primaryDark}; }
.codigo.c1 { font-size: 14mm; }
.codigo.c2 { font-size: 10.5mm; }
.codigo.c3 { font-size: 7.6mm; }
.codigo.c4 { font-size: 5.6mm; }
.etiquetas { display: flex; justify-content: center; margin-top: 1.6mm; }
.etiqueta { flex: 0 1 auto; min-width: 0; margin: 0 1.4mm; padding: 0 4.4mm; height: 7mm; line-height: 7mm; border-radius: 3.5mm; font-weight: 700; font-size: 3.7mm; background: ${colors.primarySoft}; color: ${colors.primaryDark}; }
.etiqueta.raza { height: 8.4mm; line-height: 8.4mm; border-radius: 4.2mm; padding: 0 7mm; font-family: ${TITULOS}; font-weight: 600; font-size: 4.8mm; background: ${DEGRADADO}; color: ${colors.white}; }
.etiqueta.ACTIVA { background: ${colors.successSoft}; color: ${colors.successText}; }
.etiqueta.VENDIDA { background: ${colors.infoSoft}; color: ${colors.infoText}; }
.etiqueta.FALLECIDA { background: ${colors.disabledBg}; color: ${colors.disabledText}; }

/* Tarjetas de datos: 17 mm fijos, con el valor en dos lineas como mucho. */
.tarjetas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2.4mm 3mm; }
.tarjetas.cuatro { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.tarjeta { height: 17mm; padding: 0 2.4mm; border: 0.25mm solid ${colors.borderSoft}; border-radius: 3mm; background: ${colors.white}; box-shadow: ${SOMBRA}; display: flex; align-items: center; overflow: hidden; }
.icono { flex: none; width: 9mm; height: 9mm; padding: 2mm; border-radius: 50%; background: ${colors.primary}; color: ${colors.white}; }
.icono.t1 { background: ${colors.turquesa}; color: ${colors.text}; }
.icono.t2 { background: ${colors.turquesaProfundo}; }
.icono.t3 { background: ${colors.coral}; }
.icono.t4 { background: ${colors.secondary}; }
.tarjeta .textos { flex: 1 1 0; min-width: 0; margin-left: 2.4mm; }
.rotulo { font-size: 2.9mm; line-height: 3.8mm; color: ${colors.textSecondary}; }
.valor { font-weight: 700; font-size: 3.9mm; line-height: 4.6mm; max-height: 9.2mm; overflow: hidden; word-break: break-word; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.cuatro .tarjeta { padding: 0 1.8mm; }
.cuatro .icono { width: 8mm; height: 8mm; padding: 1.8mm; }
.cuatro .textos { margin-left: 1.8mm; }
.cuatro .valor { font-size: 3.6mm; }

/* Padres */
.padres { display: flex; justify-content: space-between; }
.persona { text-align: center; }
.padres .persona { width: 80mm; height: 63mm; padding-top: 3mm; border: 0.25mm solid ${colors.borderSoft}; border-radius: 4mm; background: ${colors.surfaceAlt}; box-shadow: ${SOMBRA}; overflow: hidden; }
.circulo { width: 35mm; height: 35mm; margin: 0 auto; padding: 1mm; border-radius: 50%; background: ${DEGRADADO_VIVO}; }
.circulo > div { height: 100%; padding: 0.8mm; border-radius: 50%; background: ${colors.white}; }
.circulo img, .circulo .dibujo { display: block; width: 100%; height: 100%; border-radius: 50%; }
.circulo img { object-fit: cover; object-position: 50% 35%; }
.circulo .dibujo { padding: 4mm; background: ${colors.fondoB}; }
.circulo .falta { font-size: 2.5mm; line-height: 2.9mm; color: ${colors.textSecondary}; }
.circulo .falta svg { height: 17mm; }
.persona .cinta { display: inline-block; max-width: 100%; vertical-align: top; height: 5.4mm; line-height: 5.4mm; margin-top: 1.4mm; padding: 0 3.4mm; border-radius: 2.7mm; background: ${colors.white}; color: ${colors.primaryDark}; font-weight: 700; font-size: 3.1mm; }
.persona .nombre { padding: 0 2mm; font-family: ${TITULOS}; font-weight: 700; font-size: 5.8mm; line-height: 7mm; color: ${colors.primaryDark}; }
.persona .nombre.largo { font-size: 3.8mm; }
.persona .detalle { padding: 0 2mm; font-size: 3.2mm; line-height: 4.4mm; color: ${colors.textSecondary}; }
.persona.desconocida { background: ${colors.white}; border-style: dashed; border-color: ${colors.disabledBorder}; box-shadow: none; }
.desconocida .circulo { background: ${colors.disabledBorder}; }
.desconocida .dibujo { background: ${colors.disabledBg}; }
.desconocida .dibujo svg { opacity: 0.3; }
.desconocida .nombre { color: ${colors.disabledText}; }
.ramas { width: 176mm; height: 13mm; }
.hija .circulo { width: 40mm; height: 40mm; padding: 1.2mm; }
.hija .nombre { font-size: 7.4mm; line-height: 8.6mm; }
.hija .nombre.largo { font-size: 4.6mm; }

/* Informacion adicional */
.informacion > * + * { margin-top: 3mm; }
.panel { padding: 2.6mm 4mm; border: 0.25mm solid ${colors.borderSoft}; border-radius: 3mm; background: ${colors.white}; box-shadow: ${SOMBRA}; }
.panel .cabeza { height: 5mm; line-height: 5mm; font-weight: 700; font-size: 3.4mm; color: ${colors.primary}; display: flex; align-items: center; }
.panel .cabeza svg { flex: none; width: 4.4mm; height: 4.4mm; margin-right: 1.6mm; }
.codigos { max-height: 14mm; overflow: hidden; }
.codigos span { display: inline-block; height: 5.6mm; line-height: 5.6mm; margin: 1.2mm 1.6mm 0 0; padding: 0 2.6mm; border-radius: 2.8mm; background: ${colors.primarySoft}; color: ${colors.primaryDark}; font-weight: 700; font-size: 3.2mm; vertical-align: top; }
.codigos .mas { background: none; padding: 0; color: ${colors.textSecondary}; }
.parrafo { margin-top: 0.8mm; font-size: 3.6mm; line-height: 5.2mm; white-space: pre-line; overflow: hidden; word-break: break-word; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; }

/* Linea de tiempo: tres fotos por hoja, a un lado y otro del eje. */
.contenido.tiempo { justify-content: flex-start; padding-top: 3mm; }
.nota { height: 5mm; line-height: 5mm; font-size: 3.2mm; color: ${colors.textSecondary}; }
.identidad + .nota, .nota.aviso { text-align: center; }
.linea { position: relative; margin-top: 2mm; }
.linea .eje { position: absolute; top: 0; bottom: 0; left: 50%; width: 1mm; margin-left: -0.5mm; border-radius: 0.5mm; background: linear-gradient(180deg, ${colors.primary}, ${colors.secondary}); }
.hito { position: relative; height: 73mm; display: flex; align-items: center; }
.hito.vuelta { flex-direction: row-reverse; }
.hito .mitad { flex: none; width: 50%; padding: 0 7mm 0 0; display: flex; justify-content: flex-end; }
.hito .mitad.texto { display: block; padding: 0 0 0 7mm; text-align: left; }
.hito.vuelta .mitad { padding: 0 0 0 7mm; justify-content: flex-start; }
.hito.vuelta .mitad.texto { padding: 0 7mm 0 0; text-align: right; }
.hito .punto { position: absolute; top: 50%; left: 50%; width: 6mm; height: 6mm; margin: -3mm 0 0 -3mm; border-radius: 50%; border: 1.2mm solid ${colors.white}; background: ${colors.coral}; }
.hito .brazo { position: absolute; top: 50%; left: 50%; width: 7mm; height: 0.6mm; margin: -0.3mm 0 0 -7mm; background: ${colors.secondary}; }
.hito.vuelta .brazo { margin-left: 0; }
.foto { flex: none; padding: 1.4mm; border: 0.25mm solid ${colors.borderSoft}; border-radius: 3.6mm; background: ${colors.white}; box-shadow: ${SOMBRA}; }
.foto img { display: block; width: auto; height: auto; max-width: 77mm; max-height: 66mm; border-radius: 2.6mm; }
.hito .chapa { display: inline-block; height: 6mm; line-height: 6mm; margin-bottom: 1.6mm; padding: 0 3.4mm; border-radius: 3mm; background: ${DEGRADADO}; color: ${colors.white}; font-weight: 700; font-size: 3.2mm; }
.hito .fecha { font-family: ${TITULOS}; font-weight: 700; font-size: 8.4mm; line-height: 10mm; color: ${colors.primaryDark}; }
.hito .edad { margin-top: 1mm; font-weight: 700; font-size: 4.4mm; line-height: 5.6mm; color: ${colors.turquesaProfundo}; }
`;
