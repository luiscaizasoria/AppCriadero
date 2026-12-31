import React from 'react';

import {
    View,
    Text,
    ScrollView,
    StyleSheet
} from 'react-native';

import {
    colors,
    spacing,
    typography
} from '../../theme';

import Boton from '../../components/Boton';
import FondoPantalla from '../../components/FondoPantalla';
import Tarjeta from '../../components/Tarjeta';

import {
    PantallaAcceso
} from './componentesAcceso';


export const PASOS_RECORRIDO = [
    {
        titulo: 'Te damos la bienvenida',
        texto: 'MiCriadero te ayuda a llevar el control de tus aves, tus jaulas y tus ventas en un solo lugar.'
    },
    {
        titulo: 'Así se organiza',
        texto: 'Primero creas tu criadero. Luego armas tus jaulas y registras cada ave con su código. Lo harás paso a paso.'
    },
    {
        titulo: 'Todo queda en tu cuenta',
        texto: 'Tus datos se guardan en línea: podrás entrar desde otro teléfono con tu misma cuenta. Para crear tu criadero solo necesitas su nombre y el país; la provincia o estado, la ciudad y el teléfono son opcionales.'
    }
];


/**
 * Una pantalla del recorrido (indice 0, 1 o 2). Es presentacional: quien la
 * usa decide que hacen «Siguiente», «Saltar» y «Atrás».
 * `reabierto`: se ve desde Primeros pasos (dentro de la pila de Más, con su
 * propia cabecera); el ultimo boton dice «Terminar».
 */
export default function RecorridoPaso({
    indice,
    reabierto = false,
    onSiguiente,
    onSaltar,
    onAtras
}) {

    const paso = PASOS_RECORRIDO[indice];

    const total = PASOS_RECORRIDO.length;

    const numero = indice + 1;

    const ultimo = indice === total - 1;

    const tituloPrimario =
        ultimo
            ? (reabierto ? 'Terminar' : 'Crear mi criadero')
            : 'Siguiente';

    const etiquetaPrimario =
        ultimo
            ? tituloPrimario
            : `Siguiente, pantalla ${numero + 1} de ${total}`;

    const botones = (

        <>

            <Text
                style={estilos.indicador}
                accessibilityLabel={`Pantalla ${numero} de ${total}`}
            >
                {`${numero} de ${total}`}
            </Text>

            <Boton
                titulo={tituloPrimario}
                accessibilityLabel={etiquetaPrimario}
                onPress={onSiguiente}
                testID="recorrido-siguiente"
            />

            <View style={estilos.secundario}>

                {
                    ultimo
                        ? (
                            <Boton
                                titulo="Atrás"
                                accessibilityLabel={`Atrás, volver a la pantalla ${numero - 1} de ${total}`}
                                variante="terciario"
                                onPress={onAtras}
                                testID="recorrido-atras"
                            />
                        )
                        : (
                            <Boton
                                titulo="Saltar"
                                accessibilityLabel="Saltar la introducción"
                                variante="terciario"
                                onPress={onSaltar}
                                testID="recorrido-saltar"
                            />
                        )
                }

            </View>

        </>

    );

    if (reabierto) {

        return (

            <FondoPantalla>

                <ScrollView
                    contentContainerStyle={estilos.contenidoReabierto}
                    testID={`pantalla-recorrido-${numero}`}
                >

                    <Tarjeta>

                        <Text
                            style={estilos.titulo}
                            accessibilityRole="header"
                        >
                            {paso.titulo}
                        </Text>

                        <Text style={estilos.texto}>
                            {paso.texto}
                        </Text>

                        {botones}

                    </Tarjeta>

                </ScrollView>

            </FondoPantalla>

        );

    }

    return (

        <PantallaAcceso
            titulo={paso.titulo}
            subtitulo={paso.texto}
            compacta
            testID={`pantalla-recorrido-${numero}`}
        >

            {botones}

        </PantallaAcceso>

    );

}


const estilos = StyleSheet.create({

    indicador: {
        ...typography.cuerpoFuerte,
        color: colors.primaryDark,
        marginBottom: spacing.md
    },

    secundario: {
        marginTop: spacing.sm
    },

    contenidoReabierto: {
        padding: spacing.pantalla,
        paddingBottom: spacing.xxl
    },

    titulo: {
        ...typography.titulo,
        color: colors.text
    },

    texto: {
        ...typography.cuerpo,
        color: colors.textSecondary,
        marginTop: spacing.xs,
        marginBottom: spacing.lg
    }

});
