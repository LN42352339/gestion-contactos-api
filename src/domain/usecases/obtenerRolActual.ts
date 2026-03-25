/**
 * Archivo: obtenerRolActual.ts
 * Capa: Domain (UseCase)
 *
 * Responsabilidad:
 * - Exponer el caso de uso "Obtener rol actual" sin conocer Firebase ni UI.
 * - Delegar la obtención del rol al contrato UsuariosRepository.
 *
 * Beneficio Clean Architecture:
 * - El dominio permanece puro. Podemos cambiar Firebase por otra fuente sin tocar el dominio.
 */

import type {UsuariosRepository} from '../repositories/UsuariosRepository';
import type {RolUsuario} from '../valueObjects/RolUsuario';

/**
 * UseCase: obtenerRolActual
 *
 * @param usuariosRepository - Implementación del contrato que sabe cómo obtener el rol.
 * @returns Función async que resuelve el rol actual (admin | congresal | parlamento | none).
 */
export const obtenerRolActual =
  (usuariosRepository: UsuariosRepository) => async (): Promise<RolUsuario> => {
    // Delegación total al repositorio (domain no conoce infraestructura)
    return usuariosRepository.obtenerRolActual();
  };
