// src/presentation/views/SplashScreen.tsx

/* ============================================================
   0) IMPORTS
   ------------------------------------------------------------
   - React: para crear el componente funcional
   - React Native:
     View  -> contenedor principal
     Image -> muestra el logo
     StyleSheet -> estilos
     ActivityIndicator -> loader/spinner
     Text -> texto "Cargando..."
   ============================================================ */
import React from 'react';
import {View, Image, StyleSheet, ActivityIndicator, Text} from 'react-native';

/* ============================================================
   1) COMPONENTE: SplashScreen
   ------------------------------------------------------------
   Objetivo:
   - Mostrar una pantalla de carga inicial mientras la app:
     - revisa sesión (Firebase Auth)
     - carga datos iniciales
     - decide navegación (Login vs Home)
   ------------------------------------------------------------
   Qué muestra:
   - Logo institucional (imagen local)
   - Loader (ActivityIndicator)
   - Texto "Cargando..."
   ============================================================ */
const SplashScreen = () => {
  return (
    /* ----------------------------------------------------------
       CONTENEDOR PRINCIPAL
       - Centrado vertical y horizontal
       - Fondo blanco
       ---------------------------------------------------------- */
    <View style={styles.container}>
      {/* --------------------------------------------------------
         LOGO
         - Imagen local desde assets
         - resizeMode="contain" evita deformación
         -------------------------------------------------------- */}
      <Image
        source={require('../../assets/images/logo.png')}
        style={styles.logo}
        resizeMode="contain"
      />

      {/* --------------------------------------------------------
         LOADER
         - Indica que la app está procesando/cargando
         -------------------------------------------------------- */}
      <ActivityIndicator style={styles.loader} />

      {/* --------------------------------------------------------
         TEXTO INFORMATIVO
         -------------------------------------------------------- */}
      <Text style={styles.text}>Cargando...</Text>
    </View>
  );
};

/* ============================================================
   2) ESTILOS (StyleSheet)
   ------------------------------------------------------------
   container:
   - flex:1 ocupa toda la pantalla
   - backgroundColor: blanco
   - alignItems + justifyContent: centra el contenido

   logo:
   - tamaño fijo para que se vea consistente

   loader/text:
   - márgenes para separar elementos
   ============================================================ */
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 180,
    height: 120,
  },
  loader: {
    marginTop: 14,
  },
  text: {
    marginTop: 10,
    color: '#555',
  },
});

/* ============================================================
   3) EXPORT
   ------------------------------------------------------------
   Exportamos el componente para usarlo en el navigator/app root.
   ============================================================ */
export default SplashScreen;
