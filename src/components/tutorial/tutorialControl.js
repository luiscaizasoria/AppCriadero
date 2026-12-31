import { Alert } from 'react-native';
import {
    CommonActions,
    StackActions,
    createNavigationContainerRef
} from '@react-navigation/native';
import { accionesNavegacion, pilasLimpias } from './tutorialPasos';

// Ref del NavigationContainer de AppNavigator (App.js) y puente con la fila de Más.
export const navigationRef = createNavigationContainerRef();

let lanzador = null;

export function registrarLanzador(fn) {
    lanzador = fn;
    return () => {
        if (lanzador === fn) lanzador = null;
    };
}

/** Abre el tutorial aunque ya se haya visto. Avisa si hay pantallas abiertas: se cierran todas. */
export function lanzarTutorial() {
    if (!lanzador) return;
    const estado = navigationRef.isReady() ? navigationRef.getRootState() : null;
    const hayAbiertas = (estado?.routes || []).some(ruta => (ruta.state?.routes?.length || 0) > 1);
    if (!hayAbiertas) {
        lanzador();
        return;
    }
    Alert.alert(
        'Ver tutorial de nuevo',
        'Se cerrarán las pantallas abiertas y se perderá lo que no hayas guardado.',
        [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Continuar', onPress: () => lanzador && lanzador() }
        ]
    );
}

/** Lleva la app a la pantalla del paso; no hace nada si ya está en ella. */
export function irAPaso(paso) {
    accionesNavegacion(paso.destino, navigationRef.getRootState()).forEach(
        ({ tipo, nombre, params }) => {
            if (tipo === 'raiz') navigationRef.dispatch(StackActions.popToTop());
            else if (tipo === 'pestana') navigationRef.navigate(nombre);
            else if (tipo === 'reemplazar') navigationRef.dispatch(StackActions.replace(nombre, params));
            else navigationRef.dispatch(StackActions.push(nombre, params));
        }
    );
}

/** Vuelve a Inicio y retira de las pilas las pantallas abiertas (también las de ejemplo). */
export function limpiarNavegacion() {
    const estado = navigationRef.isReady() ? navigationRef.getRootState() : null;
    if (!estado) return;
    const limpio = pilasLimpias(estado);
    if (limpio !== estado) {
        navigationRef.dispatch({ ...CommonActions.reset(limpio), target: estado.key });
    }
}
