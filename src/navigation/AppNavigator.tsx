/**
 * Archivo: AppNavigator.tsx
 * Capa: Navigation / Presentation
 *
 * Responsabilidad:
 * - Definir la navegación principal de la aplicación (Stack + Tabs).
 * - Controlar la ruta inicial según sesión (Login vs Main).
 * - Mostrar pantallas distintas según el rol (admin/congresal vs parlamento).
 *
 * Nota Clean Architecture:
 * - Este archivo pertenece a la capa de UI/Navigation.
 * - Idealmente NO debería consultar Firestore directo.
 *   (Se recomienda que el rol venga de UseCases/Repository vía container)
 * - Por simplicidad, aquí se hace lectura directa de rol para decidir Tabs.
 */

import React, {useEffect, useState} from 'react';
import {ActivityIndicator, View, StyleSheet} from 'react-native';

// React Navigation: Stack + Tabs
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';

// Iconos para la barra inferior
import Icon from 'react-native-vector-icons/FontAwesome';

// Pantallas
import LoginScreen from '../presentation/views/LoginScreen';
import ContactListScreen from '../presentation/views/ContactListScreen';
import RepresentantesScreen from '../presentation/views/RepresentantesScreen';

// Firebase (Auth + Firestore)
import {authRN, db} from '../core/config/firebase';

/**
 * Tipado de rutas del Stack principal.
 * - Login: pantalla de login
 * - Main: contenedor principal post-login
 */
export type RootStackParamList = {
  Login: undefined;
  Main: undefined;
};

/**
 * Roles de usuario dentro de la app.
 * - admin / congresal: verán tabs completos
 * - parlamento: verá solo directorio básico
 * - none: no autenticado o sin rol válido
 */
type Rol = 'admin' | 'congresal' | 'parlamento' | 'none';

// Instancias de navegadores
const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();

/* -------------------- LOADER -------------------- */
/**
 * Loader de pantalla completa.
 * Se usa mientras se valida sesión o se lee rol.
 */
function FullScreenLoader() {
  return (
    <View style={styles.loaderContainer}>
      <ActivityIndicator />
    </View>
  );
}

/* -------------------- ICONOS (FUERA DEL RENDER) -------------------- */
/**
 * Icono del Tab "Directorio"
 * Se declara fuera del render para evitar warnings de ESLint:
 * react/no-unstable-nested-components
 */
const DirectorioTabIcon = ({color, size}: {color: string; size: number}) => (
  <Icon name="address-book" size={size} color={color} />
);

/**
 * Icono del Tab "Representantes"
 * Se declara fuera del render por rendimiento y buenas prácticas.
 */
const RepresentantesTabIcon = ({
  color,
  size,
}: {
  color: string;
  size: number;
}) => <Icon name="users" size={size} color={color} />;

/* -------------------- TABS ADMIN / CONGRESAL -------------------- */
/**
 * Navegación por Tabs para roles con acceso ampliado.
 * - admin y congresal pueden ver:
 *   - Directorio
 *   - Representantes
 */
function MainTabs() {
  return (
    <Tab.Navigator
      initialRouteName="Directorio"
      screenOptions={{
        headerShown: false,
        tabBarInactiveTintColor: '#888',
        tabBarStyle: styles.tabBarStyle,
        tabBarLabelStyle: styles.tabBarLabelStyle,
      }}>
      <Tab.Screen
        name="Directorio"
        component={ContactListScreen}
        options={{
          tabBarLabel: 'Directorio',
          tabBarIcon: DirectorioTabIcon,
          tabBarActiveTintColor: '#0E4E99',
        }}
      />

      <Tab.Screen
        name="Representantes"
        component={RepresentantesScreen}
        options={{
          tabBarLabel: 'Representantes',
          tabBarIcon: RepresentantesTabIcon,
          tabBarActiveTintColor: '#a30000',
        }}
      />
    </Tab.Navigator>
  );
}

