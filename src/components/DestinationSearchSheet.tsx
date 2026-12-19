import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAppTheme } from '../theme/ThemeContext';
import { useAppState } from '../context/AppContext';
import { PlaceCandidate } from '../types/domain';
import { getMappingProvider } from '../services/mapping/mappingProvider';
import { triggerNavigationHaptic } from '../services/navigation/haptics';

interface DestinationSearchSheetProps {
  visible: boolean;
  initialQuery?: string;
  onClose: () => void;
  onSelectPlace: (place: PlaceCandidate) => void;
}

const SHEET_HEIGHT = Math.round(Dimensions.get('window').height * 0.88);

function iconForCategory(category?: string): keyof typeof Ionicons.glyphMap {
  const c = category?.toLowerCase() ?? '';
  if (c.includes('cafe') || c.includes('coffee')) return 'cafe-outline';
  if (c.includes('hospital') || c.includes('clinic')) return 'medkit-outline';
  if (c.includes('transit') || c.includes('station')) return 'train-outline';
  if (c.includes('park')) return 'leaf-outline';
  if (c.includes('favorite')) return 'heart-outline';
  return 'location-outline';
}

export function DestinationSearchSheet(props: DestinationSearchSheetProps) {
  if (!props.visible) return null;
  return <DestinationSearchSheetContent {...props} />;
}

