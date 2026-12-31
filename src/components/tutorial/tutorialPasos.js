// Lógica pura del tutorial guiado: pasos, hueco, globo, avance y navegación. No importa react-native.
// Todas las medidas son { x, y, ancho, alto }.

// Parámetros de ruta: abren la pantalla de ejemplo, sin red ni acciones reales.
export const PARAMS_NUEVA_AVE = { tutorial: true };
export const PARAMS_DETALLE_AVE = { aveId: 'ejemplo-tutorial', ejemploTutorial: true };

const NUEVA_AVE = { pestana: 'Aves', pantalla: 'NuevaAve', params: PARAMS_NUEVA_AVE };
const DETALLE_AVE = { pestana: 'Aves', pantalla: 'DetalleAve', params: PARAMS_DETALLE_AVE };

// `objetivo`: id registrado con useObjetivoTutorial; null = globo centrado sin hueco.
export const PASOS = [
    {
        id: 'bienvenida',
        destino: { pestana: 'Inicio' },
        objetivo: null,
        titulo: 'Conoce MiCriadero',
        texto: 'Te mostramos en un minuto dónde está cada cosa. Puedes saltar el recorrido cuando quieras.'
    },
    {
        id: 'inicio',
        destino: { pestana: 'Inicio' },
        objetivo: 'tab-inicio',
        titulo: 'Inicio',
        texto: 'Aquí ves el resumen de tu criadero: aves, jaulas y pendientes.'
    },
    {
        id: 'jaulas',
        destino: { pestana: 'Jaulas' },
        objetivo: 'tab-jaulas',
        titulo: 'Jaulas',
        texto: 'Crea tus jaulas y lleva su alimentación, bebida y limpieza.'
    },
    {
        id: 'aves',
        destino: { pestana: 'Aves' },
        objetivo: 'tab-aves',
        titulo: 'Aves',
        texto: 'Aquí están todas tus aves. Toca una para ver su ficha.'
    },
    {
        id: 'finanzas',
        destino: { pestana: 'Finanzas' },
        objetivo: 'tab-finanzas',
        titulo: 'Finanzas',
        texto: 'Anota tus ingresos y gastos, y mira cómo va tu negocio.'
    },
    {
        id: 'mas',
        destino: { pestana: 'Más' },
        objetivo: 'tab-mas',
        titulo: 'Más',
        texto: 'Configuración, producción de huevos, clientes, reportes, alertas y tu cuenta.'
    },
    {
        id: 'crear-ave',
        destino: { pestana: 'Aves' },
        objetivo: 'aves-nueva',
        titulo: 'Registra un ave',
        texto: 'Con este botón agregas un ave nueva a tu criadero.'
    },
    {
        id: 'foto-ave',
        destino: NUEVA_AVE,
        objetivo: 'nueva-ave-foto',
        titulo: 'Ponle una foto',
        texto: 'Usa la cámara o elige una de tu galería. Esa foto será el primer registro de su evolución.'
    },
    {
        id: 'evolucion',
        destino: DETALLE_AVE,
        objetivo: 'ave-evolucion',
        titulo: 'Evolución',
        texto: 'Esta es la ficha de un ave de ejemplo. En «Evolución» registras fotos y medidas para ver cómo crece.'
    },
    {
        id: 'ciclo-vida',
        destino: DETALLE_AVE,
        objetivo: 'ave-ciclo-vida',
        titulo: 'Ciclo de vida',
        texto: 'Una línea de tiempo con todo lo que le ha pasado a tu ave.'
    },
    {
        id: 'ficha-pdf',
        destino: DETALLE_AVE,
        objetivo: 'ave-ficha-pdf',
        titulo: 'Generar ficha PDF',
        texto: 'Crea un documento con los datos y las fotos del ave para compartirlo o guardarlo.'
    },
    {
        id: 'cierre',
        destino: { pestana: 'Inicio' },
        objetivo: 'tab-mas',
        titulo: '¡Eso es todo!',
        texto: 'Si quieres repetir el recorrido, entra en «Más» y toca «Ver tutorial de nuevo».'
    }
];

export function textoAvance(indice, total = PASOS.length) {
    return `${indice + 1} de ${total}`;
}

/** { indice, fin }: `fin` es true al avanzar desde el último paso (el índice ya no cambia). */
export function siguientePaso(indice, total = PASOS.length) {
    return indice >= total - 1 ? { indice, fin: true } : { indice: indice + 1, fin: false };
}

function rectanguloValido(r) {
    return (
        !!r &&
        [r.x, r.y, r.ancho, r.alto].every(Number.isFinite) &&
        r.ancho > 0 &&
        r.alto > 0
    );
}

/**
 * Hueco relativo a la capa, con `margen` alrededor y recortado a sus bordes. `objetivo` y `capa`
 * van en coordenadas de ventana. null si alguna medida no sirve o el objetivo queda fuera.
 */
export function calcularHueco({ objetivo, capa, margen = 6 }) {
    if (!rectanguloValido(objetivo) || !rectanguloValido(capa)) return null;
    const x = objetivo.x - capa.x;
    const y = objetivo.y - capa.y;
    if (x >= capa.ancho || y >= capa.alto || x + objetivo.ancho <= 0 || y + objetivo.alto <= 0) {
        return null;
    }
    const izquierda = Math.max(0, x - margen);
    const arriba = Math.max(0, y - margen);
    return {
        x: izquierda,
        y: arriba,
        ancho: Math.min(capa.ancho, x + objetivo.ancho + margen) - izquierda,
        alto: Math.min(capa.alto, y + objetivo.alto + margen) - arriba
    };
}

