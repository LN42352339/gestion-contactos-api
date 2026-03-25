// src/presentation/views/LoginScreen.tsx

/* ============================================================
   0) IMPORTS
   ------------------------------------------------------------
   - React: useState (estado), useRef (referencia al input password)
   - React Native: inputs, layout, loader, imagen, botón
   - Firebase: authRN (Auth) y db (Firestore)
   - Toast: mensajes tipo “toast” (no bloqueantes)
   - Icon: ícono del ojo (mostrar/ocultar contraseña)
   ============================================================ */
import React, { useRef, useState } from 'react';
import {
  TextInput,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  View,
} from 'react-native';
import { authRN, db } from '../../core/config/firebase';
import Toast from 'react-native-toast-message';
import Icon from 'react-native-vector-icons/FontAwesome';

/* ============================================================
   1) CONSTANTES / HELPERS
   ------------------------------------------------------------
   ONLY_DIGITS:
   - Regex para eliminar cualquier caracter que NO sea número.
   - Se usa en onChangePhone para que solo queden dígitos.
   ============================================================ */
const ONLY_DIGITS = /[^0-9]/g;

/* ============================================================
   2) COMPONENTE PRINCIPAL: LoginScreen
   ------------------------------------------------------------
   Objetivo:
   - Login con “celular + contraseña”
   - Convierte el celular a un correo “fakeEmail”:
       987654321@conectape.pe
   - Autentica con Firebase Auth (email/password)
   - Luego valida autorización por rol en Firestore (colección usuarios)
   - Si no está autorizado: cierra sesión y muestra toast
   - No navega manualmente (la navegación depende del listener auth)
   ============================================================ */
