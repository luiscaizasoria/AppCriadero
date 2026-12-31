import React, { useEffect, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    BackHandler,
    Keyboard,
    ScrollView,
    StyleSheet,
    Text,
    View,
    useWindowDimensions
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Boton from '../Boton';
import { colors, radii, spacing, typography } from '../../theme';
import { medirObjetivo } from './objetivosTutorial';
import { irAPaso } from './tutorialControl';
import { PASOS, calcularGlobo, siguientePaso, textoAvance } from './tutorialPasos';

const ALTO_MINIMO_GLOBO = 220;
const ALINEACION = { abajo: 'flex-start', arriba: 'flex-end', centro: 'center' };

// Capa oscura a pantalla completa con un hueco sobre el elemento real y el globo del paso.
// Absorbe todos los toques: durante el recorrido no se puede pulsar lo que hay debajo.
export default function CapaTutorial({ onCerrar }) {
    const insets = useSafeAreaInsets();
    const { fontScale } = useWindowDimensions();
    const capaRef = useRef(null);
    const tituloRef = useRef(null);

    const [indice, setIndice] = useState(0);
    // Lo que se ve: el paso anterior sigue en pantalla mientras se prepara el siguiente.
    const [vista, setVista] = useState(null);
    const [preparando, setPreparando] = useState(true);
    const [capa, setCapa] = useState(null);
    const [teclado, setTeclado] = useState(0);

    useEffect(() => {
        const cambiar = () => setTeclado(n => n + 1);
        const oyentes = ['keyboardDidShow', 'keyboardDidHide'].map(evento =>
            Keyboard.addListener(evento, cambiar)
        );
        return () => oyentes.forEach(oyente => oyente.remove());
    }, []);

    // Se vuelve a registrar en cada paso para ir por delante de las pantallas que se abren.
    useEffect(() => {
        const atras = BackHandler.addEventListener('hardwareBackPress', () => {
            onCerrar();
            return true;
        });
        return () => atras.remove();
    }, [vista, onCerrar]);

    useEffect(() => {
        if (!capa) return undefined;
        let vigente = true;
        const temporizadores = new Set();
        const pausa = ms =>
            new Promise(resolver => {
                const id = setTimeout(() => {
                    temporizadores.delete(id);
                    resolver();
                }, ms);
                temporizadores.add(id);
            });

        const preparar = async () => {
            try {
                const paso = PASOS[indice];
                setPreparando(true);
                irAPaso(paso);
                const hueco = paso.objetivo
                    ? await medirObjetivo(paso.objetivo, { capaRef, vigente: () => vigente, pausa })
                    : null;
                if (!vigente) return;
                setVista({ indice, hueco });
                setPreparando(false);
            } catch (error) {
                if (vigente) onCerrar(error);
            }
        };
        preparar();

        return () => {
            vigente = false;
            temporizadores.forEach(clearTimeout);
        };
    }, [indice, capa, teclado, insets.top, insets.bottom, insets.left, insets.right, onCerrar]);

    // El lector de pantalla pasa al título del paso nuevo.
    const indiceVisto = vista?.indice;
    useEffect(() => {
        if (indiceVisto === undefined) return undefined;
        const id = setTimeout(() => {
            try {
                if (tituloRef.current) {
                    AccessibilityInfo.sendAccessibilityEvent(tituloRef.current, 'focus');
                }
            } catch (error) {
                // Sin foco automático: el globo se puede recorrer igual.
            }
        }, 150);
        return () => clearTimeout(id);
    }, [indiceVisto]);

    const alMedirCapa = ({ nativeEvent: { layout } }) =>
        setCapa(previa =>
            previa && previa.ancho === layout.width && previa.alto === layout.height
                ? previa
                : { ancho: layout.width, alto: layout.height }
        );

    const avanzar = () => {
        if (preparando) return;
        const siguiente = siguientePaso(indice);
        if (siguiente.fin) onCerrar();
        else setIndice(siguiente.indice);
    };

    const hueco = vista && !preparando ? vista.hueco : null;

    return (
        <View
            ref={capaRef}
            collapsable={false}
            testID="tutorial-capa"
            style={StyleSheet.absoluteFill}
            onLayout={alMedirCapa}
            onStartShouldSetResponder={() => true}
            accessibilityViewIsModal
            onAccessibilityEscape={() => onCerrar()}
        >
            <Sombra hueco={hueco} />
            {vista && capa ? (
                <Globo
                    paso={PASOS[vista.indice]}
                    avance={textoAvance(vista.indice)}
                    ultimo={siguientePaso(vista.indice).fin}
                    caja={calcularGlobo({
                        hueco: vista.hueco,
                        capa,
                        insets,
                        altoMinimo: ALTO_MINIMO_GLOBO * Math.min(Math.max(fontScale || 1, 1), 1.6)
                    })}
                    preparando={preparando}
                    tituloRef={tituloRef}
                    onSiguiente={avanzar}
                    onSaltar={() => onCerrar()}
                />
            ) : null}
        </View>
    );
}

// Cuatro franjas oscuras alrededor del hueco (o una sola si no hay).
function Sombra({ hueco }) {
    if (!hueco) {
        return <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.oscuro]} />;
    }
    const { x, y, ancho, alto } = hueco;
    return (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <View style={[estilos.franja, { top: 0, left: 0, right: 0, height: y }]} />
            <View style={[estilos.franja, { top: y + alto, left: 0, right: 0, bottom: 0 }]} />
            <View style={[estilos.franja, { top: y, left: 0, width: x, height: alto }]} />
            <View style={[estilos.franja, { top: y, left: x + ancho, right: 0, height: alto }]} />
            <View style={[estilos.borde, { top: y, left: x, width: ancho, height: alto }]} />
        </View>
    );
}

