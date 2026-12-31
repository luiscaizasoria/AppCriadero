/**
 * Validacion y cuerpo del formulario «Nuevo criadero» (logica pura).
 * Obligatorios: nombre y pais. Lo opcional vacio no se envia.
 */

import {
    MENSAJE_TELEFONO_NO_VALIDO,
    normalizarTelefono
} from './telefonoLogica';


export const MENSAJE_OBLIGATORIOS =
    'Completa el nombre y el país del criadero.';


/**
 * @param formulario  { nombre, pais, provincia, ciudad, telefono } en texto
 * @param isoTelefono pais elegido en el selector (independiente de `pais`)
 * @returns {{ errores: Array<{ campo, mensaje }>, datos: object|null }}
 */
export function prepararCriadero(formulario, isoTelefono) {

    const texto = campo => String(formulario?.[campo] ?? '').trim();

    const errores = ['nombre', 'pais']
        .filter(campo => !texto(campo))
        .map(campo => ({ campo, mensaje: MENSAJE_OBLIGATORIOS }));

    const telefono = normalizarTelefono(texto('telefono'), isoTelefono);

    if (!telefono.valido) {

        errores.push({
            campo: 'telefono',
            mensaje: MENSAJE_TELEFONO_NO_VALIDO
        });

    }

    if (errores.length) {

        return { errores, datos: null };

    }

    const datos = {
        nombre: texto('nombre'),
        pais: texto('pais')
    };

    for (const campo of ['provincia', 'ciudad']) {

        if (texto(campo)) {

            datos[campo] = texto(campo);

        }

    }

    if (telefono.e164) {

        datos.telefono = telefono.e164;

    }

    return { errores: [], datos };

}
