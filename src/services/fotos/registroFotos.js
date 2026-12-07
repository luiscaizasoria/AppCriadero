/**
 * Motor de fotos activo (solo modo API). Lo registra ImageService.js.
 */

let motor = null;


export function registrarMotorFotos(nuevo) {

    motor = nuevo;

}


export function obtenerMotorFotos() {

    return motor;

}
