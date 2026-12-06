import React from 'react';

import {
    View,
    Text,
    StyleSheet
} from 'react-native';

import {
    colors,
    spacing,
    typography
} from '../../theme';

import Boton from '../../components/Boton';
import Icono from '../../components/Icono';


const BOTON_DE_PASO = {
    jaula: {
        titulo: 'Crear jaula',
        testID: 'primeros-pasos-crear-jaula'
    },
    ave: {
        titulo: 'Registrar ave',
        testID: 'primeros-pasos-registrar-ave'
    }
};


/**
 * Lista de pasos (criadero, jaula, ave) con estado en texto y marca.
 * `pasos` es el resultado de `calcularPasos`. `onCrearJaula` y `onRegistrarAve`
 * abren NuevaJaula y NuevaAve.
 */
export default function ListaPrimerosPasos({
    pasos,
    onCrearJaula,
    onRegistrarAve
}) {

    const acciones = {
        jaula: onCrearJaula,
        ave: onRegistrarAve
    };

    return (

        <View>

            {
                pasos.map(paso => (

                    <View
                        key={paso.id}
                        style={estilos.paso}
                    >

                        <View
                            style={estilos.fila}
                            accessible
                            accessibilityLabel={
                                `${paso.titulo}: ${paso.hecho ? 'Listo' : 'Pendiente'}`
                            }
                        >

                            <Icono
                                nombre={
                                    paso.hecho
                                        ? 'checkmark-circle'
                                        : 'ellipse-outline'
                                }
                                tamano={24}
                                color={
                                    paso.hecho
                                        ? colors.primaryDark
                                        : colors.textSecondary
                                }
                            />

                            <Text style={estilos.titulo}>
                                {paso.titulo}
                            </Text>

                            <Text
                                style={[
                                    estilos.estado,
                                    paso.hecho && estilos.estadoListo
                                ]}
                            >
                                {paso.hecho ? 'Listo' : 'Pendiente'}
                            </Text>

                        </View>

                        {
                            !paso.hecho && BOTON_DE_PASO[paso.id]
                                ? (
                                    <Boton
                                        titulo={BOTON_DE_PASO[paso.id].titulo}
                                        variante="secundario"
                                        onPress={acciones[paso.id]}
                                        testID={BOTON_DE_PASO[paso.id].testID}
                                        style={estilos.boton}
                                    />
                                )
                                : null
                        }

                    </View>

                ))
            }

        </View>

    );

}


const estilos = StyleSheet.create({

    paso: {
        marginTop: spacing.sm
    },

    fila: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: spacing.touchMin
    },

    titulo: {
        ...typography.cuerpoFuerte,
        flex: 1,
        color: colors.text,
        marginLeft: spacing.sm
    },

    estado: {
        ...typography.secundario,
        color: colors.textSecondary,
        marginLeft: spacing.sm
    },

    estadoListo: {
        color: colors.primaryDark,
        fontWeight: '700'
    },

    boton: {
        marginTop: spacing.xs
    }

});
