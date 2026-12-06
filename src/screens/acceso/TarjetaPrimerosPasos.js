import React, {
    useEffect,
    useState
} from 'react';

import {
    Text,
    StyleSheet
} from 'react-native';

import {
    obtenerCriaderoId
} from '../../api/sesion';

import {
    colors,
    spacing,
    typography
} from '../../theme';

import {
    decidirTarjeta,
    VALOR_TARJETA_OCULTA
} from '../../services/introduccion/introduccionLogica';

import {
    leerTarjeta,
    guardarTarjeta
} from '../../services/introduccion/introduccionAlmacen';

import Tarjeta from '../../components/Tarjeta';
import Boton from '../../components/Boton';

import ListaPrimerosPasos from './ListaPrimerosPasos';


// Criaderos cuya tarjeta ya se vio incompleta en esta sesion: solo ellos muestran
// el «¡Listo!» al completarse (una cuenta que ya lo tenia todo no lo muestra).
const vistasIncompletas = new Set();

// Criaderos cuya «completada» ya se guardo (o se esta guardando) en esta sesion.
const guardadas = new Set();


/**
 * Bloque «Primeros pasos» de Inicio (solo modo API). `data` es el dashboard que
 * Inicio ya cargo: no hace llamadas de red. Si algo falla, no se muestra.
 */
export default function TarjetaPrimerosPasos({
    data,
    navigation
}) {

    const [estado, setEstado] =
        useState({
            accion: 'nada',
            pasos: null
        });

    const [criaderoId, setCriaderoId] =
        useState(null);

    const [mostrandoListo, setMostrandoListo] =
        useState(false);


    useEffect(() => {

        let cancelado = false;

        (async () => {

            try {

                const id = await obtenerCriaderoId();

                if (!id) {

                    return;

                }

                const lectura = await leerTarjeta(id);

                if (cancelado) {

                    return;

                }

                const decision = decidirTarjeta({
                    data,
                    lectura,
                    vistaIncompleta: vistasIncompletas.has(id)
                });

                if (decision.accion === 'tarjeta') {

                    vistasIncompletas.add(id);

                    guardadas.delete(id);

                }

                setCriaderoId(id);

                if (decision.accion === 'listo') {

                    // Se conserva hasta que el usuario pulse «Cerrar».
                    setMostrandoListo(true);

                }

                setEstado({
                    accion: decision.accion,
                    pasos: decision.pasos
                });

                if (decision.guardar && !guardadas.has(id)) {

                    // Sin await entre la comprobacion de cancelado y esta marca:
                    // un solo guardado por criadero.
                    guardadas.add(id);

                    vistasIncompletas.delete(id);

                    try {

                        await guardarTarjeta(id, decision.guardar);

                    }
                    catch {

                        guardadas.delete(id);

                    }

                }

            }
            catch {

                // Nunca bloquea: sin tarjeta.

            }

        })();

        return () => {

            cancelado = true;

        };

    }, [data]);


    if (!mostrandoListo && (estado.accion === 'nada' || !estado.pasos)) {

        return null;

    }


    const cerrar = () => {

        setMostrandoListo(false);

        setEstado({
            accion: 'nada',
            pasos: null
        });

    };


    const ocultar = async () => {

        cerrar();

        await guardarTarjeta(criaderoId, VALOR_TARJETA_OCULTA);

    };


    if (mostrandoListo || estado.accion === 'listo') {

        return (

            <Tarjeta testID="primeros-pasos-tarjeta">

                <Text
                    style={estilos.titulo}
                    accessibilityRole="header"
                >
                    ¡Listo! Ya tienes criadero, jaula y ave.
                </Text>

                <Boton
                    titulo="Cerrar"
                    variante="terciario"
                    onPress={cerrar}
                    testID="primeros-pasos-cerrar"
                    style={estilos.boton}
                />

            </Tarjeta>

        );

    }


    return (

        <Tarjeta testID="primeros-pasos-tarjeta">

            <Text
                style={estilos.titulo}
                accessibilityRole="header"
            >
                Primeros pasos
            </Text>

            <Text style={estilos.avance}>
                {`${estado.pasos.listos} de ${estado.pasos.total} listos`}
            </Text>

            <ListaPrimerosPasos
                pasos={estado.pasos.pasos}
                onCrearJaula={
                    () => navigation.navigate('NuevaJaula')
                }
                onRegistrarAve={
                    () => navigation.navigate('NuevaAve')
                }
            />

            <Boton
                titulo="Ocultar"
                accessibilityLabel="Ocultar primeros pasos. Puedes verlos de nuevo en Más."
                variante="terciario"
                onPress={ocultar}
                testID="primeros-pasos-ocultar"
                style={estilos.boton}
            />

        </Tarjeta>

    );

}


const estilos = StyleSheet.create({

    titulo: {
        ...typography.subtitulo,
        color: colors.text
    },

    avance: {
        ...typography.secundario,
        color: colors.textSecondary,
        marginTop: 2
    },

    boton: {
        marginTop: spacing.sm
    }

});
