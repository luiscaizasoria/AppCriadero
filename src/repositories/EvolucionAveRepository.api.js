/**
 * EvolucionAveRepository contra la API (modo API). Misma firma que V1:
 * registrarEvolucionAve({ aveId, fotoUri, pesoGramos, alturaCm, largoCm,
 * caracteristicas, observacion }). Devuelve undefined. Error de V1:
 * AVE_NO_ENCONTRADA. No se envia fotoUri: una foto nueva se marca con
 * fotoNueva y se sube despues (documents/specs/fotos-r2.md).
 *
 * obtenerEvolucionAve no tiene llamadores ni endpoint: la fachada la deja
 * en SQLite.
 */

import {
    apiFetch
} from '../api/apiClient';

import {
    rutaAves,
    traducirErrorAve
} from '../api/avesApi';

import {
    guardarConFoto
} from '../services/fotos/puenteFotos';


export async function registrarEvolucionAve({
    aveId,
    fotoUri,
    pesoGramos,
    alturaCm,
    largoCm,
    caracteristicas,
    observacion
}) {

    const ruta = await rutaAves();

    try {

        await guardarConFoto({
            aveId,
            fotoUri,
            enviar: fotoNueva => apiFetch(
                `${ruta}/${encodeURIComponent(aveId)}/evolucion`,
                {
                    method: 'POST',
                    body: {
                        fotoNueva: fotoNueva || undefined,
                        pesoGramos,
                        alturaCm,
                        largoCm,
                        caracteristicas,
                        observacion
                    }
                }
            )
        });

    }
    catch (error) {

        throw traducirErrorAve(error);

    }

}
