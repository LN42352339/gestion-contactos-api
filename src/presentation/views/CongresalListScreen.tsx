// src/presentation/views/CongresalListScreen.tsx

/* ============================================================
   0) IMPORTS
   ------------------------------------------------------------
   - React + hooks (estado, memoización, callbacks, refs, efectos)
   - Componentes UI de React Native
   - SafeAreaView para respetar “notch” y bordes seguros
   - Iconos FontAwesome
   - authRN y db (Firebase Auth + Firestore)
   ============================================================ */
import React, {useMemo, useCallback, useState, useRef, useEffect} from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Alert,
  TextInput,
  ActivityIndicator,
  Modal,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/FontAwesome';
import {authRN, db} from '../../core/config/firebase';

/* ============================================================
   1) TIPOS (TypeScript)
   ------------------------------------------------------------
   Congresal:
   - Representa un documento de Firestore dentro de "contactos".
   - Los campos se declaran como unknown para:
     (a) aceptar null/number/string sin romper el tipado
     (b) normalizar luego con helpers (s, toPeru9, buildNombre)
   ------------------------------------------------------------
   Rol:
   - Rol del usuario obtenido desde colección "usuarios"
   ============================================================ */
type Congresal = {
  id: string;
  primerNombre?: unknown;
  segundoNombre?: unknown;
  primerApellido?: unknown;
  segundoApellido?: unknown;
  nombreCompleto?: unknown;
  telefono?: unknown;
  operador?: unknown;
  area?: unknown;
  cargo?: unknown;
  marca?: unknown;
  modelo?: unknown;
  serie?: unknown;
  fechaAtencion?: unknown;
  categoria?: unknown;
};

type Rol = 'admin' | 'congresal' | 'parlamento' | 'none';

/* ============================================================
   2) CONSTANTES DE FIRESTORE
   ------------------------------------------------------------
   Se usan constantes para evitar “strings mágicos” repetidos:
   - CONTACTS_COLLECTION: colección donde están los contactos
   - CATEGORY_FIELD: campo a filtrar
   - CATEGORY_VALUE: valor requerido (solo congresales)
   ============================================================ */
const CONTACTS_COLLECTION = 'contactos';
const CATEGORY_FIELD = 'categoria';
const CATEGORY_VALUE = 'congresal';

/* ============================================================
   3) HELPERS (NORMALIZACIÓN Y FORMATO)
   ------------------------------------------------------------
   s(v):  unknown -> string seguro + trim
   toUpper: trim + MAYÚSCULAS
   toPeru9: normaliza a 9 dígitos Perú (quita símbolos y +51)
   buildNombre: arma el nombre completo a mostrar
   ============================================================ */
const s = (v: unknown) => (v == null ? '' : String(v)).trim();
const toUpper = (v: string) => v.trim().toUpperCase();

const toPeru9 = (raw: unknown) => {
  const digits = s(raw).replace(/\D/g, '');
  return digits.slice(-9);
};

const buildNombre = (c: Congresal) => {
  // 1) Prioridad: nombreCompleto si existe
  const nc = s(c.nombreCompleto);
  if (nc) {
    return toUpper(nc);
  }

  // 2) Si no, se arma con partes (y se filtran vacíos)
  const parts = [
    s(c.primerNombre),
    s(c.segundoNombre),
    s(c.primerApellido),
    s(c.segundoApellido),
  ].filter(Boolean);

  // 3) Si no hay nada, fallback
  return parts.length ? toUpper(parts.join(' ')) : '(SIN NOMBRE)';
};

/* ============================================================
   4) LOADING ANTI-PARPADEO
   ------------------------------------------------------------
   MIN_LOADING_MS:
   - Asegura que el loader se vea mínimo 250ms para evitar
     parpadeos cuando la data llega muy rápido.
   ============================================================ */
const MIN_LOADING_MS = 250;

/* ============================================================
   5) COMPONENTE PRINCIPAL: CongresalListScreen
   ============================================================ */