/* -------------------- ROOT PARLAMENTO -------------------- */
/**
 * Navegación simplificada para usuarios de rol "parlamento".
 * En este caso se muestra directamente la lista de contactos.
 */
function BasicUserRoot() {
  return <ContactListScreen />;
}

/* -------------------- SWITCH POR ROL -------------------- */
/**
 * Componente que decide qué navegación mostrar según el rol.
 *
 * Flujo:
 * 1) Espera a que Auth confirme el usuario
 * 2) Lee rol desde Firestore (colección usuarios)
 * 3) Si rol es admin/congresal -> MainTabs
 * 4) Si rol es parlamento -> BasicUserRoot
 */
function MainRoleSwitcher() {
  const [checkingRole, setCheckingRole] = useState(true);
  const [rol, setRol] = useState<Rol>('none');

  useEffect(() => {
    let unsubUserDoc: null | (() => void) = null;

    // Listener de sesión
    const unsubAuth = authRN.onAuthStateChanged(user => {
      // Limpia subscripción previa al doc de usuario
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }

      // Si no hay usuario autenticado, no hay rol
      if (!user) {
        setRol('none');
        setCheckingRole(false);
        return;
      }

      // Si hay usuario, leemos rol
      setCheckingRole(true);

      // Suscripción Firestore para obtener rol en tiempo real
      unsubUserDoc = db
        .collection('usuarios')
        .where('uid', '==', user.uid)
        .limit(1)
        .onSnapshot(
          snap => {
            let r: Rol = 'none';

            // Si existe registro, normalizamos el rol
            if (!snap.empty) {
              const data = snap.docs[0].data() as {rol?: string};
              const rr = (data.rol ?? '').toString().trim().toLowerCase();

              // Roles permitidos
              if (rr === 'admin' || rr === 'congresal' || rr === 'parlamento') {
                r = rr as Rol;
              }
            }

            setRol(r);
            setCheckingRole(false);
          },
          err => {
            console.error('[MainRoleSwitcher] Error leyendo rol:', err);
            setRol('none');
            setCheckingRole(false);
          },
        );
    });

    // Cleanup general
    return () => {
      if (unsubUserDoc) {
        unsubUserDoc();
      }
      unsubAuth();
    };
  }, []);

  // Mientras se valida rol
  if (checkingRole) {
    return <FullScreenLoader />;
  }

  // Roles con Tabs completos
  if (rol === 'admin' || rol === 'congresal') {
    return <MainTabs />;
  }

  // Rol parlamento u otro -> root básico
  return <BasicUserRoot />;
}

/* -------------------- NAVIGATOR PRINCIPAL -------------------- */
/**
 * Navegador principal (Stack).
 *
 * Flujo:
 * 1) Verifica si existe sesión (Auth)
 * 2) Si hay sesión => entra a "Main" (donde se decide por rol)
 * 3) Si no hay sesión => muestra "Login"
 */
export default function AppNavigator() {
  const [initializing, setInitializing] = useState(true);
  const [hasUser, setHasUser] = useState(false);

  useEffect(() => {
    const sub = authRN.onAuthStateChanged(u => {
      setHasUser(!!u);
      setInitializing(false);
    });

    return sub;
  }, []);

  // Loader inicial mientras Auth responde
  if (initializing) {
    return <FullScreenLoader />;
  }

  return (
    <Stack.Navigator screenOptions={{headerShown: false}}>
      {hasUser ? (
        <Stack.Screen name="Main" component={MainRoleSwitcher} />
      ) : (
        <Stack.Screen name="Login" component={LoginScreen} />
      )}
    </Stack.Navigator>
  );
}

/* -------------------- STYLES -------------------- */
/**
 * Estilos locales del navegador
 * - loader
 * - estilos de TabBar
 */
const styles = StyleSheet.create({
  loaderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  tabBarStyle: {
    height: 60,
  },
  tabBarLabelStyle: {
    fontSize: 12,
    fontWeight: 'bold',
  },
});
