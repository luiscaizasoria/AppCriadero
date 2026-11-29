import React, {
    useEffect,
    useRef,
    useState
} from 'react';

import {
    View,
    StyleSheet
} from 'react-native';

import {
    solicitarRecuperacion,
    restablecerContrasena
} from '../../api/accesoApi';

import {
    spacing
} from '../../theme';

import Aviso from '../../components/Aviso';
import Boton from '../../components/Boton';
import CampoTexto from '../../components/CampoTexto';
import useAvisoExito from '../../components/useAvisoExito';
import useGuardaEnvio from '../../components/useGuardaEnvio';
import useValidacion from '../../components/useValidacion';

import {
    PantallaAcceso,
    CampoContrasena,
    MensajeError
} from './componentesAcceso';

import {
    segundosDe,
    mensajeDeRecuperacion
} from './RecuperarContrasenaScreen';


const SEGUNDOS_REENVIO = 60;

const MENSAJE_CODIGO_PEDIDO =
    'Si el correo está registrado, te enviamos un código. Revisa también la carpeta de spam.';

const MENSAJE_CONTRASENA_CORTA =
    'La contraseña debe tener al menos 8 caracteres';


export default function NuevaContrasenaScreen({
    navigation,
    route,
    onActualizada
}) {

    const email = route?.params?.email || '';

    const [codigo, setCodigo] =
        useState('');

    const [password, setPassword] =
        useState('');

    const [repetida, setRepetida] =
        useState('');

    // 0 llega desde «Ya tengo un código»: el reenvío queda disponible y,
    // si aún no toca, la API responde con los segundos que faltan.
    const [segundos, setSegundos] =
        useState(() => {

            const n = Number(
                route?.params?.resendAfterSeconds ?? SEGUNDOS_REENVIO
            );

            return Number.isFinite(n) ? n : SEGUNDOS_REENVIO;

        });

    const [guardando, setGuardando] =
        useState(false);

    const [reenviando, setReenviando] =
        useState(false);

    const [error, setError] =
        useState(null);


    const guardia = useGuardaEnvio();
    const scrollRef = useRef(null);
    const v = useValidacion(scrollRef);
    const exito = useAvisoExito();


    // Cuenta atrás del reenvío.
    useEffect(() => {

        if (segundos <= 0) {
            return undefined;
        }

        const temporizador = setTimeout(
            () => setSegundos(s => Math.max(0, s - 1)),
            1000
        );

        return () => clearTimeout(temporizador);

    }, [segundos]);


    const cambiar = async () => {

        const fallos = [
            codigo.length !== 6 &&
                ['codigo', 'Ingresa el código de 6 dígitos.'],
            !password &&
                ['password', MENSAJE_CONTRASENA_CORTA],
            password !== repetida &&
                ['repetida', 'Las contraseñas no coinciden.']
        ].filter(Boolean);

        if (fallos.length > 0) {

            setError(null);

            v.fallar(
                fallos.map(([campo]) => campo),
                fallos.map(([, mensaje]) => mensaje)
            );

            return;

        }

        try {

            setGuardando(true);

            setError(null);

            v.limpiarTodo();

            // Al terminar, guardarSesion cambia el estado y App pasa a SeleccionCriadero.
            await restablecerContrasena({
                email,
                code: codigo,
                password
            });

            // El aviso lo muestra AccesoNavigator, que sigue montado.
            onActualizada?.();

        }
        catch (err) {

            const mensaje =
                mensajeDeRecuperacion(err, 'No fue posible cambiar la contraseña.');

            if (err?.code === 'INVALID_VERIFICATION_CODE') {

                v.fallar('codigo', mensaje);

            }
            else if (mensaje === MENSAJE_CONTRASENA_CORTA) {

                v.fallar('password', mensaje);

            }
            else {

                setError(mensaje);

            }

        }
        finally {

            setGuardando(false);

        }

    };


    const reenviar = async () => {

        try {

            setReenviando(true);

            setError(null);

            v.limpiarTodo();

            const data = await solicitarRecuperacion({ email });

            setCodigo('');

            setSegundos(
                Number(data?.resendAfterSeconds) || SEGUNDOS_REENVIO
            );

            exito.mostrar(
                undefined,
                MENSAJE_CODIGO_PEDIDO
            );

        }
        catch (err) {

            const s = segundosDe(err);

            if (err?.code === 'RATE_LIMITED' && s) {

                setSegundos(s);

            }

            setError(
                mensajeDeRecuperacion(err, 'No fue posible enviar el código.')
            );

        }
        finally {

            setReenviando(false);

        }

    };


    return (

        <PantallaAcceso
            titulo="Nueva contraseña"
            subtitulo="Escribe el código y tu contraseña nueva."
            compacta
            scrollRef={scrollRef}
            testID="pantalla-nueva-contrasena"
        >

            {/* Mismo texto siempre; tras reenviar se resalta unos segundos. */}
            <View style={estilos.aviso}>
                <Aviso
                    mensaje={MENSAJE_CODIGO_PEDIDO}
                    tono={exito.aviso ? 'exito' : 'info'}
                    duracion={0}
                    testID="nueva-aviso-codigo"
                />
            </View>

            <CampoTexto
                etiqueta="Código"
                icono="contrasena"
                value={codigo}
                onChangeText={
                    texto => setCodigo(
                        texto.replace(/[^0-9]/g, '').slice(0, 6)
                    )
                }
                placeholder="000000"
                keyboardType="number-pad"
                maxLength={6}
                autoCorrect={false}
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                testID="nueva-codigo"
                {...v.props('codigo')}
            />

            <CampoContrasena
                etiqueta="Contraseña nueva"
                value={password}
                onChangeText={setPassword}
                placeholder="Contraseña nueva"
                testID="nueva-contrasena"
                {...v.props('password')}
            />

            <CampoContrasena
                etiqueta="Repetir contraseña"
                value={repetida}
                onChangeText={setRepetida}
                placeholder="Repetir contraseña"
                testID="nueva-repetir"
                {...v.props('repetida')}
            />

            <MensajeError mensaje={error} />

            <Boton
                titulo="Cambiar contraseña"
                onPress={guardia(cambiar)}
                guardando={guardando}
                tituloGuardando="Guardando..."
                testID="nueva-cambiar"
                style={estilos.principal}
            />

            <View style={estilos.enlace}>

                <Boton
                    titulo={
                        segundos > 0
                            ? `Reenviar código (${segundos} s)`
                            : 'Reenviar código'
                    }
                    variante="terciario"
                    onPress={guardia(reenviar)}
                    guardando={reenviando}
                    tituloGuardando="Enviando..."
                    disabled={segundos > 0}
                    testID="nueva-reenviar"
                />

            </View>

            <View style={estilos.enlace}>

                <Boton
                    titulo="Volver a iniciar sesión"
                    variante="terciario"
                    onPress={() => navigation.navigate('Login')}
                    testID="nueva-volver-login"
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
