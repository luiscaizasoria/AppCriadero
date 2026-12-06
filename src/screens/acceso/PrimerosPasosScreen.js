import React, {
    useCallback,
    useEffect,
    useRef,
    useState
} from 'react';

import {
    View,
    Text,
    ScrollView,
    BackHandler,
    StyleSheet
} from 'react-native';

import {
    useFocusEffect
} from '@react-navigation/native';

import {
    obtenerDashboard
} from '../../repositories/DashboardRepository';

import {
    colors,
    spacing,
    typography
} from '../../theme';

import {
    calcularPasos
} from '../../services/introduccion/introduccionLogica';

import FondoPantalla from '../../components/FondoPantalla';
import Tarjeta from '../../components/Tarjeta';
import Boton from '../../components/Boton';
import EstadoCarga from '../../components/EstadoCarga';
import EstadoError from '../../components/EstadoError';

import ListaPrimerosPasos from './ListaPrimerosPasos';
import RecorridoPaso from './RecorridoPaso';


/**
 * Pantalla «Primeros pasos» (Más). Muestra la misma lista que la tarjeta de
 * Inicio, siempre, con el estado actual, y permite ver de nuevo el recorrido
 * (las 3 pantallas, sin salir de esta pantalla).
 */
export default function PrimerosPasosScreen({
    navigation
}) {

    const [pasos, setPasos] =
        useState(null);

    const [cargando, setCargando] =
        useState(true);

    const [error, setError] =
        useState(null);

    // null = lista; 0, 1 o 2 = pantalla del recorrido reabierto.
    const [recorrido, setRecorrido] =
        useState(null);


    const activo = useRef(true);

    useEffect(() => {

        activo.current = true;

        return () => {

            activo.current = false;

        };

    }, []);


    const cargar = async () => {

        try {

            setCargando(true);

            setError(null);

            const nuevos = calcularPasos(
                await obtenerDashboard()
            );

            if (activo.current) {

                setPasos(nuevos);

            }

        }
        catch (err) {

            if (activo.current) {

                setError(err);

            }

        }
        finally {

            if (activo.current) {

                setCargando(false);

            }

        }

    };


    useFocusEffect(

        useCallback(() => {

            cargar();

        }, [])

    );


    // «Atrás» de Android dentro del recorrido reabierto retrocede por el recorrido.
    useEffect(() => {

        if (recorrido === null) {

            return undefined;

        }

        const suscripcion = BackHandler.addEventListener(
            'hardwareBackPress',
            () => {

                setRecorrido(actual =>
                    actual > 0 ? actual - 1 : null
                );

                return true;

            }
        );

        return () => suscripcion.remove();

    }, [recorrido]);


    if (recorrido !== null) {

        return (

            <RecorridoPaso
                indice={recorrido}
                reabierto
                onSiguiente={
                    () => setRecorrido(
                        recorrido < 2 ? recorrido + 1 : null
                    )
                }
                onSaltar={() => setRecorrido(null)}
                onAtras={() => setRecorrido(recorrido - 1)}
            />

        );

    }


    if (cargando && !pasos) {

        return (

            <FondoPantalla>

                <View style={estilos.centro}>

                    <EstadoCarga />

                </View>

            </FondoPantalla>

        );

    }


    if ((error && !cargando) || !pasos) {

        return (

            <FondoPantalla>

                <View style={estilos.centro}>

                    <EstadoError
                        mensaje={error?.message}
                        onReintentar={cargar}
                    />

                </View>

            </FondoPantalla>

        );

    }


    return (

        <FondoPantalla>

            <ScrollView
                contentContainerStyle={estilos.contenido}
                testID="pantalla-primeros-pasos"
            >

                <Tarjeta>

                    <Text
                        style={estilos.titulo}
                        accessibilityRole="header"
                    >
                        Primeros pasos
                    </Text>

                    <Text style={estilos.avance}>
                        {`${pasos.listos} de ${pasos.total} listos`}
                    </Text>

                    {
                        pasos.completo
                            ? (
                                <Text style={estilos.completo}>
                                    Ya completaste todos los pasos.
                                </Text>
                            )
                            : null
                    }

                    <ListaPrimerosPasos
                        pasos={pasos.pasos}
                        onCrearJaula={
                            () => navigation.navigate('NuevaJaula')
                        }
                        onRegistrarAve={
                            () => navigation.navigate('NuevaAve')
                        }
                    />

                </Tarjeta>

                <Boton
                    titulo="Ver el recorrido"
                    variante="secundario"
                    onPress={() => setRecorrido(0)}
                    testID="primeros-pasos-ver-recorrido"
                />

            </ScrollView>

        </FondoPantalla>

    );

}


const estilos = StyleSheet.create({

    contenido: {
        padding: spacing.pantalla,
        paddingBottom: spacing.xxl
    },

    centro: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center'
    },

    titulo: {
        ...typography.subtitulo,
        color: colors.text
    },

    avance: {
        ...typography.secundario,
        color: colors.textSecondary,
        marginTop: 2
    },

    completo: {
        ...typography.cuerpo,
        color: colors.text,
        marginTop: spacing.sm
    }

});
