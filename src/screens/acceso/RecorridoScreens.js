import React, {
    useEffect,
    useRef
} from 'react';

import {
    marcarRecorridoVisto
} from '../../services/introduccion/introduccionAlmacen';

import RecorridoPaso from './RecorridoPaso';


// Acciones de salida hacia el formulario (boton «atrás» de Android o gesto).
const ACCIONES_DE_SALIDA = ['GO_BACK', 'POP', 'POP_TO_TOP'];


/**
 * Pantallas del recorrido antes de crear el criadero (pila de AccesoNavigator,
 * con la sesion iniciada). Saltar, «Crear mi criadero» y «atrás» desde la
 * primera guardan «visto» y vuelven a SeleccionCriadero (el formulario).
 */
function crearPantalla(indice) {

    const siguiente = `Recorrido${indice + 2}`;

    return function RecorridoPantalla({ navigation }) {

        const guardado = useRef(false);

        const guardarVisto = () => {

            if (guardado.current) {

                return Promise.resolve();

            }

            guardado.current = true;

            return marcarRecorridoVisto();

        };


        useEffect(() => {

            if (indice !== 0) {

                return undefined;

            }

            // «Atrás» de Android en la pantalla 1 equivale a «Saltar».
            return navigation.addListener('beforeRemove', evento => {

                if (ACCIONES_DE_SALIDA.includes(evento?.data?.action?.type)) {

                    guardarVisto();

                }

            });

        }, [navigation]);


        const salir = async () => {

            await guardarVisto();

            navigation.popToTop();

        };


        return (

            <RecorridoPaso
                indice={indice}
                onSiguiente={
                    indice < 2
                        ? () => navigation.navigate(siguiente)
                        : salir
                }
                onSaltar={salir}
                onAtras={() => navigation.goBack()}
            />

        );

    };

}


export const Recorrido1Screen = crearPantalla(0);

export const Recorrido2Screen = crearPantalla(1);

export const Recorrido3Screen = crearPantalla(2);
