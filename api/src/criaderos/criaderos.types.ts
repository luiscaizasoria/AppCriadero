/**
 * Tipos para el módulo de Criaderos
 */

export interface CreateCriaderoRequest {
  nombre: string;
  descripcion?: string | null;
  pais: string;
  provincia?: string | null;
  ciudad?: string | null;
  direccion?: string | null;
  telefono?: string | null;
  correoContacto?: string | null;
}

/** Datos del criadero para el encabezado de la ficha PDF; null en lo no registrado. */
export interface CriaderoDetalle {
  id: string;
  nombre: string;
  pais: string | null;
  provincia: string | null;
  ciudad: string | null;
  telefono: string | null;
  /** Correo de la cuenta del propietario (users.email), no correo_contacto. */
  correoCuenta: string;
}

export interface GetCriaderoResponse {
  success: true;
  data: { criadero: CriaderoDetalle };
}

export interface CreateCriaderoResponse {
  success: true;
  data: {
    id: string;
    userId: string;
    nombre: string;
    onboardingCompletado: boolean;
    catalogoItemsGenerados: number;
  };
}

export interface ListCriaderosResponse {
  success: true;
  data: {
    criaderos: {
      id: string;
      nombre: string;
      onboardingCompletado: boolean;
    }[];
  };
}

export interface ErrorResponse {
  success: false;
  error: string;
  message: string;
}
