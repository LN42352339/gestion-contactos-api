/**
 * Archivo: FirebaseUsuariosRepository.ts
 * Capa: Data (Infraestructura)
 *
 * Responsabilidad:
 * - Implementar el contrato UsuariosRepository usando Firebase Auth + Firestore.
 * - Obtener el rol del usuario autenticado actualmente.
 *
 * Nota Clean Architecture:
 * - Esta clase conoce Firebase (Auth y Firestore).
 * - Implementa una interfaz del dominio.
 * - El dominio NO depende de Firebase.
 */

import {db, authRN} from '../../core/config/firebase';
import type {RolUsuario} from '../../domain/valueObjects/RolUsuario';
import type {UsuariosRepository} from '../../domain/repositories/UsuariosRepository';

/**
 * Implementación concreta del repositorio de usuarios con Firebase.
 */
export class FirebaseUsuariosRepository implements UsuariosRepository {
  /**
   * Obtiene el rol del usuario autenticado actualmente.
   *
   * Flujo:
   * 1. Se valida que exista un usuario autenticado y tenga email.
   * 2. Se consulta la colección "usuarios" por email.
   * 3. Se normaliza el rol (lowercase + trim).
   * 4. Se valida contra los roles permitidos.
   *
   * @returns RolUsuario válido o 'none' si no existe o hay error.
   */
  async obtenerRolActual(): Promise<RolUsuario> {
    /**
     * Usuario autenticado actual desde Firebase Auth.
     */
    const user = authRN.currentUser;

    // Si no hay sesión o no hay email, no hay rol
    if (!user?.email) {
      return 'none';
    }

    try {
      /**
       * Consulta a Firestore:
       * - Colección: usuarios
       * - Filtro: email == email del usuario autenticado
       * - limit(1) porque se espera un único registro
       */
      const snap = await db
        .collection('usuarios')
        .where('email', '==', user.email)
        .limit(1)
        .get();

      // Si no existe registro, no hay rol asignado
      if (snap.empty) {
        return 'none';
      }

      /**
       * Normalización del rol:
       * - Se obtiene el campo "rol" del documento
       * - Se aplica trim y toLowerCase para evitar inconsistencias
       */
      const rol = (snap.docs[0].data().rol ?? '').trim().toLowerCase();

      /**
       * Validación explícita de roles permitidos.
       * Esto evita retornar valores inválidos al dominio.
       */
      if (rol === 'admin' || rol === 'congresal' || rol === 'parlamento') {
        return rol;
      }

      return 'none';
    } catch (err) {
      /**
       * Manejo de errores:
       * - Se loguea el error para depuración
       * - Se retorna 'none' para mantener la app en estado seguro
       */
      console.error(
        '[FirebaseUsuariosRepository.obtenerRolActual] error:',
        err,
      );
      return 'none';
    }
  }
}
