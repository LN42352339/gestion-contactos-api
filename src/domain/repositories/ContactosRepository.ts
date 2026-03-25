// src/domain/repositories/ContactosRepository.ts

import type {Contacto} from '../entities/Contacto';
import type {RolUsuario} from '../valueObjects/RolUsuario';

export interface ContactosRepository {
  /**
   * Se suscribe a los contactos visibles según el rol.
   * Devuelve una función para cancelar la suscripción (unsubscribe).
   */
  subscribeContactosPorRol(
    rol: RolUsuario,
    onData: (contactos: Contacto[]) => void,
    onError: (error: Error) => void,
  ): () => void;
}
