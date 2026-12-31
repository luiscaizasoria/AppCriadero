import React, {
    useMemo,
    useState
} from 'react';

import {
    FlatList,
    Modal,
    Platform,
    StatusBar as BarraNativa,
    StyleSheet,
    Text,
    View
} from 'react-native';

import {
    colors,
    radii,
    spacing,
    typography
} from '../../theme';

import {
    buscarPaises,
    obtenerPais
} from '../../services/telefono/telefonoLogica';

import CampoTexto from '../../components/CampoTexto';
import Icono from '../../components/Icono';
import Pulsable from '../../components/Pulsable';


const INSET_SUPERIOR =
    Platform.OS === 'android'
        ? (BarraNativa.currentHeight || 24)
        : 48;


/**
 * Telefono con el codigo de pais a la izquierda (bandera y «+593»). El codigo se
 * elige en una lista con busqueda; el numero lo escribe la persona. Las demas
 * props (error, contenedorRef, inputRef, alEditar, testID) van al CampoTexto.
 */
export default function CampoTelefono({
    etiqueta,
    iso,
    onCambiarIso,
    testID = 'criadero-campo-telefono',
    ...resto
}) {

    const [abierto, setAbierto] =
        useState(false);

    const pais = obtenerPais(iso);

    return (

        <View>

            <Text style={estilos.etiqueta}>
                {etiqueta}
            </Text>

            <View style={estilos.fila}>

                <Pulsable
                    onPress={() => setAbierto(true)}
                    accessibilityRole="button"
                    accessibilityLabel={
                        `Código de país: ${pais.nombre}, más ${pais.codigo}. Toca para cambiarlo.`
                    }
                    testID={`${testID}-codigo`}
                    style={estilos.codigo}
                >

                    <Text style={estilos.codigoTexto}>
                        {`${pais.bandera} +${pais.codigo}`}
                    </Text>

                    <Icono
                        nombre="chevron-down"
                        tamano={16}
                        color={colors.primaryDark}
                    />

                </Pulsable>

                <CampoTexto
                    accessibilityLabel={etiqueta}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    {...resto}
                    testID={testID}
                    style={estilos.numero}
                />

            </View>

            {
                abierto &&
                <SelectorPais
                    isoActual={pais.iso}
                    onElegir={nuevo => {

                        setAbierto(false);

                        onCambiarIso(nuevo);

                    }}
                    onCerrar={() => setAbierto(false)}
                />
            }

        </View>

    );

}


function SelectorPais({
    isoActual,
    onElegir,
    onCerrar
}) {

    const [consulta, setConsulta] =
        useState('');

    const lista = useMemo(
        () => buscarPaises(consulta),
        [consulta]
    );

    return (

        <Modal
            visible
            animationType="slide"
            statusBarTranslucent
            onRequestClose={onCerrar}
        >

            <View
                style={estilos.modal}
                testID="selector-pais"
            >

                <View style={estilos.cabecera}>

                    <Text
                        style={estilos.titulo}
                        accessibilityRole="header"
                    >
                        Código de país
                    </Text>

                    <Pulsable
                        onPress={onCerrar}
                        accessibilityRole="button"
                        accessibilityLabel="Cerrar"
                        testID="selector-pais-cerrar"
                        style={estilos.cerrar}
                    >

                        <Icono
                            nombre="cerrar"
                            tamano={26}
                            color={colors.primaryDark}
                        />

                    </Pulsable>

                </View>

                <CampoTexto
                    icono="buscar"
                    placeholder="Buscar por país o código"
                    accessibilityLabel="Buscar por país o código"
                    value={consulta}
                    onChangeText={setConsulta}
                    autoCorrect={false}
                    testID="selector-pais-buscar"
                />

                <FlatList
                    data={lista}
                    keyExtractor={pais => pais.iso}
                    initialNumToRender={16}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={estilos.lista}
                    testID="selector-pais-lista"
                    ListEmptyComponent={

                        <Text style={estilos.vacio}>
                            No encontramos ese país. Prueba con otro nombre o código.
                        </Text>

                    }
                    renderItem={({ item }) => (

                        <Pulsable
                            onPress={() => onElegir(item.iso)}
                            accessibilityRole="button"
                            accessibilityState={{
                                selected: item.iso === isoActual
                            }}
                            accessibilityLabel={`${item.nombre}, más ${item.codigo}`}
                            testID={`selector-pais-${item.iso}`}
                            style={[
                                estilos.opcion,
                                item.iso === isoActual && estilos.opcionActual
                            ]}
                        >

                            <Text style={estilos.bandera}>
                                {item.bandera}
                            </Text>

                            <Text style={estilos.nombre}>
                                {item.nombre}
                            </Text>

                            <Text style={estilos.codigoLista}>
                                {`+${item.codigo}`}
                            </Text>

                        </Pulsable>

                    )}
                />

            </View>

        </Modal>

    );

}


const estilos = StyleSheet.create({

    etiqueta: {
        ...typography.etiqueta,
        color: colors.text,
        marginBottom: spacing.xs
    },

    fila: {
        flexDirection: 'row',
        alignItems: 'flex-start'
    },

    // Mismo alto y borde que la caja de CampoTexto (3 = halo de foco).
    codigo: {
        minHeight: 54,
        marginTop: 3,
        marginRight: spacing.xs,
        paddingHorizontal: spacing.sm,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface,
        borderWidth: 2,
        borderColor: colors.border,
        borderRadius: radii.md
    },

    codigoTexto: {
        ...typography.cuerpoFuerte,
        color: colors.text,
        marginRight: spacing.xs
    },

    numero: {
        flex: 1
    },

    modal: {
        flex: 1,
        backgroundColor: colors.background,
        paddingTop: INSET_SUPERIOR + spacing.sm,
        paddingHorizontal: spacing.pantalla
    },

    cabecera: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: spacing.sm
    },

    titulo: {
        ...typography.titulo,
        color: colors.text,
        flex: 1
    },

    cerrar: {
        alignItems: 'center',
        justifyContent: 'center'
    },

    lista: {
        paddingBottom: spacing.xxl * 2
    },

    opcion: {
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        marginBottom: spacing.xs,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.borderSoft,
        borderRadius: radii.md
    },

    opcionActual: {
        backgroundColor: colors.primarySoft,
        borderColor: colors.primary
    },

    bandera: {
        fontSize: 22,
        marginRight: spacing.md
    },

    nombre: {
        ...typography.cuerpo,
        color: colors.text,
        flex: 1
    },

    codigoLista: {
        ...typography.cuerpoFuerte,
        color: colors.primaryDark,
        marginLeft: spacing.sm
    },

    vacio: {
        ...typography.cuerpo,
        color: colors.textSecondary,
        textAlign: 'center',
        marginTop: spacing.xl
    }

});
