import React, {
    useRef,
    useState
} from 'react';

import {
    View,
    StyleSheet
} from 'react-native';

import {
    solicitarRecuperacion
} from '../../api/accesoApi';

import {
    spacing
} from '../../theme';

import Aviso from '../../components/Aviso';
import Boton from '../../components/Boton';
import CampoTexto from '../../components/CampoTexto';
import useGuardaEnvio from '../../components/useGuardaEnvio';
import useValidacion from '../../components/useValidacion';

import {
    PantallaAcceso,
    MensajeError
} from './componentesAcceso';


export function segundosDe(err) {

    const valor =
        err?.data?.retryAfterSeconds ??
        err?.data?.data?.retryAfterSeconds;

    const n = Number(valor);

    return Number.isFinite(n) && n > 0
        ? Math.ceil(n)
        : null;

}


// Mensajes en español por código de error de la API (recuperación de contraseña).
export function mensajeDeRecuperacion(err, valorPorDefecto) {

    switch (err?.code) {

        case 'INVALID_VERIFICATION_CODE':
            return 'Código incorrecto o vencido. Revisa el código o solicita uno nuevo.';

        case 'RATE_LIMITED': {

            const s = segundosDe(err);

            return s
                ? `Demasiados intentos. Espera ${s} segundos e inténtalo de nuevo.`
                : 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';

        }

        case 'NETWORK_ERROR':
            return 'No fue posible conectar con el servidor.';

        case 'CONFIGURATION_ERROR':
            return 'El servicio de correo no está disponible por ahora. Inténtalo más tarde.';

        default:
            return err?.message || valorPorDefecto;

    }

}


export default function RecuperarContrasenaScreen({
    navigation,
    route
}) {

    const [email, setEmail] =
        useState(route?.params?.email || '');

    const [procesando, setProcesando] =
        useState(false);

    const [error, setError] =
        useState(null);


    const guardia = useGuardaEnvio();
    const scrollRef = useRef(null);
    const v = useValidacion(scrollRef);


    const faltaCorreo = () => {

        if (email.trim()) {
            return false;
        }

        setError(null);

        v.fallar(
            'email',
            'Ingresa tu correo.'
        );

        return true;

    };


    // Para quien ya pidió un código y volvió atrás: no envía nada.
    const yaTengoCodigo = () => {

        if (faltaCorreo()) {
            return;
        }

        setError(null);

        navigation.navigate(
            'NuevaContrasena',
            {
                email: email.trim(),
                resendAfterSeconds: 0
            }
        );

    };


    const enviar = async () => {

        if (faltaCorreo()) {
            return;
        }

        try {

            setProcesando(true);

            setError(null);

            const data = await solicitarRecuperacion({
                email: email.trim()
            });

            navigation.navigate(
                'NuevaContrasena',
                {
                    email: email.trim(),
                    resendAfterSeconds: data?.resendAfterSeconds
                }
            );

        }
        catch (err) {

            setError(
                mensajeDeRecuperacion(err, 'No fue posible enviar el código.')
            );

        }
        finally {

            setProcesando(false);

        }

    };


    return (

        <PantallaAcceso
            titulo="Recuperar contraseña"
            subtitulo="Escribe tu correo para pedir un código de 6 dígitos."
            compacta
            scrollRef={scrollRef}
            testID="pantalla-recuperar-contrasena"
        >

            <CampoTexto
                etiqueta="Correo"
                icono="correo"
                value={email}
                onChangeText={setEmail}
                placeholder="correo@ejemplo.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                testID="recuperar-correo"
                {...v.props('email')}
            />

            <View style={estilos.aviso}>
                <Aviso
                    mensaje="Revisa también la carpeta de spam."
                    tono="info"
                    duracion={0}
                    testID="recuperar-aviso-spam"
                />
            </View>

            <MensajeError mensaje={error} />

            <Boton
                titulo="Enviar código"
                onPress={guardia(enviar)}
                guardando={procesando}
                tituloGuardando="Enviando..."
                testID="recuperar-enviar"
                style={estilos.principal}
            />

            <View style={estilos.enlace}>

                <Boton
                    titulo="Ya tengo un código"
                    variante="terciario"
                    onPress={yaTengoCodigo}
                    disabled={procesando}
                    testID="recuperar-ya-tengo-codigo"
                />

            </View>

            <View style={estilos.enlace}>

                <Boton
                    titulo="Volver a iniciar sesión"
                    variante="terciario"
                    onPress={() => navigation.navigate('Login')}
                    testID="recuperar-volver-login"
                />

            </View>

        </PantallaAcceso>

    );

}


const estilos = StyleSheet.create({

    aviso: {
        marginBottom: spacing.md
    },

    principal: {
        marginTop: spacing.sm
    },

    enlace: {
        marginTop: spacing.md
    }

});
