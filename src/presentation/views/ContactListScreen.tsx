// src/presentation/views/ContactListScreen.tsx

/* ============================================================
   0) IMPORTS
   ------------------------------------------------------------
   - React + hooks (useCallback, useMemo, useState)
   - Componentes UI RN (lista, modal, inputs, etc.)
   - SafeAreaView para respetar notch/bordes
   - Iconos FontAwesome
   - authRN para cerrar sesión
   - Entidad Contacto (Domain)
   - ViewModel: useContactListViewModel (MVVM)
   ============================================================ */
import React, {useCallback, useMemo, useState} from 'react';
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
import {authRN} from '../../core/config/firebase';
import type {Contacto} from '../../domain/entities/Contacto';
import {useContactListViewModel} from '../viewmodels/useContactListViewModel';

/* ============================================================
   1) HELPERS BASE (STRING / TELÉFONO)
   ------------------------------------------------------------
   s(v):
   - Convierte unknown -> string seguro
   - trim para evitar espacios
   ------------------------------------------------------------
   toPeru9(raw):
   - Limpia caracteres no numéricos
   - Retorna últimos 9 dígitos (Perú)
   ============================================================ */
const s = (v: unknown) => (v == null ? '' : String(v)).trim();

const toPeru9 = (raw: unknown) => {
  const digits = s(raw).replace(/\D/g, '');
  return digits.slice(-9);
};

/* ============================================================
   2) NORMALIZACIÓN DE NOMBRES POR ROL
   ------------------------------------------------------------
   normalizeNombre(raw, isAdmin):
   - Convierte a MAYÚSCULAS y limpia espacios duplicados.
   - Regla especial:
     ✅ SOLO admin:
        Si el texto contiene "DISPONIBLE" en cualquier parte,
        se fuerza a "PUESTO DISPONIBLE"
     ✅ No-admin:
        Nunca convierte a "PUESTO DISPONIBLE" (no muestra esa marca)
   ------------------------------------------------------------
   buildNombreContacto(c, isAdmin):
   - Primero intenta usar nombreCompleto
   - Si no existe, arma con primer/segundo nombre y apellidos
   - Fallback: "(SIN NOMBRE)"
   ============================================================ */
const normalizeNombre = (raw: unknown, isAdmin: boolean) => {
  const t = s(raw).replace(/\s+/g, ' ').trim();
  if (!t) {
    return '';
  }

  const upper = t.toUpperCase();

  // ✅ SOLO admin convierte cualquier "...DISPONIBLE..." a "PUESTO DISPONIBLE"
  if (isAdmin && upper.includes('DISPONIBLE')) {
    return 'PUESTO DISPONIBLE';
  }

  // No-admin: retorna texto normal en mayúsculas
  return upper;
};

const buildNombreContacto = (c: Contacto, isAdmin: boolean) => {
  // 1) Prioridad: nombreCompleto
  const nc = normalizeNombre((c as any)?.nombreCompleto, isAdmin);
  if (nc) {
    return nc;
  }

  // 2) Si no, arma desde partes
  const parts = [
    s(c.primerNombre),
    s(c.segundoNombre),
    s(c.primerApellido),
    s(c.segundoApellido),
  ]
    .filter(Boolean)
    .join(' ');

  // 3) Fallback final
  return normalizeNombre(parts, isAdmin) || '(SIN NOMBRE)';
};

/* ============================================================
   3) COMPONENTE REUTILIZABLE: LineaConIcono
   ------------------------------------------------------------
   - Se declara FUERA del componente principal para evitar:
     react/no-unstable-nested-components
   - Muestra un ícono + texto (máx 2 líneas)
   - isPhone: aplica estilo de teléfono (más grande/negrita)
   ============================================================ */
