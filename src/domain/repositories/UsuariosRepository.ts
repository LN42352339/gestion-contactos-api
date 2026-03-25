/**
 * Archivo: UsuariosRepository.ts
 * Capa: Domain (Repository Contract)
 *
 * Responsabilidad:
 * - Definir el contrato para obtener información del usuario actual.
 * - Especificar QUÉ se necesita, no CÓMO se obtiene.
 *
 * Nota Clean Architecture:
 * - El dominio depende de interfaces, no de implementaciones.
 * - La infraestructura (Firebase, API, etc.) implementa este contrato.
 */

import type {RolUsuario} from '../valueObjects/RolUsuario';

/**
 * Contrato del repositorio de usuarios.
 *
 * Cualquier implementación (Firebase, REST, Mock, etc.)
 * debe cumplir con este método.
 */
export interface UsuariosRepository {
  /**
   * Obtiene el rol del usuario autenticado actualmente.
   *
   * @returns RolUsuario válido:
   * - 'admin'
   * - 'congresal'
   * - 'parlamento'
   * - 'none'
   */
  obtenerRolActual(): Promise<RolUsuario>;
}
