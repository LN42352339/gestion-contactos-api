/**
 * Archivo: RolUsuario.ts
 * Capa: Domain (Value Object)
 *
 * Responsabilidad:
 * - Definir de forma estricta los roles válidos del sistema.
 * - Evitar el uso de strings libres en la lógica de negocio.
 *
 * Beneficio:
 * - Mayor seguridad de tipos.
 * - Previene errores por valores inválidos.
 * - Hace explícitas las reglas del dominio.
 */

export type RolUsuario = 'admin' | 'congresal' | 'parlamento' | 'none';
