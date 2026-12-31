/**
 * Fechas y edades de la ficha en PDF (logica pura). formatearFecha() y
 * calcularEdad() solo miran la parte AAAA-MM-DD: una fecha con hora (fotos,
 * registro, baja) esta en UTC y se pasa antes por diaLocal(), que da el dia del
 * telefono.
 */

const MESES = [
    'ene', 'feb', 'mar', 'abr', 'may', 'jun',
    'jul', 'ago', 'sep', 'oct', 'nov', 'dic'
];

const DIA_MS = 86400000;

const dos = numero => String(numero).padStart(2, '0');


/** { anio, mes, dia } de una fecha que existe en el calendario; si no, null. */
function partesDeFecha(fecha) {

    const partes = String(fecha ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);

    if (!partes) {

        return null;

    }

    const [anio, mes, dia] = partes.slice(1).map(Number);

    return mes >= 1 && mes <= 12 && dia >= 1 && dia <= diasDelMes(anio, mes)
        ? { anio, mes, dia }
        : null;

}


function diasDelMes(anio, mes) {

    return new Date(Date.UTC(anio, mes, 0)).getUTCDate();

}


/** Date -> «AAAA-MM-DD» segun el reloj del telefono. */
export function fechaLocal(fecha) {

    return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;

}


const CON_HORA =
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2})?(\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;


/**
 * Milisegundos de una fecha con hora; sin zona, es UTC (CURRENT_TIMESTAMP de
 * SQLite). null si no lleva hora o no es valida.
 */
export function instanteDeFecha(fecha) {

    const texto = String(fecha ?? '').trim();

    const partes = texto.match(CON_HORA);

    if (!partes || !partesDeFecha(texto)) {

        return null;

    }

    const [, dia, hora, segundos = ':00', decimales = '', zona = 'Z'] = partes;

    const zonaIso = zona.length === 5
        ? `${zona.slice(0, 3)}:${zona.slice(3)}`
        : zona.toUpperCase();

    const valor = Date.parse(
        `${dia}T${hora}${segundos}.${decimales.slice(1, 4).padEnd(3, '0')}${zonaIso}`
    );

    return Number.isFinite(valor) ? valor : null;

}


/** Fecha con hora -> «AAAA-MM-DD» del telefono; lo demas queda igual. */
export function diaLocal(fecha) {

    const instante = instanteDeFecha(fecha);

    return instante === null ? fecha : fechaLocal(new Date(instante));

}


/**
 * Dia que eligio la persona (nacimiento e ingreso). La app guarda solo
 * AAAA-MM-DD; si llegara como medianoche UTC, sigue siendo ese dia.
 */
export function diaElegido(fecha) {

    return /[ T]00:00(:00(\.0+)?)?\s*(Z|[+-]00:?00)?$/i.test(String(fecha ?? '').trim())
        ? String(fecha).trim().slice(0, 10)
        : diaLocal(fecha);

}


/**
 * «2026-12-15...» -> «15 dic 2026». Un texto que no es una fecha se devuelve tal
 * cual, y uno vacio como null.
 */
export function formatearFecha(fecha) {

    const texto = String(fecha ?? '').trim();

    const partes = partesDeFecha(texto);

    return partes
        ? `${partes.dia} ${MESES[partes.mes - 1]} ${partes.anio}`
        : texto || null;

}


const contar = (numero, uno, varios) =>
    `${numero} ${numero === 1 ? uno : varios}`;


/**
 * Edad por calendario: «Recién nacida» el mismo dia, dias hasta el primer mes,
 * meses hasta el primer año y despues años y meses. null si falta una fecha, no
 * es valida o el resultado seria negativo.
 */
export function calcularEdad(desde, hasta) {

    const a = partesDeFecha(desde);

    const b = partesDeFecha(hasta);

    if (!a || !b) {

        return null;

    }

    const dias = Math.round(
        (Date.UTC(b.anio, b.mes - 1, b.dia) - Date.UTC(a.anio, a.mes - 1, a.dia)) / DIA_MS
    );

    if (dias < 0) {

        return null;

    }

    const total =
        (b.anio - a.anio) * 12 + b.mes - a.mes - (b.dia < a.dia ? 1 : 0);

    if (total < 1) {

        return dias === 0 ? 'Recién nacida' : contar(dias, 'día', 'días');

    }

    const anios = Math.floor(total / 12);

    const meses = total % 12;

    return [
        anios ? contar(anios, 'año', 'años') : null,
        meses ? contar(meses, 'mes', 'meses') : null
    ]
        .filter(Boolean)
        .join(' y ');

}


/** Resta meses; si el dia no existe en el mes de llegada, usa su ultimo dia. */
function restarMeses(fecha, meses) {

    const partes = partesDeFecha(fecha);

    if (!partes) {

        return null;

    }

    const indice = partes.anio * 12 + partes.mes - 1 - meses;

    const anio = Math.floor(indice / 12);

    const mes = indice - anio * 12 + 1;

    return `${String(anio).padStart(4, '0')}-${dos(mes)}-` +
        dos(Math.min(partes.dia, diasDelMes(anio, mes)));

}


/**
 * Desde cuando se cuenta la edad: el nacimiento o, en un ave comprada sin esa
 * fecha, el ingreso menos los meses que tenia. En una comprada siempre es
 * aproximada: el nacimiento que guarda NuevaAveScreen es ese mismo calculo.
 * null si no se sabe.
 */
function origenDeEdad(ave) {

    const nacimiento = diaElegido(ave?.fecha_nacimiento);

    if (partesDeFecha(nacimiento)) {

        return { desde: nacimiento, aproximada: ave.origen === 'COMPRADA' };

    }

    const meses = ave?.edad_meses_compra;

    if (
        ave?.origen !== 'COMPRADA' ||
        meses === null ||
        meses === undefined ||
        String(meses).trim() === '' ||
        !Number.isInteger(Number(meses)) ||
        Number(meses) < 0
    ) {

        return null;

    }

    const desde = restarMeses(diaElegido(ave.fecha_ingreso), Number(meses));

    return desde ? { desde, aproximada: true } : null;

}


/**
 * Edad del ave en una fecha (con hora, cuenta el dia del telefono), con
 * «(aprox.)» si es estimada; null si no se sabe.
 */
export function edadDelAve(ave, hasta) {

    const origen = origenDeEdad(ave);

    const edad = origen ? calcularEdad(origen.desde, diaLocal(hasta)) : null;

    return edad && origen.aproximada ? `${edad} (aprox.)` : edad;

}
