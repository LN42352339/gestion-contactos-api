/**
 * Archivo: useContactListViewModel.ts
 * Capa: Presentation (MVVM - ViewModel)
 *
 * Responsabilidad:
 * - Administrar el estado y la lógica de presentación para la pantalla de lista de contactos.
 * - Escuchar cambios de autenticación (Auth) para obtener el rol del usuario.
 * - Suscribirse a los contactos visibles según el rol (a través de UseCases).
 * - Aplicar reglas de visibilidad (ej: ocultar "DISPONIBLE" para no-admin).
 * - Filtrar contactos por búsqueda.
 *
 * Nota Clean Architecture:
 * - Este ViewModel NO consulta Firebase directo.
 * - Consume UseCases desde el container (DI simple).
 */

import {useEffect, useMemo, useRef, useState} from 'react';
import type {Contacto} from '../../domain/entities/Contacto';
import type {RolUsuario} from '../../domain/valueObjects/RolUsuario';

// ===== Infraestructura mínima permitida en Presentation =====
// Auth se usa para escuchar sesión (evento del framework).
import {authRN} from '../../core/config/firebase';

// Container: entrega UseCases ya construidos (sin "new" aquí).
import {container} from '../../core/di/container';

// ===== Helpers de presentación (funciones puras) =====

/**
 * Convierte cualquier valor a string seguro, sin null/undefined,
 * y con trim para evitar espacios.
 */
const s = (v: unknown) => (v == null ? '' : String(v)).trim();

/**
 * Construye el nombre completo en MAYÚSCULAS.
 * Prioriza `nombreCompleto` si existe; si no, arma con partes.
 *
 * Se usa para detectar "DISPONIBLE" y para búsquedas.
 */
const buildNombreUpper = (c: any) => {
  const nc = s(c?.nombreCompleto);
  if (nc) {
    return nc.toUpperCase();
  }

  const parts = [
    s(c?.primerNombre),
    s(c?.segundoNombre),
    s(c?.primerApellido),
    s(c?.segundoApellido),
  ].filter(Boolean);

  return (parts.join(' ') || '').toUpperCase();
};

/**
 * Regla de negocio de presentación:
 * - Un contacto se considera "disponible" si su nombre contiene "DISPONIBLE".
 * - Para roles no-admin, estos contactos se ocultan.
 */
const esDisponible = (c: Contacto) =>
  buildNombreUpper(c).includes('DISPONIBLE');

/**
 * Hook ViewModel (MVVM)
 *
 * Expone:
 * - lista visible (según rol)
 * - lista filtrada (según búsqueda)
 * - estado de carga
 * - rol del usuario
 * - contador total visible
 */
export function useContactListViewModel() {
  // ===== Estado principal (State) =====
  const [contactos, setContactos] = useState<Contacto[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [loading, setLoading] = useState(true);
  const [rol, setRol] = useState<RolUsuario>('none');

  // ===== Flags derivados =====
  const isAdmin = rol === 'admin';

  // ===== Control de loading mínimo (evita parpadeos UI) =====
  const loadingStartedAtRef = useRef<number>(Date.now());

  /**
   * Asegura que el loading no se apague "demasiado rápido" para evitar flicker.
   * Aplica un mínimo de 250ms cuando se está cargando información.
   */
  const setLoadingSafely = (v: boolean) => {
    if (v) {
      loadingStartedAtRef.current = Date.now();
      setLoading(true);
      return;
    }
    const elapsed = Date.now() - loadingStartedAtRef.current;
    const wait = Math.max(0, 250 - elapsed);
    setTimeout(() => setLoading(false), wait);
  };

  // ===== Efecto principal: Auth + Rol + Suscripción a contactos =====
  useEffect(() => {
    // Referencia a la suscripción activa a contactos
    let unsubContactos: null | (() => void) = null;

    /**
     * Listener de cambios de autenticación.
     * - Cuando el usuario cambia (login / logout), se recalcula rol y se re-suscribe contactos.
     */
    const unsubAuth = authRN.onAuthStateChanged(async user => {
      // 1) Limpia suscripción anterior (si existía)
      if (unsubContactos) {
        unsubContactos();
        unsubContactos = null;
      }

      // 2) Resetea estado base al cambiar sesión
      setContactos([]);
      setRol('none');

      // 3) Si no hay sesión, termina y desactiva loading
      if (!user) {
        setLoadingSafely(false);
        return;
      }

      // 4) Hay sesión → activamos loading
      setLoadingSafely(true);

      // 5) Obtener rol actual (UseCase en domain)
      const nuevoRol = await container.obtenerRolActual();
      setRol(nuevoRol);

      // 6) Si no tiene rol válido, no se suscribe a contactos
      if (nuevoRol === 'none') {
        setContactos([]);
        setLoadingSafely(false);
        return;
      }

      // 7) Suscribirse a contactos según rol (UseCase)
      unsubContactos = container.subscribeContactosPorRol.execute(
        nuevoRol,
        data => {
          // Datos recibidos: guardamos y apagamos loading
          setContactos(data);
          setLoadingSafely(false);
        },
        err => {
          // Error: limpiamos y apagamos loading
          console.error('[contactos] subscribe error:', err);
          setContactos([]);
          setLoadingSafely(false);
        },
      );
    });

    /**
     * Cleanup:
     * - Cancela suscripción a contactos
     * - Cancela listener de Auth
     */
    return () => {
      if (unsubContactos) {
        unsubContactos();
      }
      unsubAuth();
    };
  }, []);

  // ===== Lista visible según rol =====
  /**
   * Regla:
   * - admin: ve todo
   * - otros: no ven contactos "DISPONIBLE"
   */
  const visibles = useMemo(() => {
    return isAdmin ? contactos : contactos.filter(c => !esDisponible(c));
  }, [contactos, isAdmin]);

  // ===== Filtro por búsqueda =====
  /**
   * Filtra por múltiples campos concatenados.
   * - Se busca por nombre, apellidos, teléfono, área, cargo, etc.
   */
  const filtrados = useMemo(() => {
    const t = busqueda.toLowerCase();
    if (!t) {
      return visibles;
    }

    return visibles.filter(c =>
      [
        s(c.primerNombre),
        s(c.segundoNombre),
        s(c.primerApellido),
        s(c.segundoApellido),
        s(c.telefono),
        s(c.area),
        s(c.cargo),
        s((c as any).operador),
        s((c as any).nombreCompleto),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(t),
    );
  }, [busqueda, visibles]);

  // ===== API pública del ViewModel =====
  return {
    contactos: visibles,
    filtrados,
    busqueda,
    setBusqueda,
    loading,
    rol,
    isAdmin,
    total: visibles.length,
  };
}