const LineaConIcono = ({
  iconName,
  iconColor,
  text,
  isPhone = false,
}: {
  iconName: string;
  iconColor: string;
  text: string;
  isPhone?: boolean;
}) => (
  <View style={styles.line}>
    <Icon name={iconName} size={16} color={iconColor} style={styles.lineIcon} />
    <Text
      style={[styles.lineText, isPhone && styles.phoneText]}
      numberOfLines={2}
      ellipsizeMode="tail">
      {text}
    </Text>
  </View>
);

/* ============================================================
   4) COMPONENTE PRINCIPAL: ContactListScreen
   ------------------------------------------------------------
   Pantalla:
   - Lista de contactos “parlamentario” (según tu ViewModel)
   - Búsqueda
   - Llamar / WhatsApp
   - Cerrar sesión
   - Modal de detalle SOLO para admin
   - Loader con “skeleton”
   ============================================================ */
const ContactListScreen = () => {
  /* ------------------------------------------------------------
     4.1) VIEWMODEL (MVVM)
     ------------------------------------------------------------
     useContactListViewModel() entrega:
     - filtrados: contactos ya filtrados desde VM (o preparados para UI)
     - busqueda: valor del input
     - setBusqueda: setter del input
     - loading: estado de carga
     - isAdmin: bandera de rol (permite modal + badge “DISPONIBLE”)
   ------------------------------------------------------------ */
  const {filtrados, busqueda, setBusqueda, loading, isAdmin} =
    useContactListViewModel();

  /* ------------------------------------------------------------
     4.2) ESTADOS LOCALES (UI)
     ------------------------------------------------------------
     selectedContacto: contacto seleccionado para modal
     showDetailModal: muestra/oculta modal
   ------------------------------------------------------------ */
  const [selectedContacto, setSelectedContacto] = useState<Contacto | null>(
    null,
  );
  const [showDetailModal, setShowDetailModal] = useState(false);

  /* ------------------------------------------------------------
     4.3) ACCIONES (useCallback)
     ------------------------------------------------------------ */

  // Llamar por teléfono (tel:)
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

  // Abrir WhatsApp (intenta app; si falla, abre web wa.me)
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

  // Abrir modal de detalle (SOLO admin)
  const abrirDetalle = useCallback(
    (item: Contacto) => {
      if (!isAdmin) {
        return;
      }
      setSelectedContacto(item);
      setShowDetailModal(true);
    },
    [isAdmin],
  );

  /* ------------------------------------------------------------
     4.4) RENDER DE ITEM (FlatList)
     ------------------------------------------------------------
     - buildNombreContacto aplica regla DISPONIBLE solo para admin
     - isDisponible solo admin + nombre == "PUESTO DISPONIBLE"
     - Muestra:
       * Nombre + badge (admin)
       * Teléfono, Área, Cargo (si existen)
       * Botones: LLAMAR / WHATSAPP
       * Hint de detalle (admin)
     - Admin: tarjeta “tocable” abre modal
     - Try/catch: evita romper lista si llega un item corrupto
   ------------------------------------------------------------ */
  const renderItem = useCallback(
    ({item}: {item: Contacto}) => {
      try {
        const nombre = buildNombreContacto(item, isAdmin);

        // ✅ SOLO admin puede marcar como disponible
        const isDisponible = isAdmin && nombre === 'PUESTO DISPONIBLE';

        const telLabel = toPeru9(item.telefono) || '—';
        const areaLabel = s(item.area);
        const cargoLabel = s(item.cargo);

        const cardInner = (
          <View style={styles.card}>
            <View style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={2} ellipsizeMode="tail">
                {nombre}
              </Text>

              {/* ✅ Badge SOLO admin y solo cuando es “PUESTO DISPONIBLE” */}
              {isDisponible ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>DISPONIBLE</Text>
                </View>
              ) : null}
            </View>

            <LineaConIcono
              iconName="phone"
              iconColor="#333"
              text={telLabel}
              isPhone
            />

            {areaLabel ? (
              <LineaConIcono
                iconName="map-marker"
                iconColor="#0E4E99"
                text={areaLabel}
              />
            ) : null}

            {cargoLabel ? (
              <LineaConIcono
                iconName="briefcase"
                iconColor="#0E4E99"
                text={cargoLabel}
              />
            ) : null}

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

            {isAdmin && (
              <Text style={styles.detailHint}>
                Toca la tarjeta para ver detalles del equipo
              </Text>
            )}
          </View>
        );

        // ✅ SOLO admin abre modal al tocar tarjeta
        if (isAdmin) {
          return (
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => abrirDetalle(item)}>
              {cardInner}
            </TouchableOpacity>
          );
        }

        return cardInner;
      } catch (e) {
        console.error('renderItem contacto error:', e, item);
        return (
          <View style={styles.card}>
            <Text style={styles.name}>(CONTACTO INVÁLIDO)</Text>
          </View>
        );
      }
    },
    [abrirWhatsApp, llamar, isAdmin, abrirDetalle],
  );

  /* ------------------------------------------------------------
     4.5) NOMBRE EN MODAL (useMemo)
     ------------------------------------------------------------
     - Solo se recalcula si cambia selectedContacto
     - En modal siempre se asume admin = true (por regla de acceso)
   ------------------------------------------------------------ */
  const nombreCompletoSeleccionado = useMemo(() => {
    if (!selectedContacto) {
      return '';
    }
    return buildNombreContacto(selectedContacto, true);
  }, [selectedContacto]);

  /* ============================================================
     5) UI: LOADER (Skeleton)
     ------------------------------------------------------------
     Si loading = true:
     - Muestra header + topRow + “input” placeholder
     - Indicador de carga
     - FlatList de skeleton cards (6 items)
     ============================================================ */
  if (loading) {
    const skeletonItems = Array.from({length: 6}).map((_, idx) => ({
      id: `s-${idx}`,
    }));

    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Icon
            name="address-book"
            size={22}
            color="#fff"
            style={styles.headerIcon}
          />
          <Text style={styles.headerTitle}>PARLAMENTARIO</Text>
        </View>

        <View style={styles.topRow}>
          <Text style={styles.countText}>Total: 0</Text>

          <TouchableOpacity
            onPress={cerrarSesion}
            style={styles.logoutBtn}
            accessibilityRole="button">
            <Text style={styles.logoutText}>CERRAR SESIÓN</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.input, styles.inputCenter]}>
          <Text style={styles.inputPlaceholder}>
            BUSCAR POR NOMBRE, ÁREA, CARGO O TELÉFONO...
          </Text>
        </View>

        <View style={styles.loadingRow}>
          <ActivityIndicator />
          <Text style={styles.loadingText}>Cargando contactos...</Text>
        </View>

        <FlatList
          data={skeletonItems}
          keyExtractor={i => i.id}
          renderItem={() => (
            <View style={styles.card}>
              <View style={styles.skelLineLg} />
              <View style={styles.skelLineSm} />
              <View style={styles.skelLineSm} />
              <View style={styles.skelButtons}>
                <View style={[styles.skelBtn, styles.skelBtnGap]} />
                <View style={styles.skelBtn} />
              </View>
            </View>
          )}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        />
      </SafeAreaView>
    );
  }

  /* ============================================================
     6) UI: RENDER PRINCIPAL
     ------------------------------------------------------------
     - Header
     - TopRow (total + cerrar sesión)
     - Input de búsqueda
     - Estado vacío o FlatList real
     - Modal de detalle (solo admin)
     ============================================================ */
  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <Icon
          name="address-book"
          size={22}
          color="#fff"
          style={styles.headerIcon}
        />
        <Text style={styles.headerTitle}>PARLAMENTARIO</Text>
      </View>

      {/* TOTAL + CERRAR SESIÓN */}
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
        placeholder="BUSCAR POR NOMBRE, ÁREA, O TELÉFONO..."
        value={busqueda}
        onChangeText={setBusqueda}
        placeholderTextColor="#888"
        selectionColor="#0E4E99"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />

      {/* VACÍO / LISTA */}
      {filtrados.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Icon name="address-book" size={34} color="#bbb" />
          <Text style={styles.emptyTitle}>No hay contactos</Text>
          <Text style={styles.emptySubtitle}>
            Intenta otra búsqueda o verifica la colección de Firestore.
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtrados}
          keyExtractor={i => String(i.id)}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          updateCellsBatchingPeriod={50}
          windowSize={10}
          removeClippedSubviews
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
        />
      )}

      {/* ========================================================
         7) MODAL DETALLE (SOLO ADMIN)
         --------------------------------------------------------
         - visible: solo si isAdmin + showDetailModal + selectedContacto
         - Muestra campos del equipo: marca, modelo, serie, fechaAtencion, operador
         - Botón cerrar
         ======================================================== */}
      <Modal
        visible={isAdmin && showDetailModal && !!selectedContacto}
        animationType="fade"
        transparent
        onRequestClose={() => setShowDetailModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Detalle del equipo</Text>
            <Text
              style={styles.modalName}
              numberOfLines={2}
              ellipsizeMode="tail">
              {nombreCompletoSeleccionado}
            </Text>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Marca:</Text>
              <Text style={styles.modalValue}>
                {s((selectedContacto as any)?.marca) || '—'}
              </Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Modelo:</Text>
              <Text style={styles.modalValue}>
                {s((selectedContacto as any)?.modelo) || '—'}
              </Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Serie / IMEI:</Text>
              <Text style={styles.modalValue}>
                {s((selectedContacto as any)?.serie) || '—'}
              </Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Fecha de entrega:</Text>
              <Text style={styles.modalValue}>
                {s((selectedContacto as any)?.fechaAtencion) || '—'}
              </Text>
            </View>

            <View style={styles.modalLine}>
              <Text style={styles.modalLabel}>Operador:</Text>
              <Text style={styles.modalValue}>
                {s((selectedContacto as any)?.operador) || '—'}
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
   8) STYLES (DISEÑO)
   ------------------------------------------------------------
   - Tema azul (#0E4E99)
   - Cards con borde suave
   - Badge “DISPONIBLE” (solo admin)
   - Skeleton para loading
   - Modal centrado con overlay
   ============================================================ */
const styles = StyleSheet.create({
  container: {flex: 1, padding: 14, backgroundColor: '#f2f2f7'},

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: '#0E4E99',
    borderRadius: 12,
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
  countText: {fontSize: 14, fontWeight: 'bold', color: '#0E4E99'},
  logoutBtn: {paddingVertical: 4, paddingHorizontal: 6},
  logoutText: {color: '#0E4E99', fontWeight: 'bold'},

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
  inputCenter: {justifyContent: 'center'},
  inputPlaceholder: {color: '#888', fontSize: 13},

  card: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e4e4e7',
  },

  nameRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  name: {flex: 1, fontSize: 15, fontWeight: 'bold', color: '#0E4E99'},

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
  btnPrimary: {backgroundColor: '#0E4E99'},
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
  emptySubtitle: {
    marginTop: 6,
    color: '#999',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 16,
  },

  loadingRow: {flexDirection: 'row', alignItems: 'center', marginBottom: 8},
  loadingText: {marginLeft: 8, color: '#555'},

  skelLineLg: {
    height: 16,
    backgroundColor: '#e6e6ea',
    borderRadius: 8,
    marginBottom: 10,
    width: '75%',
  },
  skelLineSm: {
    height: 12,
    backgroundColor: '#e6e6ea',
    borderRadius: 8,
    marginBottom: 8,
    width: '55%',
  },
  skelButtons: {flexDirection: 'row', marginTop: 12},
  skelBtn: {flex: 1, height: 44, backgroundColor: '#e6e6ea', borderRadius: 12},
  skelBtnGap: {marginRight: 10},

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
    color: '#0E4E99',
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
    backgroundColor: '#0E4E99',
  },
  modalButtonText: {color: '#fff', fontWeight: 'bold'},
});

/* ============================================================
   9) EXPORT
   ============================================================ */
export default ContactListScreen;
