import React, {
    useCallback,
    useEffect,
    useRef,
    useState
} from 'react';

import {
    Alert,
    BackHandler,
    ScrollView,
    StyleSheet,
    Text
} from 'react-native';

import {
    eliminarCuenta
} from '../../api/cuentaApi';

import {
    obtenerEstado,
    obtenerToken,
    cerrarSesion
} from '../../api/sesion';

import {
    obtenerIdTokenGoogle,
    cerrarSesionGoogle
} from '../../api/googleReautenticacion';

import {
    extraerSubDeToken
} from '../../services/introduccion/introduccionLogica';

import {
    debeLimpiarPorError,
    limpiarDatosLocalesDeLaApp
} from '../../services/cuenta/limpiezaCuenta';

import {
    colors,
    spacing,
    typography
} from '../../theme';

import FondoPantalla from '../../components/FondoPantalla';
import Tarjeta from '../../components/Tarjeta';
import Boton from '../../components/Boton';
import CampoTexto from '../../components/CampoTexto';
import useGuardaEnvio from '../../components/useGuardaEnvio';
import useValidacion from '../../components/useValidacion';

import {
    CampoContrasena,
    MensajeError
} from './componentesAcceso';


export const PALABRA_CONFIRMACION = 'ELIMINAR';

const MENSAJE_SIN_CONEXION =
    'Sin conexión. No se borró nada. Revisa tu internet e inténtalo de nuevo.';

const TEXTO_QUE_SE_BORRA =
    'Se eliminará tu cuenta y todos tus datos: criaderos, aves, jaulas, ' +
    'huevos, movimientos de finanzas, clientes y bajas, catálogos y fotos. ' +
    'Es inmediato y no se puede deshacer. No hay copia de seguridad ni ' +
    'período de gracia.';


/** Comparación de la palabra de confirmación (sin mayúsculas ni espacios en los extremos). */
export function confirmacionValida(texto) {

    return String(texto ?? '').trim().toUpperCase() === PALABRA_CONFIRMACION;

}


export function mensajeDeEliminacion(err) {

    switch (err?.code) {

        case 'NETWORK_ERROR':
            return MENSAJE_SIN_CONEXION;

        case 'RATE_LIMITED': {

            const n = Number(
                err?.data?.retryAfterSeconds ??
                err?.data?.data?.retryAfterSeconds
            );

            return Number.isFinite(n) && n > 0
                ? `Demasiados intentos. Espera ${Math.ceil(n)} segundos e inténtalo de nuevo.`
                : 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';

        }

        // Fallos de Google al responder el servidor: con su código estable.
        case 'INVALID_GOOGLE_TOKEN':
        case 'GOOGLE_NOT_CONFIGURED':
        case 'GOOGLE_UNAVAILABLE':
            return `${err.message || 'No fue posible confirmar con Google.'} Código: ${err.code}`;

        default:
            return err?.message || 'No fue posible eliminar la cuenta.';

    }

}