const CongresalListScreen = () => {
  /* ------------------------------------------------------------
     5.1) ESTADOS (STATE)
     ------------------------------------------------------------
     items: contactos congresales cargados desde Firestore
     busqueda: texto del buscador
     loading: indicador de carga (con setLoadingSafely)
     rol: rol del usuario logueado

     selected: contacto seleccionado (para modal)
     showDetailModal: bandera para mostrar modal
     ------------------------------------------------------------ */
  const [items, setItems] = useState<Congresal[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [loading, setLoading] = useState(true);
  const [rol, setRol] = useState<Rol>('none');

  const [selected, setSelected] = useState<Congresal | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  /* ------------------------------------------------------------
     5.2) REF + FUNCIÓN setLoadingSafely (anti-parpadeo)
     ------------------------------------------------------------ */
  const loadingStartRef = useRef<number>(Date.now());

  const setLoadingSafely = (v: boolean) => {
    // Encender: inicia contador
    if (v) {
      loadingStartRef.current = Date.now();
      setLoading(true);
      return;
    }

    // Apagar: espera lo necesario hasta llegar a MIN_LOADING_MS
    const elapsed = Date.now() - loadingStartRef.current;
    const wait = Math.max(0, MIN_LOADING_MS - elapsed);
    setTimeout(() => setLoading(false), wait);
  };

  /* ------------------------------------------------------------
     5.3) EFECTO PRINCIPAL: AUTH -> ROL -> CONTACTOS (SNAPSHOT)
     ------------------------------------------------------------
     Flujo:
     1) onAuthStateChanged: detecta login/logout
     2) Si hay user:
        - busca rol en "usuarios" por uid (snapshot)
        - si rol válido: escucha lista "contactos" (categoria=congresal)
     3) Si no hay user:
        - limpia estados y apaga loading

     Importante:
     - se guardan y limpian unsubscribers para evitar listeners duplicados.
     ------------------------------------------------------------ */
  useEffect(() => {
    let unsubUserDoc: null | (() => void) = null;
    let unsubList: null | (() => void) = null;

    const unsubAuth = authRN.onAuthStateChanged(user => {
      // (A) Limpia listeners anteriores
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }
      if (unsubList) {
        unsubList();
        unsubList = null;
      }

      // (B) Reinicia data al cambiar sesión
      setItems([]);
      setRol('none');

      // (C) Si no hay usuario logueado
      if (!user) {
        setLoadingSafely(false);
        return;
      }

      // (D) Con sesión activa
      setLoadingSafely(true);

      // (E) Snapshot del rol (colección usuarios)
      unsubUserDoc = db
        .collection('usuarios')
        .where('uid', '==', user.uid)
        .limit(1)
        .onSnapshot(
          snap => {
            let r: Rol = 'none';

            // Si existe doc, lee rol y lo valida
            if (!snap.empty) {
              const data = snap.docs[0].data() as {rol?: string};
              const rr = (data.rol ?? '').toString().trim().toLowerCase();
              if (rr === 'admin' || rr === 'congresal' || rr === 'parlamento') {
                r = rr as Rol;
              }
            }

            setRol(r);

            // Si ya había listener de lista, lo cerramos
            if (unsubList) {
              unsubList();
              unsubList = null;
            }

            // Si no autorizado, no escuchamos contactos
            if (r === 'none') {
              setItems([]);
              setLoadingSafely(false);
              return;
            }

            // (F) Snapshot de contactos congresales
            unsubList = db
              .collection(CONTACTS_COLLECTION)
              .where(CATEGORY_FIELD, '==', CATEGORY_VALUE)
              .onSnapshot(
                snap2 => {
                  const data = snap2.docs.map(d => {
                    const item = d.data() as any;

                    // Evita conflictos si el doc trae "id" interno
                    if (item && typeof item === 'object' && 'id' in item) {
                      delete item.id;
                    }

                    return {id: d.id, ...item} as Congresal;
                  });

                  setItems(data);
                  setLoadingSafely(false);
                },
                err => {
                  console.error('[contactos congresal] snapshot error:', err);
                  Alert.alert(
                    'Error',
                    'No se pudieron cargar los contactos congresales.',
                  );
                  setItems([]);
                  setLoadingSafely(false);
                },
              );
          },
          err => {
            console.error('[usuarios] snapshot rol error:', err);
            setRol('none');
            setItems([]);
            setLoadingSafely(false);
          },
        );
    });

    // Cleanup global del efecto
    return () => {
      if (unsubUserDoc) {
        unsubUserDoc();
      }
      if (unsubList) {
        unsubList();
      }
      unsubAuth();
    };
  }, []);

  /* ------------------------------------------------------------
     5.4) FILTRADO POR BÚSQUEDA (useMemo)
     ------------------------------------------------------------
     - Si busqueda está vacía: retorna items
     - Si no: concatena campos y verifica includes()
     ------------------------------------------------------------ */
  const filtrados = useMemo(() => {
    const t = busqueda.toLowerCase();
    if (!t) {
      return items;
    }

    return items.filter(c => {
      const full = [
        s(c.nombreCompleto),
        s(c.primerNombre),
        s(c.segundoNombre),
        s(c.primerApellido),
        s(c.segundoApellido),
        s(c.telefono),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return full.includes(t);
    });
  }, [busqueda, items]);

  /* ------------------------------------------------------------
     5.5) ACCIONES (useCallback)
     ------------------------------------------------------------ */

  // Llamar a un número (tel:)
  const llamar = useCallback((numero: unknown) => {
    const num9 = toPeru9(numero);
    if (num9.length !== 9) {
      Alert.alert('Número inválido', 'El contacto no tiene un número válido.');
      return;
    }
    Linking.openURL(`tel:${num9}`).catch(() =>
      Alert.alert('Error', 'No se pudo iniciar la llamada.'),
    );
  }, []);

  // Abrir WhatsApp (intenta app, si falla abre web)
  const abrirWhatsApp = useCallback((numero: unknown) => {
    const num9 = toPeru9(numero);
    if (num9.length !== 9) {
      Alert.alert('Número inválido', 'El contacto no tiene un número válido.');
      return;
    }
    const appUrl = `whatsapp://send?phone=51${num9}`;
    const webUrl = `https://wa.me/51${num9}`;

    Linking.openURL(appUrl).catch(() =>
      Linking.openURL(webUrl).catch(() =>
        Alert.alert('Error', 'No se pudo abrir WhatsApp ni el navegador.'),
      ),
    );
  }, []);

  // Cerrar sesión (Firebase Auth)
  const cerrarSesion = useCallback(async () => {
    try {
      await authRN.signOut();
    } catch {
      Alert.alert('Error', 'No se pudo cerrar la sesión');
    }
  }, []);

  // Abrir modal de detalle (solo admin)
  const abrirDetalle = useCallback(
    (item: Congresal) => {
      if (rol !== 'admin') {
        return;
      }
      setSelected(item);
      setShowDetailModal(true);
    },
    [rol],
  );

  /* ------------------------------------------------------------
     5.6) RENDER DE ITEM (FlatList)
     ------------------------------------------------------------
     - Crea tarjeta con nombre + teléfono
     - Botones: llamar / WhatsApp
     - Si admin: tarjeta tocable abre modal + hint
     ------------------------------------------------------------ */
  const renderItem = useCallback(
    ({item}: {item: Congresal}) => {
      const nombre = buildNombre(item);
      const telLabel = toPeru9(item.telefono) || '—';

      const card = (
        <View style={styles.card}>
          <Text style={styles.name}>{nombre}</Text>

          <View style={styles.line}>
            <Icon name="phone" size={16} color="#333" style={styles.lineIcon} />
            <Text style={styles.lineText}>{telLabel}</Text>
          </View>

          <View style={styles.buttons}>
            <TouchableOpacity
              onPress={() => llamar(item.telefono)}
              style={[styles.btn, styles.btnPrimary, styles.btnRightGap]}>
              <Icon name="phone" size={20} color="#fff" />
              <Text style={styles.btnText}>LLAMAR</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => abrirWhatsApp(item.telefono)}
              style={[styles.btn, styles.btnWhatsapp]}>
              <Icon name="whatsapp" size={20} color="#fff" />
              <Text style={styles.btnText}>WHATSAPP</Text>
            </TouchableOpacity>
          </View>

          {rol === 'admin' && (
            <Text style={styles.detailHint}>
              Toca la tarjeta para ver detalles del equipo
            </Text>
          )}
        </View>
      );

      if (rol === 'admin') {
        return (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => abrirDetalle(item)}>
            {card}
          </TouchableOpacity>
        );
      }

      return card;
    },
    [abrirWhatsApp, llamar, rol, abrirDetalle],
  );

  /* ------------------------------------------------------------
     5.7) UI: LOADING
     ------------------------------------------------------------ */
  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator />
        <Text style={styles.loadingText}>
          Cargando contactos congresales...
        </Text>
      </SafeAreaView>
    );
  }

  /* ------------------------------------------------------------
     5.8) UI: RENDER PRINCIPAL + MODAL
     ------------------------------------------------------------ */
  const nombreSeleccionado = selected ? buildNombre(selected) : '';

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <Icon name="users" size={22} color="#fff" style={styles.headerIcon} />
        <Text style={styles.headerTitle}>CONTACTOS CONGRESALES</Text>
      </View>

      {/* FILA SUPERIOR: TOTAL (izq) / CERRAR SESIÓN (der) */}
      <View style={styles.topRow}>
        <Text style={styles.countText}>Total: {filtrados.length}</Text>

        <TouchableOpacity
          onPress={cerrarSesion}
          style={styles.logoutBtn}
          accessibilityRole="button">
          <Text style={styles.logoutText}>CERRAR SESIÓN</Text>
        </TouchableOpacity>
      </View>

      {/* BUSCADOR */}
      <TextInput
        style={styles.input}
        placeholder="BUSCAR POR NOMBRE O TELÉFONO"
        value={busqueda}
        onChangeText={setBusqueda}
        placeholderTextColor="#888"
        selectionColor="#a30000"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />

      {/* LISTA / VACÍO */}
      {filtrados.length === 0 ? (
        <Text style={styles.emptyText}>NO HAY CONTACTOS.</Text>
      ) : (
        <FlatList
          data={filtrados}
          keyExtractor={i => String(i.id)}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
        />
      )}

      {/* MODAL DETALLE (solo si showDetailModal y selected existe) */}
      <Modal
        visible={showDetailModal && !!selected}
        animationType="fade"
        transparent
        onRequestClose={() => setShowDetailModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Detalle del equipo</Text>
            <Text style={styles.modalName}>{nombreSeleccionado}</Text>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Marca:</Text>
              <Text style={styles.modalValue}>{s(selected?.marca) || '—'}</Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Modelo:</Text>
              <Text style={styles.modalValue}>
                {s(selected?.modelo) || '—'}
              </Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Serie / IMEI:</Text>
              <Text style={styles.modalValue}>{s(selected?.serie) || '—'}</Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Fecha de entrega:</Text>
              <Text style={styles.modalValue}>
                {s(selected?.fechaAtencion) || '—'}
              </Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Operador:</Text>
              <Text style={styles.modalValue}>
                {s(selected?.operador) || '—'}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => setShowDetailModal(false)}>
              <Text style={styles.modalButtonText}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

