/**
 * Archivo: saveIP.ts
 * Capa: Utils (Helper / Infraestructura ligera)
 *
 * Responsabilidad:
 * - Guardar una dirección IP en un archivo de texto local.
 * - Retornar la ruta del archivo generado.
 *
 * Principio aplicado:
 * - Función pura de infraestructura.
 * - NO muestra alertas.
 * - NO depende de UI.
 * - Devuelve resultados o lanza errores.
 *
 * Beneficio:
 * - Reutilizable.
 * - Fácil de testear.
 * - La capa Presentation decide cómo mostrar el resultado.
 */

import RNFS from 'react-native-fs';

/**
 * Guarda una IP en un archivo de texto dentro del directorio de documentos
 * del dispositivo (válido para Android e iOS).
 *
 * @param ip - Dirección IP a guardar en el archivo.
 * @returns Ruta completa del archivo creado.
 * @throws Error si ocurre un problema al escribir el archivo.
 */
export const saveIPToFile = async (ip: string): Promise<string> => {
  /**
   * Ruta del archivo:
   * - RNFS.DocumentDirectoryPath es una ruta segura y persistente.
   * - El archivo se guarda como "ip.txt".
   */
  const filePath = `${RNFS.DocumentDirectoryPath}/ip.txt`;

  try {
    /**
     * Escritura del archivo en formato UTF-8.
     */
    await RNFS.writeFile(filePath, ip, 'utf8');

    /**
     * Se retorna la ruta para que la capa superior (UI)
     * decida qué hacer con el resultado (toast, log, etc.).
     */
    return filePath;
  } catch (error: any) {
    /**
     * Manejo de errores:
     * - Se registra el error para depuración.
     * - Se lanza un Error controlado con mensaje legible.
     */
    console.error('[saveIPToFile] error:', error);
    throw new Error(error?.message ?? 'Error al guardar archivo');
  }
};
