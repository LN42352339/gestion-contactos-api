/**
 * Archivo: container.ts
 * Capa: Core (Dependency Injection / Composition Root)
 *
 * Responsabilidad:
 * - Centralizar la creación de dependencias de la aplicación.
 * - Instanciar repositorios de infraestructura.
 * - Construir y exponer casos de uso del dominio listos para consumir.
 *
 * Beneficio:
 * - Evita crear dependencias directamente en Presentation.
 * - Facilita el mantenimiento, pruebas y reemplazo de implementaciones.
 *
 * Nota:
 * - Se usa un DI simple (sin librerías externas) para mantener claridad,
 *   control y facilidad de explicación ante jurado.
 */

import {FirebaseUsuariosRepository} from '../../data/repositories/FirebaseUsuariosRepository';
import {FirebaseContactosRepository} from '../../data/repositories/FirebaseContactosRepository';

import {obtenerRolActual} from '../../domain/usecases/obtenerRolActual';
import {SubscribeContactosPorRolUseCase} from '../../domain/usecases/SubscribeContactosPorRolUseCase';

/**
 * ===== Repositorios (Infraestructura) =====
 *
 * Implementaciones concretas que conocen Firebase.
 * Cumplen los contratos definidos en la capa Domain.
 */
const usuariosRepository = new FirebaseUsuariosRepository();
const contactosRepository = new FirebaseContactosRepository();

/**
 * ===== Casos de Uso (Domain) =====
 *
 * Se crean usando inyección de dependencias.
 * Presentation consume estos casos sin conocer su implementación interna.
 */
export const container = {
  /**
   * Repositorios expuestos (opcional).
   * Útil para pruebas, depuración o ampliaciones futuras.
   */
  usuariosRepository,
  contactosRepository,

  /**
   * UseCase funcional:
   * - obtenerRolActual devuelve una función lista para ejecutar.
   */
  obtenerRolActual: obtenerRolActual(usuariosRepository),

  /**
   * UseCase basado en clase:
   * - subscribeContactosPorRol expone el método execute().
   */
  subscribeContactosPorRol: new SubscribeContactosPorRolUseCase(
    contactosRepository,
  ),
};
