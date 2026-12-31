// Textos de la ficha en PDF (puro, sin react-native).

/** Avance que envía generarFichaAve: { paso: 'datos' | 'fotos' | 'pdf', hechas, total }. */
export function textoProgresoFicha({ paso, hechas = 0, total = 0 }) {
    if (paso === 'pdf') return 'Creando el PDF…';
    if (paso === 'fotos' && total > 0) {
        return `Preparando fotos ${Math.min(hechas + 1, total)} de ${total}…`;
    }
    return 'Preparando la ficha…';
}

/** null si no falta ninguna foto. */
export function textoFotosOmitidas(cantidad) {
    if (!(cantidad > 0)) return null;
    return cantidad === 1
        ? 'No se pudo incluir 1 foto. Revisa tu internet y genera la ficha de nuevo si la necesitas.'
        : `No se pudieron incluir ${cantidad} fotos. Revisa tu internet y genera la ficha de nuevo si las necesitas.`;
}
