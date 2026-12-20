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
import { PlaceCandidate, TransitFilterType } from '../types/domain';
import {
  fetchNearbyTransitStops,
  getCurrentCoordinatesOnDevice,
  getMappingProvider,
} from '../services/mapping/mappingProvider';
import { shareLocation } from '../services/mapping/shareLocation';
import { triggerNavigationHaptic } from '../services/navigation/haptics';
import { useVoiceRecognition } from '../services/voice/speechRecognitionService';
import { getSpeechLocale } from '../i18n';

interface DestinationSearchSheetProps {
  visible: boolean;
  initialQuery?: string;
  autoStartVoice?: boolean;
  onClose: () => void;
  onSelectPlace: (place: PlaceCandidate) => void;
}

const SHEET_HEIGHT = Math.round(Dimensions.get('window').height * 0.88);

function iconForCategory(category?: string): keyof typeof Ionicons.glyphMap {
  const c = category?.toLowerCase() ?? '';
  if (c.includes('bus')) return 'bus-outline';
  if (c.includes('metro') || c.includes('subway') || c.includes('commuter')) {
    return 'subway-outline';
  }
  if (c.includes('rail') || c.includes('train') || c.includes('transit') || c.includes('station')) {
    return 'train-outline';
  }
  if (c.includes('cafe') || c.includes('coffee')) return 'cafe-outline';
  if (c.includes('hospital') || c.includes('clinic')) return 'medkit-outline';
  if (c.includes('park')) return 'leaf-outline';
  if (c.includes('favorite') || c.includes('saved')) return 'bookmark-outline';
  return 'location-outline';
}

function getTransitFilterForQuery(raw: string): TransitFilterType | null {
  const q = raw.trim().toLowerCase();
  if (q === 'bus stop' || q === 'bus stops' || q === 'bus') return 'BUS';
  if (q === 'metro station' || q === 'metro') return 'METRO';
  if (q === 'railway station' || q === 'railway' || q === 'train station') return 'RAIL';
  if (q === 'transit' || q === 'public transport') return 'ALL';
  return null;
}

export function DestinationSearchSheet(props: DestinationSearchSheetProps) {
  if (!props.visible) return null;
  return <DestinationSearchSheetContent {...props} />;
}