export default function EliminarCuentaScreen({
    navigation
}) {

    const [confirmacion, setConfirmacion] =
        useState('');

    const [password, setPassword] =
        useState('');

    const [eliminando, setEliminando] =
        useState(false);

    const [error, setError] =
        useState(null);

    const [resaltarGoogle, setResaltarGoogle] =
        useState(false);


    const guardia = useGuardaEnvio();
    const scrollRef = useRef(null);
    const v = useValidacion(scrollRef);

    const activo = useRef(true);
    const enCurso = useRef(false);

    useEffect(() => {

        activo.current = true;

        return () => {

            activo.current = false;

        };

    }, []);


    // Sin volver atrás mientras el servidor borra (puede tardar hasta 30 s).
    useEffect(() => {

        const quitarAntes = navigation.addListener(
            'beforeRemove',
            evento => {

                if (enCurso.current) {

                    evento.preventDefault();

                }

            }
        );

        const suscripcion = BackHandler.addEventListener(
            'hardwareBackPress',
            () => enCurso.current
        );

        return () => {

            quitarAntes();

            suscripcion.remove();

        };

    }, [navigation]);


    const palabraOk = confirmacionValida(confirmacion);


    const terminar = useCallback(async (sub, criaderoIds, cerrar) => {

        // 1 y 2: caché de fotos, cola de subidas y claves de introducción.
        try {

            await limpiarDatosLocalesDeLaApp({ sub, criaderoIds });

        }
        catch (e) {

            console.warn('No fue posible limpiar los datos locales de la cuenta.');

        }

        // 3: volver al acceso. Si apiFetch ya expiró la sesión (401), no hace falta.
        if (cerrar) {

            await cerrarSesionGoogle();

            try {

                await cerrarSesion();

            }
            catch (e) {

                console.warn('No fue posible cerrar la sesión.');

            }

        }

    }, []);


    const ejecutar = async obtenerCredencial => {

        if (!palabraOk) {

            v.fallar(
                'confirmacion',
                `Escribe ${PALABRA_CONFIRMACION} para continuar.`
            );

            return;

        }

        enCurso.current = true;

        setEliminando(true);

        setError(null);

        setResaltarGoogle(false);

        v.limpiarTodo();

        let terminado = false;

        try {

            const credencial = await obtenerCredencial();

            if (!credencial) {

                // Cancelado en Google: no hay error ni cambios.
                return;

            }

            // Antes de llamar: tras el borrado ya no hay token del que leer la cuenta.
            const sub = extraerSubDeToken(await obtenerToken());

            const criaderoActual = obtenerEstado().criaderoId;

            let data;

            try {

                data = await eliminarCuenta(credencial);

            }
            catch (err) {

                // 401 ACCOUNT_DELETED: la cuenta ya no existe (apiFetch cerró la
                // sesión local). Cualquier otro 401 (token vencido o inválido) no
                // borra nada: la cola de fotos sin subir se conserva.
                if (debeLimpiarPorError(err, sub)) {

                    terminado = true;

                    await terminar(
                        sub,
                        criaderoActual ? [criaderoActual] : [],
                        false
                    );

                    return;

                }

                throw err;

            }

            terminado = true;

            await terminar(sub, data.criaderoIds, true);

        }
        catch (err) {

            if (err?.code === 'GOOGLE_NO_DISPONIBLE') {

                Alert.alert('Google', err.message);

                return;

            }

            const mensaje = mensajeDeEliminacion(err);

            const sinContrasena =
                err?.code === 'INVALID_CREDENTIALS' &&
                /no tiene contraseña/i.test(err?.message || '');

            if (sinContrasena) {

                setResaltarGoogle(true);

            }
            else if (err?.code === 'INVALID_CREDENTIALS') {

                v.fallar('password', mensaje);

            }

            setError(mensaje);

            Alert.alert('No se pudo eliminar la cuenta', mensaje);

        }
        finally {

            enCurso.current = false;

            if (activo.current && !terminado) {

                setEliminando(false);

            }

        }

    };


    const confirmar = obtenerCredencial => {

        if (!palabraOk) {

            v.fallar(
                'confirmacion',
                `Escribe ${PALABRA_CONFIRMACION} para continuar.`
            );

            return;

        }

        Alert.alert(
            'Eliminar mi cuenta',
            'Se borrarán tu cuenta y todos tus datos de inmediato. Esta acción no se puede deshacer.',
            [
                {
                    text: 'Cancelar',
                    style: 'cancel'
                },
                {
                    text: 'Eliminar',
                    style: 'destructive',
                    onPress: () => ejecutar(obtenerCredencial)
                }
            ]
        );

    };


    const conContrasena = () => confirmar(
        async () => password
            ? { password }
            : null
    );

    const conGoogle = () => confirmar(
        async () => {

            const idToken = await obtenerIdTokenGoogle();

            return idToken ? { idToken } : null;

        }
    );


    return (

        <FondoPantalla>

            <ScrollView
                ref={scrollRef}
                contentContainerStyle={estilos.contenido}
                keyboardShouldPersistTaps="handled"
                testID="pantalla-eliminar-cuenta"
            >

                <Tarjeta>

                    <Text
                        style={estilos.titulo}
                        accessibilityRole="header"
                    >
                        Eliminar mi cuenta
                    </Text>

                    <Text style={estilos.texto}>
                        {TEXTO_QUE_SE_BORRA}
                    </Text>

                </Tarjeta>

                <CampoTexto
                    etiqueta={`Escribe ${PALABRA_CONFIRMACION} para confirmar`}
                    value={confirmacion}
                    onChangeText={setConfirmacion}
                    placeholder={PALABRA_CONFIRMACION}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    editable={!eliminando}
                    testID="eliminar-cuenta-confirmacion"
                    {...v.props('confirmacion')}
                />

                <CampoContrasena
                    etiqueta="Contraseña"
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Tu contraseña"
                    editable={!eliminando}
                    testID="eliminar-cuenta-password"
                    {...v.props('password')}
                />

                <MensajeError
                    mensaje={error}
                    testID="eliminar-cuenta-error"
                />

                <Boton
                    titulo="Eliminar mi cuenta"
                    variante="peligro"
                    onPress={guardia(conContrasena)}
                    guardando={eliminando}
                    tituloGuardando="Eliminando tu cuenta…"
                    disabled={!palabraOk || !password}
                    testID="eliminar-cuenta-confirmar"
                />

                <Text style={estilos.o}>
                    o, si tu cuenta usa Google
                </Text>

                <Boton
                    titulo="Confirmar con Google"
                    variante={resaltarGoogle ? 'peligro' : 'secundario'}
                    onPress={guardia(conGoogle)}
                    disabled={!palabraOk || eliminando}
                    testID="eliminar-cuenta-google"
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

    titulo: {
        ...typography.subtitulo,
        color: colors.dangerText
    },

    texto: {
        ...typography.cuerpo,
        color: colors.text,
        marginTop: spacing.sm
    },

    o: {
        ...typography.etiqueta,
        color: colors.textSecondary,
        textAlign: 'center',
        marginVertical: spacing.md
    }

});
