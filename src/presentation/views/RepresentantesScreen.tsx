// src/presentation/views/RepresentantesScreen.tsx

/* ============================================================
   0) IMPORTS
   ------------------------------------------------------------
   - React + hooks: useState, useEffect, useMemo, useCallback, useRef
   - RN: UI (FlatList, Modal, Input, etc.)
   - SafeAreaView: respeta zonas seguras (notch)
   - Icon: FontAwesome
   - Firebase: authRN (Auth) + db (Firestore)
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
   1) TIPOS / MODELO DE DATOS
   ------------------------------------------------------------
   Representante:
   - Estructura del documento Firestore (contactos)
   - Campos base: nombres, teléfono, area, cargo
   - Campos equipo: marca/modelo/serie/fechaAtencion (solo admin en modal)
   - categoria: define si es "diputado" o "senador" (y otros)
   ============================================================ */
type Representante = {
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

  // datos equipo (solo admin)
  marca?: unknown;
  modelo?: unknown;
  serie?: unknown;
  fechaAtencion?: unknown;

  categoria?: unknown; // "diputado" | "senador" | ...
};

/* ============================================================
   2) ROLES (PERMISOS)
   ------------------------------------------------------------
   Rol:
   - admin: ve todo, tabs, disponibles y modal detalle
   - congresal: ve tabs, NO ve “disponibles” y NO ve modal
   - diputado / senador: vista fija (sin tabs), NO ve disponibles ni modal
   - parlamento: NO puede ver esta pantalla (bloqueado)
   - none: sin rol / no autenticado
   ============================================================ */
type Rol =
  | 'admin'
  | 'congresal'
  | 'diputado'
  | 'senador'
  | 'parlamento'
  | 'none';

/* ============================================================
   3) CONSTANTES DE FIRESTORE
   ------------------------------------------------------------
   - CONTACTS_COLLECTION: colección contactos
   - CATEGORY_FIELD: campo para filtrar categoría (diputado/senador)
   ============================================================ */
const CONTACTS_COLLECTION = 'contactos';
const CATEGORY_FIELD = 'categoria';

/* ============================================================
   4) HELPERS (STRING / TELÉFONO / NOMBRE)
   ------------------------------------------------------------
   s(v): unknown -> string seguro (trim)
   toUpper(v): string -> mayúsculas (trim)
   toPeru9(raw): limpia no-dígitos y devuelve últimos 9
   buildNombre(c): usa nombreCompleto o arma con partes; fallback "(SIN NOMBRE)"
   ============================================================ */
const s = (v: unknown) => (v == null ? '' : String(v)).trim();
const toUpper = (v: string) => v.trim().toUpperCase();

const toPeru9 = (raw: unknown) => {
  const digits = s(raw).replace(/\D/g, '');
  return digits.slice(-9);
};

const buildNombre = (c: Representante) => {
  const nc = s(c.nombreCompleto);
  if (nc) {
    return toUpper(nc);
  }

  const parts = [
    s(c.primerNombre),
    s(c.segundoNombre),
    s(c.primerApellido),
    s(c.segundoApellido),
  ].filter(Boolean);

  return parts.length ? toUpper(parts.join(' ')) : '(SIN NOMBRE)';
};

/* ============================================================
   5) REGLA "DISPONIBLE"
   ------------------------------------------------------------
   esDisponible(item):
   - Detecta si el nombre contiene la palabra “DISPONIBLE”
   - Se usa para:
     - ocultar disponibles a usuarios NO admin
     - ordenar lista (admin: disponibles al final)
   ============================================================ */
const esDisponible = (item: Representante) => {
  const nombre = buildNombre(item);
  return nombre.includes('DISPONIBLE');
};

/* ============================================================
   6) LOADER ANTI-PARPADEO
   ------------------------------------------------------------
   - MIN_LOADING_MS: tiempo mínimo mostrando loader
   - Evita el “parpadeo” cuando Firestore responde muy rápido
   ============================================================ */
