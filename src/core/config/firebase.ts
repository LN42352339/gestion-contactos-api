/**
 * Archivo: firebase.ts
 * Capa: Core (Configuración / Infraestructura base)
 *
 * Responsabilidad:
 * - Exponer instancias configuradas de Firebase Auth, Firestore y Storage.
 * - Centralizar el acceso a Firebase para toda la aplicación.
 *
 * Nota técnica:
 * - En React Native Firebase NO se usa firebaseConfig ni initializeApp().
 * - La configuración se realiza mediante:
 *   - Android: google-services.json
 *   - iOS: GoogleService-Info.plist
 *
 * Beneficio:
 * - Evita configuraciones duplicadas.
 * - Facilita el mantenimiento y cambios futuros.
 */

import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import storage from '@react-native-firebase/storage';

/**
 * Instancia única de Firebase Authentication.
 * Usada para:
 * - Login
 * - Logout
 * - Escuchar cambios de sesión (onAuthStateChanged)
 */
export const authRN = auth();

/**
 * Instancia única de Firestore.
 * Usada para:
 * - Consultas
 * - Suscripciones en tiempo real
 * - Persistencia de datos
 */
export const db = firestore();

/**
 * Instancia única de Firebase Storage.
 * Usada para:
 * - Subida y descarga de archivos
 * - Gestión de recursos multimedia
 */
export const storageRN = storage();