function DestinationSearchSheetContent({
  initialQuery = '',
  autoStartVoice = false,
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
  const searchReqIdRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [voiceError, setVoiceError] = useState<string | undefined>();

  const voice = useVoiceRecognition({
    lang: getSpeechLocale(profile.personal.preferredLanguage),
    onPartialResult: (transcript) => {
      setQuery(transcript);
    },
    onFinalResult: (transcript) => {
      setVoiceError(undefined);
      setQuery(transcript);
      void runSearch(transcript, true);
    },
    onError: (msg) => {
      setVoiceError(msg);
    },
  });

  useEffect(() => {
    if (autoStartVoice) {
      const t = setTimeout(() => {
        void voice.startListening();
      }, 280);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartVoice]);

  const runSearch = async (text: string, immediate = false) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    searchAbortRef.current?.abort();

    const execute = async () => {
      const reqId = ++searchReqIdRef.current;
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setSearching(true);
      try {
        const provider = getMappingProvider();
        const transitFilter = getTransitFilterForQuery(text);
        let res;
        if (transitFilter) {
          const near = await getCurrentCoordinatesOnDevice(false);
          res = await fetchNearbyTransitStops(
            near ?? { latitude: 17.385, longitude: 78.4867 },
            transitFilter,
            3500
          );
          if (res.places.length === 0) {
            res = await provider.searchPlaces(text, controller.signal);
          }
        } else {
          res =
            text.trim().length > 0 && !immediate
              ? await provider.suggestPlaces(text, controller.signal)
              : await provider.searchPlaces(text, controller.signal);
        }
        if (reqId !== searchReqIdRef.current || controller.signal.aborted) return;
        setResults(res.places);
        setNotice(res.notice);
      } finally {
        if (reqId === searchReqIdRef.current) {
          setSearching(false);
        }
      }
    };

    if (immediate || text.trim().length === 0) {
      await execute();
      return;
    }

    setSearching(true);
    debounceTimerRef.current = setTimeout(() => {
      void execute();
    }, 140);
  };

  useEffect(() => {
    let active = true;
    const reqId = ++searchReqIdRef.current;
    const loadInitial = async () => {
      const transitFilter = getTransitFilterForQuery(initialQuery);
      if (transitFilter) {
        const near = await getCurrentCoordinatesOnDevice(false);
        return fetchNearbyTransitStops(
          near ?? { latitude: 17.385, longitude: 78.4867 },
          transitFilter,
          3500
        );
      }
      return initialQuery.trim().length > 0
        ? getMappingProvider().suggestPlaces(initialQuery)
        : getMappingProvider().searchPlaces(initialQuery);
    };
    void loadInitial()
      .then((res) => {
        if (!active || reqId !== searchReqIdRef.current) return;
        setResults(res.places);
        setNotice(res.notice);
      })
      .finally(() => {
        if (active && reqId === searchReqIdRef.current) setSearching(false);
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
      searchAbortRef.current?.abort();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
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
            {place.distanceMeters != null
              ? `${place.distanceMeters < 1000 ? `${place.distanceMeters} m` : `${(place.distanceMeters / 1000).toFixed(1)} km`} • `
              : ''}
            {place.address}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={() => void shareLocation(place)}
        accessibilityRole="button"
        accessibilityLabel={`Share ${place.label}`}
        style={styles.heartBtn}
      >
        <Ionicons
          name="share-social-outline"
          size={18}
          color={theme.colors.textSecondary}
        />
      </Pressable>
      <Pressable
        onPress={() => void toggleFavoritePlace(place)}
        accessibilityRole="button"
        accessibilityLabel={
          isFavorite(place.id) ? 'Remove from saved locations' : 'Save location'
        }
        style={styles.heartBtn}
      >
        <Ionicons
          name={isFavorite(place.id) ? 'bookmark' : 'bookmark-outline'}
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
                        void runSearch('', true);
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
                  <Pressable
                    onPress={() => {
                      setVoiceError(undefined);
                      if (voice.listening) {
                        voice.stopListening();
                      } else {
                        void voice.startListening();
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      voice.listening ? 'Stop voice search' : 'Search by voice'
                    }
                    style={{
                      padding: 4,
                      borderRadius: 14,
                      backgroundColor: voice.listening
                        ? theme.colors.danger
                        : theme.colors.accentSurface,
                    }}
                  >
                    <Ionicons
                      name={voice.listening ? 'mic' : 'mic-outline'}
                      size={16}
                      color={voice.listening ? '#FFFFFF' : theme.colors.primary}
                    />
                  </Pressable>
                </View>
              </View>

              {voice.listening || voiceError ? (
                <Text
                  style={{
                    paddingHorizontal: 18,
                    paddingBottom: 6,
                    fontSize: 12,
                    fontWeight: '600',
                    color: voice.listening ? theme.colors.primary : theme.colors.danger,
                  }}
                >
                  {voice.listening ? 'Listening... speak your destination' : voiceError}
                </Text>
              ) : null}

              {/* Quick shortcuts */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.shortcutScroll}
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
                    <Ionicons name="home-outline" size={12} color={theme.colors.primary} />
                    <Text style={{ color: theme.colors.primary, fontSize: 11, fontWeight: '600' }}>
                      Home
                    </Text>
                  </Pressable>
                ) : null}
                {['Bus Stops', 'Metro', 'Railway', 'Hospitals', 'Cafes', 'Parks'].map((cat) => (
                  <Pressable
                    key={cat}
                    onPress={() => {
                      const searchKey =
                        cat === 'Bus Stops'
                          ? 'bus stop'
                          : cat === 'Metro'
                            ? 'metro station'
                            : cat === 'Railway'
                              ? 'railway station'
                              : cat === 'Hospitals'
                                ? 'hospital'
                                : cat === 'Cafes'
                                  ? 'cafe'
                                  : 'park';
                      setQuery(cat);
                      void runSearch(searchKey, true);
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
                      size={12}
                      color={theme.colors.textPrimary}
                    />
                    <Text style={{ color: theme.colors.textPrimary, fontSize: 11, fontWeight: '600' }}>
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
                  <Ionicons name="options-outline" size={12} color={theme.colors.primary} />
                  <Text style={{ color: theme.colors.primary, fontSize: 11, fontWeight: '600' }}>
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

                {query.trim().length > 0 && favoritePlaces.length > 0 ? (
                  (() => {
                    const lower = query.trim().toLowerCase();
                    const matchingSaved = favoritePlaces.filter(
                      (f) =>
                        f.label.toLowerCase().includes(lower) ||
                        f.address.toLowerCase().includes(lower)
                    );
                    if (matchingSaved.length === 0) return null;
                    return (
                      <View style={styles.section}>
                        <Text
                          style={[
                            styles.sectionTitle,
                            { color: theme.colors.textSecondary },
                          ]}
                        >
                          Saved Locations
                        </Text>
                        {matchingSaved.map((p) => renderPlaceRow(p, false))}
                      </View>
                    );
                  })()
                ) : null}

                {query.trim().length === 0 && favoritePlaces.length > 0 ? (
                  <View style={styles.section}>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Saved Locations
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
                      {query.trim() ? 'Suggestions' : 'Explore Places'}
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
  shortcutScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  shortcutRow: {
    paddingHorizontal: 14,
    paddingBottom: 8,
    gap: 6,
    alignItems: 'center',
  },
  shortcutChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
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