const MIN_LOADING_MS = 250;

/* ============================================================
   7) TABS (DIPUTADOS / SENADORES)
   ------------------------------------------------------------
   - tab controla qué categoria se filtra en Firestore
   ============================================================ */
type Tab = 'diputado' | 'senador';

/* ============================================================
   8) COMPONENTE PRINCIPAL: RepresentantesScreen
   ------------------------------------------------------------
   Objetivo:
   - Detectar rol (por uid del usuario en colección "usuarios")
   - Según rol:
     - bloquear parlamento
     - mostrar tabs o vista fija
     - cargar lista por tab (diputado/senador)
     - ocultar disponibles a NO-admin
     - modal detalle solo admin
   ============================================================ */
const RepresentantesScreen = () => {
  /* ------------------------------------------------------------
     8.1) ESTADOS
     ------------------------------------------------------------
     items: lista de representantes desde Firestore
     busqueda: texto de búsqueda
     loading: carga (con anti-parpadeo)
     rol: rol del usuario actual
     tab: tab actual (diputado/senador)

     selected + showDetailModal:
     - control de modal detalle (solo admin)
   ------------------------------------------------------------ */
  const [items, setItems] = useState<Representante[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [loading, setLoading] = useState(true);
  const [rol, setRol] = useState<Rol>('none');
  const [tab, setTab] = useState<Tab>('diputado');

  const [selected, setSelected] = useState<Representante | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  /* ------------------------------------------------------------
     8.2) PERMISOS DERIVADOS DEL ROL
     ------------------------------------------------------------
     canSeeDisponibles:
       - solo admin puede ver “disponibles”
     canSeeDetalle:
       - solo admin puede abrir modal de equipo
     canSeeTabs:
       - admin y congresal pueden alternar diputado/senador
       - diputado/senador tienen vista fija (sin tabs)
   ------------------------------------------------------------ */
  const canSeeDisponibles = rol === 'admin';
  const canSeeDetalle = rol === 'admin';
  const canSeeTabs = rol === 'admin' || rol === 'congresal';

  /* ------------------------------------------------------------
     8.3) LOADING SIN PARPADEO + CANCELACIÓN DE TIMERS
     ------------------------------------------------------------
     loadingStartRef:
       - guarda el tiempo cuando inicia carga
     loadingTimerRef:
       - guarda el setTimeout para poder cancelarlo si llega otro evento
   ------------------------------------------------------------ */
  const loadingStartRef = useRef<number>(Date.now());
  const loadingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setLoadingSafely = (v: boolean) => {
    // cancela timer previo si existía
    if (loadingTimerRef.current) {
      clearTimeout(loadingTimerRef.current);
      loadingTimerRef.current = null;
    }

    if (v) {
      loadingStartRef.current = Date.now();
      setLoading(true);
      return;
    }

    const elapsed = Date.now() - loadingStartRef.current;
    const wait = Math.max(0, MIN_LOADING_MS - elapsed);

    loadingTimerRef.current = setTimeout(() => {
      setLoading(false);
      loadingTimerRef.current = null;
    }, wait);
  };

  /* ============================================================
     9) EFFECT 1: AUTH → ROL
     ------------------------------------------------------------
     - Se engancha al onAuthStateChanged
     - Si no hay user: rol=none y stop loading
     - Si hay user:
       - consulta "usuarios" donde uid == user.uid (snapshot)
       - obtiene rol (admin/congresal/diputado/senador/parlamento)
       - fija tab si rol es diputado o senador (vista única)
     - Cleanup:
       - cancela timers
       - unsubscribe de snapshot y auth
     ============================================================ */
  useEffect(() => {
    let unsubUserDoc: null | (() => void) = null;

    const unsubAuth = authRN.onAuthStateChanged(user => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }

      setItems([]);
      setRol('none');

      if (!user) {
        setLoadingSafely(false);
        return;
      }

      setLoadingSafely(true);

      unsubUserDoc = db
        .collection('usuarios')
        .where('uid', '==', user.uid)
        .limit(1)
        .onSnapshot(
          snap => {
            let r: Rol = 'none';

            if (!snap.empty) {
              const data = snap.docs[0].data() as {rol?: string};
              const rr = (data.rol ?? '').toString().trim().toLowerCase();

              if (
                rr === 'admin' ||
                rr === 'congresal' ||
                rr === 'diputado' ||
                rr === 'senador' ||
                rr === 'parlamento'
              ) {
                r = rr as Rol;
              }
            }

            setRol(r);

            // Si el rol es una sola lista, fijamos tab
            if (r === 'diputado') {
              setTab('diputado');
            }
            if (r === 'senador') {
              setTab('senador');
            }

            setLoadingSafely(false);
          },
          err => {
            console.error('[usuarios] snapshot rol error:', err);
            setRol('none');
            setItems([]);
            setLoadingSafely(false);
          },
        );
    });

    return () => {
      // cancelar timers al desmontar
      if (loadingTimerRef.current) {
        clearTimeout(loadingTimerRef.current);
        loadingTimerRef.current = null;
      }

      if (unsubUserDoc) {
        unsubUserDoc();
      }
      unsubAuth();
    };
  }, []);

  /* ============================================================
     10) EFFECT 2: CARGAR LISTA POR TAB
     ------------------------------------------------------------
     Reglas:
     - rol=parlamento o none => lista vacía
     - solo roles permitidos:
       admin, congresal, diputado, senador
     - filtra Firestore por categoria == tab
   ============================================================ */
  useEffect(() => {
    // parlamento NO debe ver representantes
    if (rol === 'parlamento' || rol === 'none') {
      setItems([]);
      setLoadingSafely(false);
      return;
    }

    // roles permitidos aquí
    if (
      rol !== 'admin' &&
      rol !== 'congresal' &&
      rol !== 'diputado' &&
      rol !== 'senador'
    ) {
      setItems([]);
      setLoadingSafely(false);
      return;
    }

    setLoadingSafely(true);

    const categoria = tab === 'diputado' ? 'diputado' : 'senador';

    const unsub = db
      .collection(CONTACTS_COLLECTION)
      .where(CATEGORY_FIELD, '==', categoria)
      .onSnapshot(
        snap => {
          const data = snap.docs.map(d => {
            const item = d.data() as any;

            // evita id duplicado si viniera dentro del documento
            if (item && typeof item === 'object' && 'id' in item) {
              delete item.id;
            }

            return {id: d.id, ...item} as Representante;
          });

          setItems(data);
          setLoadingSafely(false);
        },
        err => {
          console.error('[representantes] snapshot error:', err);
          Alert.alert('Error', 'No se pudieron cargar los representantes.');
          setItems([]);
          setLoadingSafely(false);
        },
      );

    return () => unsub();
  }, [rol, tab]);

  /* ============================================================
     11) NOMBRE MOSTRADO (ADMIN NORMALIZA DISPONIBLE)
     ------------------------------------------------------------
     getDisplayName(item):
     - construye nombre
     - admin:
       si contiene “DISPONIBLE” => muestra "PUESTO DISPONIBLE"
     - no-admin:
       muestra nombre normal
   ============================================================ */
  const getDisplayName = useCallback(
    (item: Representante) => {
      const nombre = buildNombre(item).replace(/\s+/g, ' ').trim();
      if (canSeeDisponibles && nombre.includes('DISPONIBLE')) {
        return 'PUESTO DISPONIBLE';
      }
      return nombre;
    },
    [canSeeDisponibles],
  );

  /* ============================================================
     12) FILTRADOS (useMemo)
     ------------------------------------------------------------
     1) Base:
        - admin: ve todos
        - no-admin: oculta items “DISPONIBLE”
     2) Búsqueda:
        - busca por nombre y teléfono
     3) Orden (solo admin):
        - disponibles al final
   ============================================================ */
  const filtrados = useMemo(() => {
    const base = canSeeDisponibles
      ? items
      : items.filter(i => !esDisponible(i));

    const t = busqueda.toLowerCase();
    const searched = !t
      ? base
      : base.filter(c => {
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

    if (!canSeeDisponibles) {
      return searched;
    }

    // admin: ordena para mandar “disponibles” al final
    return [...searched].sort((a, b) => {
      const ad = esDisponible(a) ? 1 : 0;
      const bd = esDisponible(b) ? 1 : 0;
      return ad - bd;
    });
  }, [busqueda, items, canSeeDisponibles]);

  /* ============================================================
     13) ACCIONES: LLAMAR / WHATSAPP / CERRAR SESIÓN
     ============================================================ */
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

  const cerrarSesion = useCallback(async () => {
    try {
      await authRN.signOut();
    } catch {
      Alert.alert('Error', 'No se pudo cerrar la sesión');
    }
  }, []);

  /* ============================================================
     14) MODAL: ABRIR DETALLE (SOLO ADMIN)
     ============================================================ */
  const abrirDetalle = useCallback(
    (item: Representante) => {
      if (!canSeeDetalle) {
        return;
      }
      setSelected(item);
      setShowDetailModal(true);
    },
    [canSeeDetalle],
  );

  /* ============================================================
     15) RENDER ITEM (FlatList)
     ------------------------------------------------------------
     - Muestra nombre + badge “DISPONIBLE” (solo admin)
     - Teléfono
     - Botones llamar/whatsapp
     - Hint “toca para ver detalle” (solo admin)
     - Admin: tarjeta se puede tocar => abre modal
   ============================================================ */
  const renderItem = useCallback(
    ({item}: {item: Representante}) => {
      const nombre = getDisplayName(item);
      const telLabel = toPeru9(item.telefono) || '—';

      const card = (
        <View style={styles.card}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={2} ellipsizeMode="tail">
              {nombre}
            </Text>

            {canSeeDisponibles && nombre === 'PUESTO DISPONIBLE' ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>DISPONIBLE</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.line}>
            <Icon name="phone" size={16} color="#333" style={styles.lineIcon} />
            <Text style={[styles.lineText, styles.phoneText]}>{telLabel}</Text>
          </View>

          <View style={styles.buttons}>
            <TouchableOpacity
              onPress={() => llamar(item.telefono)}
              style={[styles.btn, styles.btnPrimary, styles.btnRightGap]}
              activeOpacity={0.9}>
              <Icon name="phone" size={18} color="#fff" />
              <Text style={styles.btnText}>LLAMAR</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => abrirWhatsApp(item.telefono)}
              style={[styles.btn, styles.btnWhatsapp]}
              activeOpacity={0.9}>
              <Icon name="whatsapp" size={18} color="#fff" />
              <Text style={styles.btnText}>WHATSAPP</Text>
            </TouchableOpacity>
          </View>

          {canSeeDetalle ? (
            <Text style={styles.detailHint}>
              Toca la tarjeta para ver detalles del equipo
            </Text>
          ) : null}
        </View>
      );

      if (canSeeDetalle) {
        return (
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => abrirDetalle(item)}>
            {card}
          </TouchableOpacity>
        );
      }

      return card;
    },
    [
      abrirDetalle,
      abrirWhatsApp,
      llamar,
      canSeeDetalle,
      canSeeDisponibles,
      getDisplayName,
    ],
  );

  /* ============================================================
     16) UI: LOADER (solo primera carga real)
     ------------------------------------------------------------
     - Solo muestra pantalla de carga completa cuando:
       loading && items.length === 0
   ============================================================ */
  if (loading && items.length === 0) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator />
        <Text style={styles.loadingText}>Cargando representantes...</Text>
      </SafeAreaView>
    );
  }

  /* ============================================================
     17) BLOQUEO: ROL PARLAMENTO
     ------------------------------------------------------------
     - parlamento no tiene acceso a esta sección
     - se muestra mensaje + botón cerrar sesión
   ============================================================ */
  if (rol === 'parlamento') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Icon name="users" size={22} color="#fff" style={styles.headerIcon} />
          <Text style={styles.headerTitle}>REPRESENTANTES</Text>
        </View>

        <View style={styles.blockWrap}>
          <Icon name="lock" size={38} color="#bbb" />
          <Text style={styles.blockTitle}>Acceso restringido</Text>
          <Text style={styles.blockSubtitle}>
            Tu rol <Text style={styles.bold}>PARLAMENTO</Text> no tiene acceso a
            esta sección.
          </Text>

          <TouchableOpacity
            onPress={cerrarSesion}
            style={styles.blockBtn}
            activeOpacity={0.9}>
            <Text style={styles.blockBtnText}>CERRAR SESIÓN</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  /* ============================================================
     18) RENDER PRINCIPAL
     ------------------------------------------------------------
     - Header
     - Tabs (admin y congresal) o label de vista fija (diputado/senador)
     - TopRow: total + cerrar sesión
     - Buscador
     - Lista o vacío
     - Modal detalle (solo admin)
   ============================================================ */
  const nombreSeleccionado = selected ? buildNombre(selected) : '';
  const titulo = tab === 'diputado' ? 'DIPUTADOS' : 'SENADORES';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Icon name="users" size={22} color="#fff" style={styles.headerIcon} />
        <Text style={styles.headerTitle}>REPRESENTANTES</Text>
      </View>

      {/* Tabs: ADMIN y CONGRESAL ven los 2 tabs */}
      {canSeeTabs ? (
        <View style={styles.tabsRow}>
          <TouchableOpacity
            onPress={() => setTab('diputado')}
            style={[styles.tabBtn, tab === 'diputado' && styles.tabBtnActive]}
            activeOpacity={0.9}>
            <Text
              style={[
                styles.tabText,
                tab === 'diputado' && styles.tabTextActive,
              ]}>
              DIPUTADOS
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setTab('senador')}
            style={[styles.tabBtn, tab === 'senador' && styles.tabBtnActive]}
            activeOpacity={0.9}>
            <Text
              style={[
                styles.tabText,
                tab === 'senador' && styles.tabTextActive,
              ]}>
              SENADORES
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        // diputado/senador: vista fija
        <View style={styles.roleLabelRow}>
          <Text style={styles.roleLabel}>
            {rol === 'diputado' ? 'VISTA: DIPUTADOS' : 'VISTA: SENADORES'}
          </Text>
        </View>
      )}

      <View style={styles.topRow}>
        <Text style={styles.countText}>Total: {filtrados.length}</Text>

        <TouchableOpacity
          onPress={cerrarSesion}
          style={styles.logoutBtn}
          accessibilityRole="button">
          <Text style={styles.logoutText}>CERRAR SESIÓN</Text>
        </TouchableOpacity>
      </View>

      <TextInput
        style={styles.input}
        placeholder={`BUSCAR EN ${titulo} (NOMBRE O TELÉFONO)`}
        value={busqueda}
        onChangeText={setBusqueda}
        placeholderTextColor="#888"
        selectionColor="#a30000"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />

      {filtrados.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Icon name="users" size={34} color="#bbb" />
          <Text style={styles.emptyTitle}>
            No hay {titulo.toLowerCase()} registrados
          </Text>
        </View>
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

      {/* Modal detalle SOLO ADMIN */}
      <Modal
        visible={canSeeDetalle && showDetailModal && !!selected}
        animationType="fade"
        transparent
        onRequestClose={() => setShowDetailModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Detalle del equipo</Text>
            <Text style={styles.modalName}>{nombreSeleccionado}</Text>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Marca:</Text>
              <Text style={styles.modalValue}>
                {s((selected as any)?.marca) || '—'}
              </Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Modelo:</Text>
              <Text style={styles.modalValue}>
                {s((selected as any)?.modelo) || '—'}
              </Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Serie / IMEI:</Text>
              <Text style={styles.modalValue}>
                {s((selected as any)?.serie) || '—'}
              </Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Fecha de entrega:</Text>
              <Text style={styles.modalValue}>
                {s((selected as any)?.fechaAtencion) || '—'}
              </Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Operador:</Text>
              <Text style={styles.modalValue}>
                {s((selected as any)?.operador) || '—'}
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
   19) STYLES (DISEÑO)
   ------------------------------------------------------------
   - Tema rojo (#a30000)
   - Tabs estilizados
   - Cards
   - Modal centrado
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
    borderRadius: 12,
  },
  headerIcon: {marginRight: 8},
  headerTitle: {fontSize: 18, fontWeight: 'bold', color: '#fff'},

  tabsRow: {flexDirection: 'row', marginTop: 10, marginBottom: 6, gap: 10},
  tabBtn: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e4e4e7',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  tabBtnActive: {backgroundColor: '#a30000', borderColor: '#a30000'},
  tabText: {
    fontWeight: 'bold',
    color: '#666',
    fontSize: 13,
    letterSpacing: 0.3,
  },
  tabTextActive: {color: '#fff'},

  roleLabelRow: {marginTop: 10, marginBottom: 6, alignItems: 'center'},
  roleLabel: {
    backgroundColor: '#fff',
    borderColor: '#e4e4e7',
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    fontWeight: 'bold',
    color: '#a30000',
    fontSize: 12.5,
  },

  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  countText: {fontSize: 14, fontWeight: 'bold', color: '#B30000'},
  logoutBtn: {paddingVertical: 4, paddingHorizontal: 6},
  logoutText: {color: '#B30000', fontWeight: 'bold'},

  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e4e4e7',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 10,
    fontSize: 13,
    color: '#000',
    minHeight: 42,
  },

  card: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e4e4e7',
  },

  nameRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  name: {flex: 1, fontSize: 15, fontWeight: 'bold', color: '#a30000'},

  badge: {
    backgroundColor: '#fff3cd',
    borderColor: '#ffe69c',
    borderWidth: 1,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  badgeText: {fontSize: 11, fontWeight: 'bold', color: '#8a6d3b'},

  line: {position: 'relative', paddingLeft: 24, marginTop: 8},
  lineIcon: {position: 'absolute', left: 0, top: 1},
  lineText: {fontSize: 13, color: '#333', flexShrink: 1},
  phoneText: {fontSize: 16, color: '#000', fontWeight: '600'},

  buttons: {flexDirection: 'row', marginTop: 12},
  btn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    minHeight: 44,
  },
  btnRightGap: {marginRight: 10},
  btnPrimary: {backgroundColor: '#a30000'},
  btnWhatsapp: {backgroundColor: '#25D366'},
  btnText: {color: '#fff', fontWeight: 'bold', marginLeft: 6, fontSize: 13},

  detailHint: {
    marginTop: 8,
    fontSize: 10.5,
    color: '#9aa0a6',
    fontStyle: 'italic',
  },

  emptyWrap: {marginTop: 28, alignItems: 'center', paddingHorizontal: 14},
  emptyTitle: {
    marginTop: 10,
    fontWeight: 'bold',
    color: '#666',
    fontSize: 14,
    textAlign: 'center',
  },

  blockWrap: {marginTop: 34, alignItems: 'center', paddingHorizontal: 18},
  blockTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: 'bold',
    color: '#666',
    textAlign: 'center',
  },
  blockSubtitle: {
    marginTop: 8,
    fontSize: 12.5,
    color: '#999',
    textAlign: 'center',
    lineHeight: 18,
  },
  bold: {fontWeight: 'bold'},
  blockBtn: {
    marginTop: 16,
    backgroundColor: '#a30000',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  blockBtnText: {color: '#fff', fontWeight: 'bold'},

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

export default RepresentantesScreen;