export function mismoHueco(a, b) {
    return (
        !!a &&
        !!b &&
        ['x', 'y', 'ancho', 'alto'].every(lado => Math.abs(a[lado] - b[lado]) < 1)
    );
}

/**
 * Caja { lado, left, top, ancho, alto } donde cabe el globo, siempre dentro de la pantalla:
 * debajo o encima del hueco (donde haya más sitio) o, si no hay `altoMinimo` en ninguno, en toda la
 * altura ('centro'). `alto` es el máximo del globo; si el texto no cabe, se desplaza por dentro.
 */
export function calcularGlobo({
    hueco,
    capa,
    insets = {},
    margen = 12,
    separacion = 12,
    altoMinimo = 220,
    anchoMaximo = 420
}) {
    const { top = 0, bottom = 0, left = 0, right = 0 } = insets;
    const minX = left + margen;
    const maxX = capa.ancho - right - margen;
    const minY = top + margen;
    const maxY = capa.alto - bottom - margen;
    const ancho = Math.max(0, Math.min(anchoMaximo, maxX - minX));
    const centroX = hueco ? hueco.x + hueco.ancho / 2 : (minX + maxX) / 2;
    const caja = {
        left: Math.max(minX, Math.min(centroX - ancho / 2, maxX - ancho)),
        ancho
    };

    if (hueco) {
        const inicioAbajo = Math.max(minY, hueco.y + hueco.alto + separacion);
        const abajo = maxY - inicioAbajo;
        const arriba = Math.min(maxY, hueco.y - separacion) - minY;
        if (Math.max(abajo, arriba) >= altoMinimo) {
            return abajo >= arriba
                ? { lado: 'abajo', ...caja, top: inicioAbajo, alto: abajo }
                : { lado: 'arriba', ...caja, top: minY, alto: arriba };
        }
    }
    return { lado: 'centro', ...caja, top: minY, alto: Math.max(0, maxY - minY) };
}

/**
 * Posición de desplazamiento que deja el objetivo cerca del borde superior de la ventana del
 * ScrollView. Las tres medidas van en coordenadas de ventana; null si alguna no sirve.
 */
export function calcularDesplazamiento({ objetivo, contenido, ventana }) {
    if (![objetivo, contenido, ventana].every(rectanguloValido)) return null;
    return Math.max(0, objetivo.y - contenido.y - ventana.alto * 0.12);
}

function cima(ruta) {
    const rutas = ruta?.state?.routes;
    return rutas?.length ? rutas[rutas.length - 1] : null;
}

function profundidad(ruta) {
    return ruta?.state?.routes?.length || 1;
}

/** true si la persona está en la raíz de Inicio (no se interrumpe otra pantalla). */
export function enRaizDeInicio(estado) {
    const ruta = estado?.routes?.[estado.index];
    return ruta?.name === 'Inicio' && profundidad(ruta) === 1;
}

/**
 * Acciones, en orden, para llegar a `destino` desde el estado raíz: { tipo: 'raiz' },
 * { tipo: 'pestana', nombre } y { tipo: 'abrir' | 'reemplazar', nombre, params }.
 */
export function accionesNavegacion(destino, estado) {
    const actual = estado?.routes?.[estado.index];
    const apilada = profundidad(actual) > 1;
    const acciones = [];

    if (actual?.name !== destino.pestana) {
        // Lo abierto en la pestaña que se deja (p. ej. el ave de ejemplo) se retira.
        if (apilada) acciones.push({ tipo: 'raiz' });
        acciones.push({ tipo: 'pestana', nombre: destino.pestana });
        if (destino.pantalla) {
            acciones.push({ tipo: 'abrir', nombre: destino.pantalla, params: destino.params });
        }
        return acciones;
    }
    if (!destino.pantalla) {
        return apilada ? [{ tipo: 'raiz' }] : [];
    }
    if (cima(actual)?.name !== destino.pantalla) {
        acciones.push({
            tipo: apilada ? 'reemplazar' : 'abrir',
            nombre: destino.pantalla,
            params: destino.params
        });
    }
    return acciones;
}

/**
 * Estado raíz con Inicio activo y cada pestaña en su pantalla principal. Conserva las claves para no
 * volver a montar las pantallas raíz. Devuelve el mismo objeto si ya estaba limpio.
 */
export function pilasLimpias(estado) {
    const indice = estado.routes.findIndex(ruta => ruta.name === 'Inicio');
    if (indice < 0) return estado;
    const limpio =
        estado.index === indice &&
        !(estado.history?.length > 1) &&
        estado.routes.every(ruta => profundidad(ruta) === 1);
    if (limpio) return estado;
    return {
        ...estado,
        index: indice,
        ...(estado.history
            ? { history: [{ type: 'route', key: estado.routes[indice].key }] }
            : null),
        routes: estado.routes.map(ruta =>
            profundidad(ruta) === 1
                ? ruta
                : { ...ruta, state: { ...ruta.state, index: 0, routes: [ruta.state.routes[0]] } }
        )
    };
}
