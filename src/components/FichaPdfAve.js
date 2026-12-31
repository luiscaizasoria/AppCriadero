import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radii, spacing, typography } from '../theme';
import Aviso from './Aviso';
import Boton from './Boton';
import { textoFotosOmitidas, textoProgresoFicha } from './fichaPdfTexto';
import useAvisoExito from './useAvisoExito';

// El servicio se carga al usarlo: trae módulos nativos que no existen en modo SQLite.
const servicio = () => require('../services/fichaAve/fichaAveService');

function puedeGenerar() {
    try {
        return servicio().puedeGenerarFicha();
    } catch (error) {
        return false;
    }
}

function avisarError(error) {
    const { mensajeErrorFicha } = require('../services/fichaAve/fichaAveErrores');
    Alert.alert('Ficha PDF', mensajeErrorFicha(error));
}

// Si se sale de la pantalla, la ficha empezada termina por detrás. Las fichas comparten carpeta
// temporal, así que la siguiente espera a que acabe la anterior.
let enCurso = null;

async function generarEnOrden(aveId, alProgresar, vigente) {
    while (enCurso) {
        await enCurso.catch(() => {});
        if (!vigente()) return null;
    }
    const generacion = servicio().generarFichaAve(aveId, { alProgresar });
    enCurso = generacion;
    try {
        return await generacion;
    } finally {
        enCurso = null;
    }
}

// Botón «Generar ficha PDF» con su avance y la hoja para compartir o guardar (solo modo API).
// `ejemplo`: ave del tutorial; el botón se ve pero no hace nada.
export default function FichaPdfAve({ aveId, ejemplo = false, refObjetivo }) {
    const insets = useSafeAreaInsets();
    const [disponible] = useState(() => ejemplo || puedeGenerar());
    const [progreso, setProgreso] = useState(null);
    const [ficha, setFicha] = useState(null);
    const [accion, setAccion] = useState(null);
    const { aviso, mostrar, cerrar } = useAvisoExito();

    const montada = useRef(true);
    const ocupado = useRef(false);
    // Cambia al salir de la pantalla: lo que termine después ya no muestra nada.
    const turno = useRef(0);

    useEffect(() => {
        montada.current = true;
        return () => {
            montada.current = false;
        };
    }, []);

    // Olvida lo que esté en marcha y cierra la hoja: al salir de la pantalla o al tocar «Cerrar».
    const soltar = useCallback(() => {
        turno.current += 1;
        ocupado.current = false;
        if (!montada.current) return;
        setProgreso(null);
        setFicha(null);
        setAccion(null);
    }, []);

    useFocusEffect(useCallback(() => soltar, [soltar]));

    // Una operación a la vez; `tarea` recibe vigente() para no tocar la pantalla si ya se salió.
    const ejecutar = async (tarea, alTerminar) => {
        if (ejemplo || ocupado.current) return;
        ocupado.current = true;
        const mio = turno.current;
        const vigente = () => montada.current && turno.current === mio;
        try {
            await tarea(vigente);
        } catch (error) {
            if (vigente()) avisarError(error);
        } finally {
            if (vigente()) {
                ocupado.current = false;
                alTerminar();
            }
        }
    };

    const generar = () =>
        ejecutar(
            async vigente => {
                setProgreso({ paso: 'datos' });
                const lista = await generarEnOrden(
                    aveId,
                    avance => {
                        if (vigente()) setProgreso(avance);
                    },
                    vigente
                );
                if (lista && vigente()) {
                    cerrar();
                    setFicha(lista);
                }
            },
            () => setProgreso(null)
        );

    const compartir = () =>
        ejecutar(
            async () => {
                setAccion('compartir');
                await servicio().compartirFicha(ficha.uri);
            },
            () => setAccion(null)
        );

    const guardar = () =>
        ejecutar(
            async vigente => {
                setAccion('guardar');
                const guardada = await servicio().guardarFichaEnTelefono(ficha.uri, ficha.nombreArchivo);
                if (guardada && vigente()) {
                    mostrar('Ficha guardada', 'Está en la carpeta que elegiste.');
                }
            },
            () => setAccion(null)
        );

    if (!disponible) return null;

    const omitidas = textoFotosOmitidas(ficha?.fotosOmitidas);

    return (
        <View ref={refObjetivo} collapsable={false}>
            {progreso ? (
                <View style={estilos.progreso} testID="ficha-pdf-progreso" accessibilityLiveRegion="polite">
                    <ActivityIndicator color={colors.primary} />
                    <Text style={estilos.progresoTexto}>{textoProgresoFicha(progreso)}</Text>
                </View>
            ) : (
                <Boton
                    titulo="Generar ficha PDF"
                    icono="document-text-outline"
                    variante="secundario"
                    onPress={generar}
                    testID="accion-ficha-pdf"
                />
            )}

            <Modal
                visible={!!ficha}
                transparent
                animationType="fade"
                statusBarTranslucent
                navigationBarTranslucent
                onRequestClose={soltar}
            >
                <View style={[estilos.fondo, { paddingTop: insets.top + spacing.xl }]}>
                    <View style={estilos.hoja} accessibilityViewIsModal testID="ficha-pdf-hoja">
                        <ScrollView
                            contentContainerStyle={{
                                padding: spacing.xl,
                                paddingBottom: spacing.xl + insets.bottom
                            }}
                        >
                            <Text style={estilos.titulo} accessibilityRole="header">
                                Tu ficha está lista
                            </Text>
                            <Text style={estilos.texto}>
                                Envíala por WhatsApp u otra app, o guárdala en tu teléfono.
                            </Text>
                            {omitidas ? (
                                <View style={estilos.aviso}>
                                    <Aviso tono="advertencia" duracion={0} mensaje={omitidas} testID="ficha-pdf-omitidas" />
                                </View>
                            ) : null}
                            {aviso ? (
                                <View style={estilos.aviso}>
                                    <Aviso
                                        tono="exito"
                                        duracion={0}
                                        titulo={aviso.titulo}
                                        mensaje={aviso.mensaje}
                                        onCerrar={cerrar}
                                    />
                                </View>
                            ) : null}
                            <Boton
                                titulo="Compartir"
                                icono="exportar"
                                onPress={compartir}
                                atenuado={!!accion}
                                testID="ficha-pdf-compartir"
                                style={estilos.boton}
                            />
                            <Boton
                                titulo="Guardar en el teléfono"
                                icono="guardar"
                                variante="secundario"
                                onPress={guardar}
                                atenuado={!!accion}
                                testID="ficha-pdf-guardar"
                                style={estilos.boton}
                            />
                            <Boton
                                titulo="Cerrar"
                                variante="terciario"
                                onPress={soltar}
                                testID="ficha-pdf-cerrar"
                                style={estilos.boton}
                            />
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const estilos = StyleSheet.create({
    progreso: {
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radii.md,
        backgroundColor: colors.primarySoft,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm
    },
    progresoTexto: {
        ...typography.cuerpoFuerte,
        color: colors.primaryDark,
        marginLeft: spacing.sm,
        flexShrink: 1
    },
    fondo: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
    hoja: {
        flexShrink: 1,
        backgroundColor: colors.surface,
        borderTopLeftRadius: radii.xl,
        borderTopRightRadius: radii.xl
    },
    titulo: { ...typography.titulo, color: colors.primaryDark },
    texto: { ...typography.cuerpo, color: colors.text, marginTop: spacing.xs },
    aviso: { marginTop: spacing.md },
    boton: { marginTop: spacing.md }
});
