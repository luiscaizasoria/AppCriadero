import React from 'react';

import {
    View,
    Platform,
    StatusBar,
    StyleSheet
} from 'react-native';

import {
    createNativeStackNavigator
} from '@react-navigation/native-stack';

import {
    spacing
} from '../theme';

import Aviso from '../components/Aviso';
import useAvisoExito from '../components/useAvisoExito';

import LoginScreen
from '../screens/acceso/LoginScreen';

import RegistroScreen
from '../screens/acceso/RegistroScreen';

import VerificarCorreoScreen
from '../screens/acceso/VerificarCorreoScreen';

import RecuperarContrasenaScreen
from '../screens/acceso/RecuperarContrasenaScreen';

import NuevaContrasenaScreen
from '../screens/acceso/NuevaContrasenaScreen';

import SeleccionCriaderoScreen
from '../screens/acceso/SeleccionCriaderoScreen';

import {
    Recorrido1Screen,
    Recorrido2Screen,
    Recorrido3Screen
} from '../screens/acceso/RecorridoScreens';


const Stack =
    createNativeStackNavigator();


const INSET_SUPERIOR =
    Platform.OS === 'android'
        ? (StatusBar.currentHeight || 24)
        : 48;


/**
 * Flujo de acceso del modo API: inicio de sesion o registro y, con la
 * sesion iniciada, seleccion o creacion del criadero. Solo se muestra
 * cuando la app usa la API y falta la sesion o el criadero.
 */
export default function AccesoNavigator({
    autenticado
}) {

    // Vive aquí porque al cambiar la contraseña se entra directo y las pantallas
    // sin sesión se desmontan; este navegador sigue montado.
    const exito = useAvisoExito();


    return (

        <View style={estilos.contenedor}>

            <Stack.Navigator
                screenOptions={{
                    headerShown: false
                }}
            >

                {
                    autenticado
                        ? (

                            <>

                                <Stack.Screen
                                    name="SeleccionCriadero"
                                    component={SeleccionCriaderoScreen}
                                />

                                {/* Recorrido para usuarios nuevos: se abre desde SeleccionCriadero. */}
                                <Stack.Screen
                                    name="Recorrido1"
                                    component={Recorrido1Screen}
                                />

                                <Stack.Screen
                                    name="Recorrido2"
                                    component={Recorrido2Screen}
                                />

                                <Stack.Screen
                                    name="Recorrido3"
                                    component={Recorrido3Screen}
                                />

                            </>

                        )
                        : (

                            <>

                                <Stack.Screen
                                    name="Login"
                                    component={LoginScreen}
                                />

                                <Stack.Screen
                                    name="Registro"
                                    component={RegistroScreen}
                                />

                                <Stack.Screen
                                    name="VerificarCorreo"
                                    component={VerificarCorreoScreen}
                                />

                                <Stack.Screen
                                    name="RecuperarContrasena"
                                    component={RecuperarContrasenaScreen}
                                />

                                <Stack.Screen
                                    name="NuevaContrasena"
                                >
                                    {
                                        props => (
                                            <NuevaContrasenaScreen
                                                {...props}
                                                onActualizada={
                                                    () => exito.mostrar('Contraseña actualizada')
                                                }
                                            />
                                        )
                                    }
                                </Stack.Screen>

                            </>

                        )
                }

            </Stack.Navigator>

            {
                exito.aviso ?
                <View
                    style={estilos.aviso}
                    pointerEvents="none"
                >
                    <Aviso
                        titulo={exito.aviso.titulo}
                        tono="exito"
                        duracion={0}
                        testID="acceso-aviso"
                    />
                </View>
                : null
            }

        </View>

    );

}


const estilos = StyleSheet.create({

    contenedor: {
        flex: 1
    },

    aviso: {
        position: 'absolute',
        top: INSET_SUPERIOR + spacing.sm,
        left: spacing.pantalla,
        right: spacing.pantalla,
        zIndex: 20,
        elevation: 6
    }

});
