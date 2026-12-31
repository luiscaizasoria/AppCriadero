import * as ImagePicker
    from 'expo-image-picker';

import * as FileSystem
    from 'expo-file-system/legacy';

import {
    Alert,
    Image
} from 'react-native';

import {
    requireOptionalNativeModule
} from 'expo';

import {
    USAR_API
} from '../config/dataSource';

import * as sesion
    from '../api/sesion';

import * as fotosApi
    from '../api/fotosApi';

import {
    extraerSubDeToken
} from './introduccion/introduccionLogica';

import {
    borrarFichas
} from './cuenta/limpiezaCuenta';

import {
    crearMotorFotos
} from './fotos/motorFotos';

import {
    registrarMotorFotos
} from './fotos/registroFotos';


const LADO_MAXIMO = 1024;

const BYTES_MAXIMOS = 1024 * 1024;


// Solo en modo API; en modo V1 este archivo se comporta como siempre.
const motor = USAR_API
    ? crearMotorFotos({
        fs: FileSystem,
        sesion,
        subDeToken: extraerSubDeToken,
        api: fotosApi,
        avisar: avisarFotoSinSubir
    })
    : null;


if (motor) {

    motor.iniciar();

    registrarMotorFotos(motor);

    // Al cerrar sesión no queda en el teléfono la última ficha PDF.
    sesion.alCerrarSesionExplicito(
        () => borrarFichas(FileSystem)
    );

}


export async function seleccionarFotoGaleria() {

    const permission =
        await ImagePicker
            .requestMediaLibraryPermissionsAsync();


    if (!permission.granted) {

        throw new Error(
            'PERMISO_GALERIA_DENEGADO'
        );

    }


    const result =
        await ImagePicker
            .launchImageLibraryAsync({

                mediaTypes: [
                    'images'
                ],

                allowsEditing: true,

                aspect: [
                    1,
                    1
                ],

                quality: 0.85

            });


    if (result.canceled) {

        return null;

    }


    return result.assets[0].uri;

}


export async function tomarFotoCamara() {

    const permission =
        await ImagePicker
            .requestCameraPermissionsAsync();


    if (!permission.granted) {

        throw new Error(
            'PERMISO_CAMARA_DENEGADO'
        );

    }


    const result =
        await ImagePicker
            .launchCameraAsync({

                mediaTypes: [
                    'images'
                ],

                allowsEditing: true,

                aspect: [
                    1,
                    1
                ],

                quality: 0.85

            });


    if (result.canceled) {

        return null;

    }


    return result.assets[0].uri;

}


export async function guardarFotoAve(
    uriTemporal,
    codigoAve
) {

    if (!uriTemporal) {

        return null;

    }


    if (!FileSystem.documentDirectory) {

        throw new Error(
            'DIRECTORIO_DOCUMENTOS_NO_DISPONIBLE'
        );

    }


    if (motor) {

        return guardarFotoParaSubir(
            uriTemporal
        );

    }


    const codigoSeguro =
        limpiarNombre(
            codigoAve
        );


    const directorio =
        `${FileSystem.documentDirectory}` +
        `kikirikis/aves/` +
        `${codigoSeguro}/`;


    await FileSystem
        .makeDirectoryAsync(
            directorio,
            {
                intermediates: true
            }
        );


    const extension =
        obtenerExtension(
            uriTemporal
        );


    const nombreArchivo =
        `foto_${Date.now()}_` +
        `${Math.random()
            .toString(36)
            .substring(2, 8)}` +
        `.${extension}`;


    const destino =
        `${directorio}${nombreArchivo}`;


    await FileSystem.copyAsync({

        from:
            uriTemporal,

        to:
            destino

    });


    return destino;

}


// Modo API: reduce la foto y la deja como borrador; no usa la red.
async function guardarFotoParaSubir(
    uriTemporal
) {

    const preparada =
        await prepararFoto(
            uriTemporal
        );


    if (!preparada) {

        Alert.alert(
            'Foto no preparada',
            'No fue posible reducir la foto en este teléfono. Se guardará sin la foto nueva.'
        );

        return null;

    }


    return motor.crearBorrador(
        preparada
    );

}


async function prepararFoto(uri) {

    const manipulador =
        cargarManipulador();


    if (manipulador) {

        try {

            const resultado =
                await manipulador.manipulateAsync(
                    uri,
                    await accionesDeReduccion(uri),
                    {
                        compress: 0.7,
                        format: manipulador.SaveFormat.JPEG
                    }
                );

            if (await pesaPoco(resultado.uri)) {

                return resultado.uri;

            }

        }
        catch (error) {

            console.warn('No fue posible reducir la foto.');

        }

    }


    // Sin reducción solo sirve un JPEG que el servidor acepte.
    return await esJpeg(uri) && await pesaPoco(uri)
        ? uri
        : null;

}


// Carga perezosa: hay instalaciones sin el módulo nativo. Se comprueba antes
// del require porque Metro trata como fatal el fallo al evaluar un módulo.
export function cargarManipulador() {

    try {

        if (!requireOptionalNativeModule('ExpoImageManipulator')) {

            return null;

        }

        return require('expo-image-manipulator');

    }
    catch (error) {

        return null;

    }

}


/** Acciones para que el lado mayor no pase de `ladoMaximo` (nunca amplía). */
export async function accionesDeReduccion(uri, ladoMaximo = LADO_MAXIMO) {

    const medidas =
        await new Promise(
            resolver => Image.getSize(
                uri,
                (width, height) => resolver({ width, height }),
                () => resolver(null)
            )
        );


    if (
        medidas &&
        Math.max(medidas.width, medidas.height) <= ladoMaximo
    ) {

        return [];

    }


    return [{
        resize:
            medidas && medidas.height > medidas.width
                ? { height: ladoMaximo }
                : { width: ladoMaximo }
    }];

}


async function pesaPoco(uri) {

    const info =
        await FileSystem.getInfoAsync(uri);

    return info.exists && info.size <= BYTES_MAXIMOS;

}


export async function esJpeg(uri) {

    try {

        const inicio =
            await FileSystem.readAsStringAsync(
                uri,
                {
                    encoding: 'base64',
                    position: 0,
                    length: 3
                }
            );

        return inicio.startsWith('/9j/');

    }
    catch (error) {

        return false;

    }

}


function avisarFotoSinSubir(codigo, mensaje) {

    // El tope por hora cambia con el criadero: manda el texto del servidor.
    const motivo =
        (codigo === 'FOTO_LIMITE_HORA' && mensaje?.trim()) ||
        fotosApi.MOTIVOS_FOTO[codigo];

    Alert.alert(
        'Foto sin subir',
        `${motivo} La foto sigue en este teléfono.`
    );

}


function limpiarNombre(
    value
) {

    return String(
        value || 'AVE'
    )
        .trim()
        .replace(
            /[^a-zA-Z0-9_-]/g,
            '_'
        );

}


function obtenerExtension(
    uri
) {

    const limpio =
        String(uri)
            .split('?')[0];


    const match =
        limpio.match(
            /\.([a-zA-Z0-9]+)$/
        );


    if (!match) {

        return 'jpg';

    }


    const extension =
        match[1]
            .toLowerCase();


    const permitidas = [

        'jpg',
        'jpeg',
        'png',
        'webp'

    ];


    return permitidas.includes(
        extension
    )
        ? extension
        : 'jpg';

}