/* ============================================================
   6) STYLES (UI)
   ------------------------------------------------------------
   - Diseño tipo cards
   - Colores institucionales (rojo)
   - Modal centrado con overlay
   ============================================================ */
const styles = StyleSheet.create({
  container: {flex: 1, padding: 14, backgroundColor: '#f2f2f7'},
  center: {justifyContent: 'center', alignItems: 'center'},
  loadingText: {marginTop: 8, color: '#555'},

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: '#a30000',
    borderRadius: 10,
    marginBottom: 0,
  },
  headerIcon: {marginRight: 8},
  headerTitle: {fontSize: 18, fontWeight: 'bold', color: '#fff'},

  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  countText: {fontSize: 14, fontWeight: 'bold', color: '#B30000'},
  logoutBtn: {paddingVertical: 4, paddingHorizontal: 6},
  logoutText: {color: '#B30000', fontWeight: 'bold'},

  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginBottom: 10,
    fontSize: 13,
    color: '#000',
    minHeight: 42,
  },

  card: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  name: {fontSize: 15, fontWeight: 'bold', color: '#a30000'},

  line: {position: 'relative', paddingLeft: 24, marginTop: 6},
  lineIcon: {position: 'absolute', left: 0, top: 1},
  lineText: {fontSize: 13, color: '#333', flexShrink: 1},

  buttons: {flexDirection: 'row', marginTop: 12},
  btn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    minHeight: 36,
  },
  btnRightGap: {marginRight: 8},
  btnPrimary: {backgroundColor: '#a30000'},
  btnWhatsapp: {backgroundColor: '#25D366'},
  btnText: {color: '#fff', fontWeight: 'bold', marginLeft: 4, fontSize: 13},

  detailHint: {marginTop: 8, fontSize: 11, color: '#888', fontStyle: 'italic'},
  emptyText: {textAlign: 'center', color: '#888', marginTop: 20},

  listContent: {paddingBottom: 10},

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 18,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#a30000',
    textAlign: 'center',
    marginBottom: 8,
  },
  modalName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
    marginBottom: 12,
  },
  modalLine: {flexDirection: 'row', marginBottom: 6},
  modalLabel: {width: 120, fontWeight: 'bold', color: '#555', fontSize: 13},
  modalValue: {flex: 1, fontSize: 13, color: '#222'},
  modalButton: {
    marginTop: 14,
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 24,
    borderRadius: 20,
    backgroundColor: '#a30000',
  },
  modalButtonText: {color: '#fff', fontWeight: 'bold'},
});

/* ============================================================
   7) EXPORT
   ============================================================ */
export default CongresalListScreen;
