/**
 * Archivo: FirebaseContactosRepository.ts
 * Capa: Data (Infraestructura)
 *
 * Responsabilidad:
 * - Implementar el contrato ContactosRepository usando Firebase Firestore.
 * - Traducir consultas de Firestore a entidades del dominio (Contacto).
 *
 * Nota Clean Architecture:
 * - Esta capa SÍ conoce Firebase.
 * - Implementa una interfaz definida en Domain.
 * - Puede ser reemplazada por otra fuente de datos sin afectar al dominio.
 */

import type {ContactosRepository} from '../../domain/repositories/ContactosRepository';
import type {RolUsuario} from '../../domain/valueObjects/RolUsuario';
import type {Contacto} from '../../domain/entities/Contacto';

// Firestore (infraestructura concreta)
import {db} from '../../core/config/firebase';

/**
 * Implementación concreta del repositorio de contactos usando Firebase Firestore.
 */
export class FirebaseContactosRepository implements ContactosRepository {
  /**
   * Se suscribe a la colección de contactos según el rol del usuario.
   *
   * @param rol - Rol del usuario actual (admin | congresal | parlamento | none)
   * @param onData - Callback que recibe la lista de contactos procesados
   * @param onError - Callback que recibe errores de Firestore
   * @returns Función unsubscribe para cancelar la suscripción
   */
  subscribeContactosPorRol(
    rol: RolUsuario,
    onData: (contactos: Contacto[]) => void,
    onError: (error: Error) => void,
  ): () => void {
    /**
     * Referencia base a la colección "contactos" en Firestore
     */
    const baseRef = db.collection('contactos');

    /**
     * Regla de visibilidad a nivel de infraestructura:
     * - admin / congresal → acceso a todos los contactos
     * - parlamento       → solo contactos con categoria = "parlamento"
     *
     * Esta lógica está aquí porque depende del origen de datos (Firestore).
     */
    const consulta =
      rol === 'parlamento'
        ? baseRef.where('categoria', '==', 'parlamento')
        : baseRef;

    /**
     * Suscripción en tiempo real (onSnapshot)
     * Firestore devuelve un listener que se usa como unsubscribe.
     */
    const unsub = consulta.onSnapshot(
      snap => {
        /**
         * Transformación:
         * - Se mapea cada documento Firestore a la entidad Contacto del dominio.
         * - El ID del documento se usa como `id`.
         * - Se elimina cualquier campo "id" existente en el documento para evitar colisiones.
         */
        const data: Contacto[] = snap.docs.map(d => {
          const raw = d.data() as any;
          delete raw.id;
          return {id: d.id, ...raw} as Contacto;
        });

        // Se envían los datos al callback del UseCase / ViewModel
        onData(data);
      },
      err => {
        /**
         * Manejo de errores de Firestore:
         * - Se loguea el error para depuración
         * - Se notifica al callback onError
         */
        console.error('[FirebaseContactosRepository] snapshot error:', err);
        onError(err as Error);
      },
    );

    /**
     * Firestore devuelve una función para cancelar la suscripción.
     * Se retorna directamente para que Presentation pueda limpiarla.
     */
    return unsub;
  }
}