function Globo({ paso, avance, ultimo, caja, preparando, tituloRef, onSiguiente, onSaltar }) {
    return (
        <View
            pointerEvents="box-none"
            style={[
                estilos.caja,
                {
                    left: caja.left,
                    top: caja.top,
                    width: caja.ancho,
                    height: caja.alto,
                    justifyContent: ALINEACION[caja.lado]
                }
            ]}
        >
            <View style={estilos.globo}>
                {/* `key`: cada paso empieza con el texto arriba. */}
                <ScrollView key={paso.id} style={estilos.textos} contentContainerStyle={estilos.contenido}>
                    <Text style={estilos.avance}>{avance}</Text>
                    <Text ref={tituloRef} accessibilityRole="header" style={estilos.titulo}>
                        {paso.titulo}
                    </Text>
                    <Text style={estilos.texto}>{paso.texto}</Text>
                </ScrollView>
                <View style={estilos.botones}>
                    <Boton
                        titulo="Saltar"
                        accessibilityLabel="Saltar el tutorial"
                        variante="terciario"
                        onPress={onSaltar}
                        testID="tutorial-saltar"
                    />
                    <Boton
                        titulo={ultimo ? 'Terminar' : 'Siguiente'}
                        onPress={onSiguiente}
                        atenuado={preparando}
                        testID="tutorial-siguiente"
                        style={estilos.siguiente}
                    />
                </View>
            </View>
        </View>
    );
}

const estilos = StyleSheet.create({
    oscuro: { backgroundColor: colors.overlayTutorial },
    franja: { position: 'absolute', backgroundColor: colors.overlayTutorial },
    borde: {
        position: 'absolute',
        borderWidth: 3,
        borderColor: colors.turquesa,
        borderRadius: radii.sm
    },
    caja: { position: 'absolute' },
    globo: {
        flexShrink: 1,
        backgroundColor: colors.surface,
        borderRadius: radii.lg,
        padding: spacing.lg
    },
    textos: { flexGrow: 0, flexShrink: 1 },
    contenido: { paddingBottom: spacing.sm },
    avance: { ...typography.etiqueta, color: colors.textSecondary },
    titulo: { ...typography.titulo, color: colors.primaryDark, marginTop: spacing.xs },
    texto: { ...typography.cuerpo, color: colors.text, marginTop: spacing.xs },
    botones: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: spacing.sm
    },
    siguiente: { flexGrow: 1, marginLeft: spacing.sm }
});
