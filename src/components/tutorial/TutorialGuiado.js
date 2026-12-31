import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { debeMostrarTutorial, marcarTutorialVisto } from '../../services/tutorial/tutorialAlmacen';
import CapaTutorial from './CapaTutorial';
import { limpiarNavegacion, navigationRef, registrarLanzador } from './tutorialControl';
import { enRaizDeInicio } from './tutorialPasos';

const RETARDO_INICIAL_MS = 900;
const REINTENTO_MS = 1000;
const MAX_INTENTOS = 10;

// Última sesión en la que ya se cerró: no reaparece aunque no se haya podido guardar «visto», y otra
// cuenta (otro token) sí puede verlo en el mismo teléfono.
let sesionVista = null;

// Envuelve la navegación de la app (solo modo API, con sesión y criadero; App.js) y muestra el
// tutorial por encima. Uso: <TutorialGuiado token={token}><NavigationContainer ref={navigationRef}>
export default function TutorialGuiado({ token, children }) {
    // 0 = cerrado; cada apertura usa un número nuevo.
    const [corrida, setCorrida] = useState(0);
    const abierto = useRef(false);
    const ultima = useRef(0);

    const abrir = useCallback(() => {
        if (abierto.current || !navigationRef.isReady()) return;
        try {
            Keyboard.dismiss();
            limpiarNavegacion();
        } catch (error) {
            console.warn('No fue posible abrir el tutorial.');
            return;
        }
        abierto.current = true;
        ultima.current += 1;
        setCorrida(ultima.current);
    }, []);

    // Saltar, terminar, botón Atrás o un fallo (`error`): siempre deja la app en Inicio.
    const cerrar = useCallback(
        error => {
            if (!abierto.current) return;
            abierto.current = false;
            sesionVista = token;
            setCorrida(0);
            if (error) console.warn('El tutorial se cerró por un fallo.');
            marcarTutorialVisto().catch(() => {});
            try {
                limpiarNavegacion();
            } catch (fallo) {
                console.warn('No fue posible volver a Inicio al cerrar el tutorial.');
            }
        },
        [token]
    );

    useEffect(() => registrarLanzador(abrir), [abrir]);

    useEffect(() => {
        if (sesionVista === token) return undefined;
        let vigente = true;
        let temporizador = null;
        let intentos = 0;
        let pendiente = false;

        const intentar = async () => {
            intentos += 1;
            if (!pendiente) {
                pendiente = await debeMostrarTutorial().catch(() => false);
                if (!pendiente) return;
            }
            if (!vigente || sesionVista === token) return;
            // Si la persona ya entró en otra pantalla, no se la interrumpe.
            if (navigationRef.isReady() && enRaizDeInicio(navigationRef.getRootState())) {
                abrir();
            } else if (intentos < MAX_INTENTOS) {
                temporizador = setTimeout(intentar, REINTENTO_MS);
            }
        };
        temporizador = setTimeout(intentar, RETARDO_INICIAL_MS);

        return () => {
            vigente = false;
            clearTimeout(temporizador);
        };
    }, [token, abrir]);

    const activo = corrida > 0;

    return (
        <View style={estilos.raiz}>
            <View
                style={estilos.raiz}
                collapsable={false}
                accessibilityElementsHidden={activo}
                importantForAccessibility={activo ? 'no-hide-descendants' : 'auto'}
            >
                {children}
            </View>
            {activo ? (
                <Frontera key={corrida} onFallo={cerrar}>
                    <SafeAreaProvider
                        initialMetrics={initialWindowMetrics}
                        style={[StyleSheet.absoluteFill, estilos.capa]}
                    >
                        <CapaTutorial onCerrar={cerrar} />
                    </SafeAreaProvider>
                </Frontera>
            ) : null}
        </View>
    );
}

// Un fallo al dibujar la capa la quita sin afectar a la app.
class Frontera extends React.Component {
    state = { fallo: false };

    static getDerivedStateFromError() {
        return { fallo: true };
    }

    componentDidCatch(error) {
        this.props.onFallo(error);
    }

    render() {
        return this.state.fallo ? null : this.props.children;
    }
}

const estilos = StyleSheet.create({
    raiz: { flex: 1 },
    // SafeAreaProvider trae flex: 1; en absoluto manda el relleno.
    capa: { zIndex: 100, elevation: 100 }
});
