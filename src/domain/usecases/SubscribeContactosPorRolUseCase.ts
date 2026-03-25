/**
 * Archivo: SubscribeContactosPorRolUseCase.ts
 * Capa: Domain (UseCase)
 *
 * Responsabilidad:
 * - Suscribirse a cambios de contactos visibles según el rol del usuario.
 * - Retornar una función unsubscribe para cancelar la suscripción.
 *
 * Nota:
 * - El dominio no sabe si esto viene de Firestore, REST, SQLite, etc.
 */

import type {RolUsuario} from '../valueObjects/RolUsuario';
import type {Contacto} from '../entities/Contacto';
import type {ContactosRepository} from '../repositories/ContactosRepository';

export class SubscribeContactosPorRolUseCase {
  /**
   * @param repo - Implementación del repositorio de contactos (infraestructura inyectada desde fuera).
   */
  constructor(private repo: ContactosRepository) {}

  /**
   * Ejecuta la suscripción.
   *
   * @param rol - Rol del usuario actual.
   * @param onData - Callback cuando llegan datos nuevos.
   * @param onError - Callback cuando ocurre un error en la suscripción.
   * @returns Función para cancelar suscripción (unsubscribe).
   */
  execute(
    rol: RolUsuario,
    onData: (data: Contacto[]) => void,
    onError: (err: Error) => void,
  ): () => void {
    // Delegación al repositorio (la infraestructura vive en data)
    return this.repo.subscribeContactosPorRol(rol, onData, onError);
  }
}