function DestinationSearchSheetContent({
  initialQuery = '',
  onClose,
  onSelectPlace,
}: DestinationSearchSheetProps) {
  const theme = useAppTheme();
  const {
    profile,
    recentDestinations,
    favoritePlaces,
    toggleFavoritePlace,
    addRecentDestination,
  } = useAppState();

  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<PlaceCandidate[]>([]);
  const [searching, setSearching] = useState(true);
  const [notice, setNotice] = useState<string | undefined>();

  const [slideAnim] = useState(() => new Animated.Value(SHEET_HEIGHT));
  const [backdropAnim] = useState(() => new Animated.Value(0));
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const runSearch = async (text: string) => {
    setSearching(true);
    try {
      const res = await getMappingProvider().searchPlaces(text);
      setResults(res.places);
      setNotice(res.notice);
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    let active = true;
    void getMappingProvider()
      .searchPlaces(initialQuery)
      .then((res) => {
        if (!active) return;
        setResults(res.places);
        setNotice(res.notice);
      })
      .finally(() => {
        if (active) setSearching(false);
      });

    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 260,
        useNativeDriver: true,
      }),
      Animated.timing(backdropAnim, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }),
    ]).start(() => {
      if (active) {
        setTimeout(() => inputRef.current?.focus(), 60);
      }
    });

    return () => {
      active = false;
    };
  }, [initialQuery, slideAnim, backdropAnim]);

  const animateCloseThen = (afterClose: () => void) => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: SHEET_HEIGHT,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(backdropAnim, {
        toValue: 0,
        duration: 190,
        useNativeDriver: true,
      }),
    ]).start(() => {
      afterClose();
    });
  };

  const handleClose = () => animateCloseThen(onClose);

  const handleChoose = async (place: PlaceCandidate) => {
    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);
    await addRecentDestination(place);
    animateCloseThen(() => {
      onSelectPlace(place);
      onClose();
    });
  };

  const handleSubmit = async () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearching(true);
    try {
      const res = await getMappingProvider().searchPlaces(trimmed);
      setResults(res.places);
      setNotice(res.notice);
      if (res.places.length > 0) {
        await handleChoose(res.places[0]);
      }
    } finally {
      setSearching(false);
    }
  };

  const homePlace: PlaceCandidate | null = profile.personal.homeAddress
    ? {
        id: 'saved-home-address',
        label: profile.personal.homeAddress.label || 'Home',
        address: profile.personal.homeAddress.fullAddress,
        latitude: profile.personal.homeAddress.latitude ?? 17.4344,
        longitude: profile.personal.homeAddress.longitude ?? 78.5013,
        category: 'Home',
      }
    : null;

  const isFavorite = (id: string) => favoritePlaces.some((f) => f.id === id);

  const renderPlaceRow = (place: PlaceCandidate, isRecent = false) => (
    <View
      key={`${isRecent ? 'recent' : 'res'}-${place.id}`}
      style={[
        styles.placeRow,
        { borderBottomColor: theme.colors.surfaceMuted },
      ]}
    >
      <Pressable
        onPress={() => void handleChoose(place)}
        accessibilityRole="button"
        accessibilityLabel={`Select ${place.label}`}
        style={styles.placeMain}
      >
        <View
          style={[
            styles.placeIconCircle,
            {
              backgroundColor: isRecent
                ? theme.colors.surfaceMuted
                : theme.colors.accentSurface,
            },
          ]}
        >
          <Ionicons
            name={isRecent ? 'time-outline' : iconForCategory(place.category)}
            size={20}
            color={isRecent ? theme.colors.textSecondary : theme.colors.primary}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={1}
            style={{
              color: theme.colors.textPrimary,
              fontSize: theme.typography.body,
              fontWeight: theme.typography.weightMedium,
            }}
          >
            {place.label}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.caption - 1,
              marginTop: 2,
            }}
          >
            {place.category ? `${place.category} • ` : ''}
            {place.address}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={() => void toggleFavoritePlace(place)}
        accessibilityRole="button"
        accessibilityLabel={
          isFavorite(place.id) ? 'Remove from favorites' : 'Save to favorites'
        }
        style={styles.heartBtn}
      >
        <Ionicons
          name={isFavorite(place.id) ? 'heart' : 'heart-outline'}
          size={20}
          color={isFavorite(place.id) ? theme.colors.primary : theme.colors.textSecondary}
        />
      </Pressable>
    </View>
  );

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handleClose}
            accessibilityLabel="Close search"
          />
        </Animated.View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetContainer}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              styles.sheet,
              {
                height: SHEET_HEIGHT,
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderTopWidth: theme.highContrast ? 2 : 1,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
              <View style={styles.handleWrap}>
                <View
                  style={[
                    styles.handle,
                    { backgroundColor: theme.colors.border },
                  ]}
                />
              </View>

              {/* Search Bar */}
              <View style={styles.searchHeader}>
                <Pressable
                  onPress={handleClose}
                  accessibilityRole="button"
                  accessibilityLabel="Back to map"
                  style={[
                    styles.backBtn,
                    { backgroundColor: theme.colors.surfaceMuted },
                  ]}
                >
                  <Ionicons name="arrow-back" size={20} color={theme.colors.textPrimary} />
                </Pressable>

                <View
                  style={[
                    styles.inputWrap,
                    {
                      backgroundColor: theme.colors.surfaceMuted,
                      borderColor: theme.colors.primary,
                      borderRadius: 24,
                    },
                  ]}
                >
                  <Ionicons name="search" size={18} color={theme.colors.primary} />
                  <TextInput
                    ref={inputRef}
                    value={query}
                    onChangeText={(text) => {
                      setQuery(text);
                      void runSearch(text);
                    }}
                    placeholder="Search destination..."
                    placeholderTextColor={theme.colors.textSecondary}
                    returnKeyType="search"
                    onSubmitEditing={() => void handleSubmit()}
                    style={[
                      styles.input,
                      {
                        color: theme.colors.textPrimary,
                        fontSize: theme.typography.body,
                      },
                    ]}
                  />
                  {query.length > 0 ? (
                    <Pressable
                      onPress={() => {
                        setQuery('');
                        void runSearch('');
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Clear search"
                    >
                      <Ionicons
                        name="close-circle"
                        size={18}
                        color={theme.colors.textSecondary}
                      />
                    </Pressable>
                  ) : null}
                </View>
              </View>

              {/* Quick shortcuts */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.shortcutRow}
                keyboardShouldPersistTaps="handled"
              >
                {homePlace ? (
                  <Pressable
                    onPress={() => void handleChoose(homePlace)}
                    style={[
                      styles.shortcutChip,
                      {
                        backgroundColor: theme.colors.accentSurface,
                        borderColor: theme.colors.primary,
                      },
                    ]}
                  >
                    <Ionicons name="home-outline" size={15} color={theme.colors.primary} />
                    <Text style={{ color: theme.colors.primary, fontSize: 13, fontWeight: '600' }}>
                      Home
                    </Text>
                  </Pressable>
                ) : null}
                {['Cafes', 'Hospitals', 'Transit', 'Parks'].map((cat) => (
                  <Pressable
                    key={cat}
                    onPress={() => {
                      const searchKey = cat === 'Cafes' ? 'cafe' : cat === 'Hospitals' ? 'hospital' : cat === 'Transit' ? 'transit' : 'park';
                      setQuery(cat);
                      void runSearch(searchKey);
                    }}
                    style={[
                      styles.shortcutChip,
                      {
                        backgroundColor: theme.colors.surfaceMuted,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={iconForCategory(cat)}
                      size={15}
                      color={theme.colors.textPrimary}
                    />
                    <Text style={{ color: theme.colors.textPrimary, fontSize: 13, fontWeight: '600' }}>
                      {cat}
                    </Text>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => {
                    onClose();
                    router.push('/journey/planner');
                  }}
                  style={[
                    styles.shortcutChip,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Ionicons name="options-outline" size={15} color={theme.colors.primary} />
                  <Text style={{ color: theme.colors.primary, fontSize: 13, fontWeight: '600' }}>
                    Full Planner
                  </Text>
                </Pressable>
              </ScrollView>

              <ScrollView
                style={styles.resultsScroll}
                contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {notice ? (
                  <View
                    style={[
                      styles.noticeBox,
                      {
                        backgroundColor: theme.colors.warningSurface,
                        borderColor: theme.colors.border,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: theme.colors.textSecondary,
                        fontSize: theme.typography.caption - 1,
                      }}
                    >
                      {notice}
                    </Text>
                  </View>
                ) : null}

                {query.trim().length === 0 && recentDestinations.length > 0 ? (
                  <View style={styles.section}>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Recent Destinations
                    </Text>
                    {recentDestinations.slice(0, 4).map((p) => renderPlaceRow(p, true))}
                  </View>
                ) : null}

                {query.trim().length === 0 && favoritePlaces.length > 0 ? (
                  <View style={styles.section}>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Favorites
                    </Text>
                    {favoritePlaces.map((p) => renderPlaceRow(p, false))}
                  </View>
                ) : null}

                <View style={styles.section}>
                  <View style={styles.resultsHeaderRow}>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {query.trim() ? 'Matching Places' : 'Explore Places'}
                    </Text>
                    {searching ? (
                      <ActivityIndicator size="small" color={theme.colors.primary} />
                    ) : null}
                  </View>
                  {results.length === 0 && !searching ? (
                    <Text
                      style={{
                        color: theme.colors.textSecondary,
                        fontSize: theme.typography.caption,
                        paddingVertical: 14,
                      }}
                    >
                      No places found. Try searching a cafe, hospital, or landmark.
                    </Text>
                  ) : (
                    results.map((p) => renderPlaceRow(p, false))
                  )}
                </View>
              </ScrollView>
            </SafeAreaView>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  sheetContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 18,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  input: {
    flex: 1,
    paddingVertical: 8,
  },
  shortcutRow: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  shortcutChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
  },
  resultsScroll: {
    flex: 1,
  },
  noticeBox: {
    borderWidth: 1,
    padding: 10,
    marginBottom: 10,
  },
  section: {
    marginBottom: 14,
  },
  resultsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  placeMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  placeIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