const LoginScreen = () => {
  /* ------------------------------------------------------------
     2.1) ESTADOS (STATE)
     ------------------------------------------------------------
     phoneNumber: número de celular (solo dígitos, 9)
     password: contraseña ingresada
     showPassword: mostrar/ocultar contraseña
     loading: bloquea inputs y muestra loader en botón

     numberError / passwordError:
     - errores específicos por campo (para marcar input y mostrar texto)
   ------------------------------------------------------------ */
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [numberError, setNumberError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  /* ------------------------------------------------------------
     2.2) REF (FOCUS)
     ------------------------------------------------------------
     passwordRef:
     - referencia al TextInput de password
     - permite hacer focus automáticamente cuando el usuario da “next”
   ------------------------------------------------------------ */
  const passwordRef = useRef<TextInput>(null);

  /* ------------------------------------------------------------
     2.3) HANDLERS DE INPUT
     ------------------------------------------------------------
     onChangePhone:
     - limpia caracteres no numéricos
     - guarda el número
     - si existía error, lo limpia

     onChangePassword:
     - guarda la contraseña
     - si existía error, lo limpia
   ------------------------------------------------------------ */
  const onChangePhone = (txt: string) => {
    const digits = txt.replace(ONLY_DIGITS, '');
    setPhoneNumber(digits);
    if (numberError) {
      setNumberError('');
    }
  };

  const onChangePassword = (txt: string) => {
    setPassword(txt);
    if (passwordError) {
      setPasswordError('');
    }
  };

  /* ------------------------------------------------------------
     2.4) VALIDACIÓN (FRONT)
     ------------------------------------------------------------
     validate():
     - Valida número: debe existir y tener 9 dígitos
     - Valida password: no vacío (trim)
     - Setea errores por campo
     - Retorna true/false
   ------------------------------------------------------------ */
  const validate = () => {
    let ok = true;

    if (!phoneNumber || phoneNumber.length !== 9) {
      setNumberError('Ingresa un número de 9 dígitos');
      ok = false;
    }

    if (!password.trim()) {
      setPasswordError('Ingresa tu contraseña');
      ok = false;
    }

    return ok;
  };

  /* ------------------------------------------------------------
     2.5) LOGIN (AUTH + AUTORIZACIÓN POR ROL)
     ------------------------------------------------------------
     Flujo:
     1) Evita doble click si loading=true
     2) Limpia errores
     3) Valida campos:
        - si falla => Toast de error y retorna
     4) Construye fakeEmail (phone@conectape.pe)
     5) Intenta:
        a) signInWithEmailAndPassword(fakeEmail, password)
        b) consulta Firestore "usuarios" por telefono == phoneNumber
        c) si no existe doc => signOut y toast (no autorizado)
        d) si rol no es admin/congresal/parlamento => signOut y toast
     6) catch: interpreta códigos comunes de Firebase Auth para mensajes claros
     7) finally: loading=false
     ------------------------------------------------------------
     Nota importante:
     - NO se hace navigation.replace aquí.
     - La app debe reaccionar al cambio de auth en tu listener (AppNavigator).
   ------------------------------------------------------------ */
  const login = async () => {
    if (loading) {
      return;
    }

    setNumberError('');
    setPasswordError('');

    // Validación de campos
    if (!validate()) {
      Toast.show({
        type: 'error',
        text1: 'Campos inválidos',
        text2: 'Revisa tu número y contraseña.',
      });
      return;
    }

    // “Correo falso” basado en el número
    const fakeEmail = `${phoneNumber}@conectape.pe`.toLowerCase().trim();

    try {
      setLoading(true);

      // 1) Login con Firebase Auth
      await authRN.signInWithEmailAndPassword(fakeEmail, password);

      // 2) Validar rol en Firestore (busca por teléfono, como lo tienes)
      const snap = await db
        .collection('usuarios')
        .where('telefono', '==', phoneNumber)
        .limit(1)
        .get();

      // Si no existe el usuario en Firestore => no autorizado
      if (snap.empty) {
        await authRN.signOut();
        Toast.show({
          type: 'error',
          text1: 'Acceso no autorizado',
          text2: 'Tu número no tiene un rol asignado.',
        });
        return;
      }

      // Valida rol
      const data = snap.docs[0].data() as { rol?: string };
      const rol = (data.rol ?? '').toString().trim().toLowerCase();

      // Si rol inválido => signOut + toast
      if (rol !== 'admin' && rol !== 'congresal' && rol !== 'parlamento') {
        await authRN.signOut();
        Toast.show({
          type: 'error',
          text1: 'Acceso no autorizado',
          text2: 'Tu usuario no tiene un rol válido.',
        });
        return;
      }

      // ✅ IMPORTANTE:
      // ❌ NO hagas navigation.replace('Main')
      // (tu navegación debería depender del onAuthStateChanged en tu App)
    } catch (err: unknown) {
      // Extrae código de error si existe (Firebase suele traer err.code)
      const code =
        typeof err === 'object' && err && 'code' in err
          ? String((err as any).code)
          : '';

      let message = 'Ocurrió un error. Inténtalo nuevamente.';

      // Errores comunes (credenciales)
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        message = 'Número o contraseña incorrectos';
        setPasswordError('Contraseña incorrecta');
      } else if (code === 'auth/user-disabled') {
        message = 'Tu acceso ha sido deshabilitado';
      } else if (code === 'auth/too-many-requests') {
        message = 'Demasiados intentos. Inténtalo más tarde.';
      } else if (code === 'auth/network-request-failed') {
        message = 'Problema de conexión. Verifica tu internet.';
      }

      Toast.show({
        type: 'error',
        text1: 'No pudimos iniciar sesión',
        text2: message,
      });
    } finally {
      setLoading(false);
    }
  };

  /* ============================================================
     3) UI (RENDER)
     ------------------------------------------------------------
     - KeyboardAvoidingView: evita que el teclado tape inputs (iOS)
     - Logo + título
     - Input teléfono (solo números, 9 dígitos)
     - Input contraseña con botón ojo (mostrar/ocultar)
     - Botón ingresar con loader
     ============================================================ */
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.select({ ios: 'padding', android: undefined })}
      accessible
      accessibilityLabel="Pantalla de inicio de sesión">
      {/* LOGO */}
      <Image
        source={require('../../assets/images/Logo1.png')}
        style={styles.logo}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />

      {/* TÍTULO */}
      <Text style={styles.title}>Iniciar Sesión</Text>

      {/* INPUT TELÉFONO */}
      <TextInput
        placeholder="Número de celular (9 dígitos)"
        value={phoneNumber}
        onChangeText={onChangePhone}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={9}
        style={[styles.input, numberError ? styles.inputError : null]}
        placeholderTextColor="#888"
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="telephoneNumber"
        selectionColor="#b71c1c"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!loading}
        testID="input-phone"
      />
      {!!numberError && <Text style={styles.errorText}>{numberError}</Text>}

      {/* INPUT PASSWORD + OJO */}
      <View style={styles.passwordContainer}>
        <TextInput
          ref={passwordRef}
          placeholder="Contraseña"
          value={password}
          onChangeText={onChangePassword}
          secureTextEntry={!showPassword}
          style={[
            styles.input,
            styles.passwordInput,
            passwordError ? styles.inputError : null,
          ]}
          placeholderTextColor="#888"
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="password"
          selectionColor="#b71c1c"
          returnKeyType="done"
          onSubmitEditing={login}
          editable={!loading}
          autoComplete="off"
          testID="input-password"
        />

        {/* Botón para mostrar/ocultar contraseña */}
        <TouchableOpacity
          onPress={() => setShowPassword(v => !v)}
          style={styles.eyeIcon}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={
            showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
          }
          disabled={loading}>
          <Icon
            name={showPassword ? 'eye-slash' : 'eye'}
            size={20}
            color="#555"
          />
        </TouchableOpacity>
      </View>
      {!!passwordError && <Text style={styles.errorText}>{passwordError}</Text>}

      {/* BOTÓN INGRESAR */}
      <TouchableOpacity
        onPress={login}
        style={[styles.button, loading && styles.buttonDisabled]}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel="Ingresar">
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Ingresar</Text>
        )}
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
};

/* ============================================================
   4) STYLES
   ------------------------------------------------------------
   - Diseño centrado
   - Colores institucionales (rojo)
   - Input con fondo suave + borde
   - Estados de error (borde rojo + texto rojo)
   - Botón con loader
   ============================================================ */
const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
    paddingTop: 0, 
    backgroundColor: '#ffffff',
  },

logo: {
  width: 400,
  height: 230,
  alignSelf: 'center',
  marginBottom: 4,
},


  title: {
    fontSize: 24,
    marginBottom: 14,
    textAlign: 'center',
    fontWeight: 'bold',
    color: '#b71c1c',
  },



  input: {
    borderWidth: 1,
    marginBottom: 10,
    borderColor: '#ccc',
    backgroundColor: '#f7f7f7',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    color: '#000',
  },
  inputError: { borderColor: '#ff3b30' },
  errorText: {
    color: '#ff3b30',
    marginBottom: 10,
    marginLeft: 4,
    fontSize: 12,
  },
  passwordContainer: { position: 'relative', marginBottom: 10 },
  passwordInput: { paddingRight: 44, marginBottom: 5 },
  eyeIcon: { position: 'absolute', right: 12, top: 12 },
  button: {
    backgroundColor: '#b71c1c',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});

/* ============================================================
   5) EXPORT
   ============================================================ */
export default LoginScreen;