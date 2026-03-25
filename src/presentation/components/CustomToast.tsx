/**
 * Archivo: CustomToast.tsx
 * Capa: Presentation (UI Component)
 *
 * Responsabilidad:
 * - Definir la configuración visual de los Toasts (notificaciones emergentes).
 * - Centralizar estilos de mensajes de éxito y error.
 *
 * Importante:
 * - No contiene lógica de negocio.
 * - Solo se encarga de la presentación visual.
 * - Se reutiliza en toda la aplicación.
 */

import React from 'react';

/**
 * Componentes base proporcionados por la librería react-native-toast-message.
 * - BaseToast: Toast estándar (éxito, info, etc.)
 * - ErrorToast: Toast especializado para errores
 */
import {BaseToast, ErrorToast} from 'react-native-toast-message';

import {StyleSheet} from 'react-native';

/**
 * Configuración personalizada de Toasts.
 *
 * Esta constante se pasa al componente <Toast /> principal
 * para sobrescribir el diseño por defecto.
 *
 * Cada clave representa un tipo de Toast:
 * - success
 * - error
 */
export const toastConfig = {
  /**
   * Toast de éxito
   *
   * @param props - Propiedades internas del Toast (mensaje, título, etc.)
   */
  success: (props: any) => (
    <BaseToast
      {...props}
      style={styles.success}
      text1Style={styles.text1}
      text2Style={styles.text2}
    />
  ),

  /**
   * Toast de error
   *
   * @param props - Propiedades internas del Toast (mensaje, título, etc.)
   */
  error: (props: any) => (
    <ErrorToast
      {...props}
      style={styles.error}
      text1Style={styles.text1}
      text2Style={styles.text2}
    />
  ),
};

/**
 * Estilos del componente Toast
 *
 * Se define un estilo común y variantes por tipo:
 * - success → verde
 * - error   → rojo
 */
const styles = StyleSheet.create({
  /**
   * Estilo para Toast de éxito
   */
  success: {
    borderLeftColor: '#4BB543',
    padding: 10,
  },

  /**
   * Estilo para Toast de error
   */
  error: {
    borderLeftColor: '#ff3333',
    padding: 10,
  },

  /**
   * Estilo para el título del mensaje
   */
  text1: {
    fontSize: 18,
    fontWeight: 'bold',
  },

  /**
   * Estilo para el cuerpo del mensaje
   */
  text2: {
    fontSize: 16,
    color: '#333',
  },
});
