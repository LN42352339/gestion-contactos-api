// src/domain/entities/Contacto.ts

export interface Contacto {
  id: string;

  // Datos personales
  primerNombre: string;
  segundoNombre?: string;
  primerApellido: string;
  segundoApellido?: string;

  // Datos de contacto
  telefono: string;
  area: string;
  cargo: string;
  operador?: string;

  // Clasificación del contacto
  // en Firestore: campo "categoria" puede ser "parlamento" | "congresal"
  categoria?: 'parlamento' | 'congresal';

  // Datos de equipo (para admin)
  marca?: string;
  modelo?: string;
  serie?: string; // IMEI / Serie
  fechaAtencion?: string; // la usas como "Fecha de entrega"
}
