import { useEffect, useRef } from 'react';
import { calcularDesplazamiento, calcularHueco, mismoHueco } from './tutorialPasos';

// Elementos reales que el tutorial puede resaltar. Registrar solo guarda la referencia: no se mide
// nada mientras no haya un tutorial activo.
const objetivos = new Map();

const ESPERA_OBJETIVO_MS = 4000;
const ESPERA_MEDIDA_MS = 300;
const INTERVALO_MS = 80;
const PAUSA_DESPLAZAR_MS = 160;

// Uso: const ref = useObjetivoTutorial('aves-nueva'); <View ref={ref} collapsable={false}>
// `scrollRef` (opcional): ScrollView que hay que desplazar para que el objetivo se vea.
// Con id null no se registra (p. ej. la misma pantalla abierta en otra pila).
export default function useObjetivoTutorial(id, scrollRef) {
    const ref = useRef(null);

    useEffect(() => {
        if (!id) return undefined;
        // Lista por id: la misma pantalla puede estar montada en dos pilas a la vez.
        const registro = { ref, scrollRef };
        objetivos.set(id, [...(objetivos.get(id) || []), registro]);
        return () => {
            objetivos.set(id, objetivos.get(id).filter(otro => otro !== registro));
        };
    }, [id, scrollRef]);

    return ref;
}

/** El último registrado que ya está dibujado. */
function buscarObjetivo(id) {
    return (objetivos.get(id) || []).findLast(registro => registro.ref.current);
}

function medir(nodo) {
    return new Promise(resolver => {
        if (typeof nodo?.measureInWindow !== 'function') {
            resolver(null);
            return;
        }
        // Si el nodo se desmonta, la respuesta puede no llegar nunca.
        const tope = setTimeout(() => resolver(null), ESPERA_MEDIDA_MS);
        nodo.measureInWindow((x, y, ancho, alto) => {
            clearTimeout(tope);
            resolver({ x, y, ancho, alto });
        });
    });
}

/** false si todavía no se pudo medir (se reintenta). */
async function llevarALaVista({ ref, scrollRef }) {
    const scroll = scrollRef?.current;
    if (!scrollRef) return true;
    if (typeof scroll?.getInnerViewRef !== 'function') return false;
    const [objetivo, contenido, ventana] = await Promise.all([
        medir(ref.current),
        medir(scroll.getInnerViewRef()),
        medir(scroll.getNativeScrollRef?.())
    ]);
    const y = calcularDesplazamiento({ objetivo, contenido, ventana });
    if (y === null) return false;
    scroll.scrollTo({ y, animated: false });
    return true;
}

/**
 * Hueco del objetivo cuando ya está en pantalla y quieto (dos medidas iguales), o null si no aparece
 * a tiempo. `vigente()` corta la espera y `pausa(ms)` la controla quien llama, para poder cancelarla.
 */
export async function medirObjetivo(id, { capaRef, vigente, pausa }) {
    const limite = Date.now() + ESPERA_OBJETIVO_MS;
    let aLaVista = false;
    let anterior = null;

    while (vigente() && Date.now() < limite) {
        const objetivo = buscarObjetivo(id);
        if (objetivo) {
            if (!aLaVista) {
                aLaVista = await llevarALaVista(objetivo);
                if (aLaVista && objetivo.scrollRef) await pausa(PAUSA_DESPLAZAR_MS);
            }
            if (aLaVista) {
                const [medida, capa] = await Promise.all([
                    medir(objetivo.ref.current),
                    medir(capaRef.current)
                ]);
                const hueco = calcularHueco({ objetivo: medida, capa });
                if (mismoHueco(hueco, anterior)) return hueco;
                anterior = hueco;
            }
        }
        await pausa(INTERVALO_MS);
    }
    return null;
}
