// src/@types/react-native-toast-message.d.ts

/* ============================================================
   DECLARACIÓN DE MÓDULO: react-native-toast-message
   ------------------------------------------------------------
   ¿Por qué existe este archivo?
   - La librería `react-native-toast-message` no expone
     definiciones de tipos TypeScript completas (.d.ts).
   - Sin esta declaración, TypeScript muestra el error:
     "Cannot find module 'react-native-toast-message'".

   ¿Qué hace esta línea?
   - Informa a TypeScript que el módulo existe.
   - Evita errores de compilación.
   - Permite usar `import Toast from 'react-native-toast-message'`
     sin problemas en archivos .ts / .tsx.

   Importante:
   - NO afecta el comportamiento en tiempo de ejecución.
   - Solo impacta en el sistema de tipos de TypeScript.
   - Es una práctica común en proyectos React Native.

   Ubicación recomendada:
   src/@types/react-native-toast-message.d.ts

   Nota:
   - Al no definir tipos explícitos, el módulo se trata como `any`.
   - Esto es aceptable para librerías UI como Toast.
   ============================================================ */
declare module 'react-native-toast-message';
