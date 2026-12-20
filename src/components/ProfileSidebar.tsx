import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Modal,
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
import { LanguageCode, PlaceCandidate } from '../types/domain';
import { getTranslations } from '../i18n';
import {
  getCurrentCoordinatesOnDevice,
  getMappingProvider,
  reverseGeocodePlace,
} from '../services/mapping/mappingProvider';
import { shareLocation } from '../services/mapping/shareLocation';
import { triggerNavigationHaptic } from '../services/navigation/haptics';

type DrawerView = 'menu' | 'history' | 'favorites' | 'help';

interface ProfileSidebarProps {
  visible: boolean;
  onClose: () => void;
  onSelectPlace: (place: PlaceCandidate) => void;
  currentPlace?: PlaceCandidate | null;
}

const SCREEN_WIDTH = Dimensions.get('window').width;
const DRAWER_WIDTH = Math.min(330, Math.round(SCREEN_WIDTH * 0.82));

function getInitials(fullName?: string, email?: string): string {
  const source = fullName?.trim() || email?.trim() || '';
  if (!source) return 'M';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function ProfileSidebar(props: ProfileSidebarProps) {
  if (!props.visible) return null;
  return <ProfileSidebarContent {...props} />;
}

function ProfileSidebarContent({
  onClose,
  onSelectPlace,
  currentPlace,
}: ProfileSidebarProps) {
  const theme = useAppTheme();
  const {
    profile,
    syncStatus,
    recentDestinations,
    favoritePlaces,
    saveSavedPlace,
    toggleFavoritePlace,
    setPreferredLanguage,
    signOut,
  } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);

  const [drawerView, setDrawerView] = useState<DrawerView>('menu');
  const [showAddFavorite, setShowAddFavorite] = useState(false);
  const [favLabel, setFavLabel] = useState('');
  const [favAddress, setFavAddress] = useState('');
  const [favPickedPlace, setFavPickedPlace] = useState<PlaceCandidate | null>(null);
  const [favSuggestions, setFavSuggestions] = useState<PlaceCandidate[]>([]);
  const [favSearching, setFavSearching] = useState(false);
  const [favGpsLoading, setFavGpsLoading] = useState(false);
  const favDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const favReqIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (favDebounceRef.current) {
        clearTimeout(favDebounceRef.current);
      }
    };
  }, []);

  const [slideAnim] = useState(() => new Animated.Value(-DRAWER_WIDTH));
  const [backdropAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 240,
        useNativeDriver: true,
      }),
      Animated.timing(backdropAnim, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }),
    ]).start();
  }, [slideAnim, backdropAnim]);

  const animateCloseThen = (afterClose: () => void) => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -DRAWER_WIDTH,
        duration: 190,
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

  const initials = getInitials(profile.personal.fullName, profile.personal.email);
  const displayName = profile.personal.fullName || 'Margdarshan User';
  const primaryContact = profile.emergencyContacts.find((c) => c.isPrimary);

  const handleClose = () => {
    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);
    animateCloseThen(onClose);
  };

  const handleNavigate = (route: '/profile/edit' | '/(tabs)/profile' | '/reports/submit') => {
    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);
    animateCloseThen(() => {
      onClose();
      router.push(route);
    });
  };

  const handlePickPlace = (place: PlaceCandidate) => {
    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);
    animateCloseThen(() => {
      onSelectPlace(place);
      onClose();
    });
  };

  const handleFavAddressChange = (text: string) => {
    setFavAddress(text);
    setFavPickedPlace(null);
    if (favDebounceRef.current) {
      clearTimeout(favDebounceRef.current);
    }
    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setFavSuggestions([]);
      setFavSearching(false);
      return;
    }
    setFavSearching(true);
    favDebounceRef.current = setTimeout(() => {
      const reqId = ++favReqIdRef.current;
      void getMappingProvider()
        .suggestPlaces(trimmed)
        .then((res) => {
          if (reqId === favReqIdRef.current) {
            setFavSuggestions(res.places.slice(0, 4));
          }
        })
        .finally(() => {
          if (reqId === favReqIdRef.current) setFavSearching(false);
        });
    }, 250);
  };

  const handleUseCurrentGpsForFav = async () => {
    setFavGpsLoading(true);
    try {
      const coords = await getCurrentCoordinatesOnDevice(true);
      if (!coords) return;
      const resolved = await reverseGeocodePlace(coords, 'Current Location');
      setFavPickedPlace(resolved);
      setFavAddress(resolved.address);
      if (!favLabel.trim()) {
        setFavLabel(resolved.label);
      }
      setFavSuggestions([]);
    } finally {
      setFavGpsLoading(false);
    }
  };

  const handleAddCustomFavorite = async () => {
    const label = favLabel.trim();
    if (!label) return;
    let base = favPickedPlace;
    if (!base && favAddress.trim()) {
      const res = await getMappingProvider().searchPlaces(favAddress.trim());
      base = res.places[0] ?? null;
    }
    if (!base && currentPlace) {
      base = currentPlace;
    }
    if (!base) return;
    const newFav: PlaceCandidate = {
      id: `fav-${Date.now()}`,
      label,
      address: base.address || favAddress.trim() || label,
      latitude: base.latitude,
      longitude: base.longitude,
      category: 'Saved',
    };
    await saveSavedPlace(newFav);
    setFavLabel('');
    setFavAddress('');
    setFavPickedPlace(null);
    setFavSuggestions([]);
    setShowAddFavorite(false);
  };

  const renderMenuRow = (
    icon: keyof typeof Ionicons.glyphMap,
    title: string,
    subtitle: string,
    onPress: () => void,
    badge?: string
  ) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        styles.menuRow,
        {
          borderRadius: theme.radii.md,
          backgroundColor: pressed ? theme.colors.surfaceMuted : 'transparent',
        },
      ]}
    >
      <View
        style={[
          styles.menuIconWrap,
          { backgroundColor: theme.colors.accentSurface },
        ]}
      >
        <Ionicons name={icon} size={20} color={theme.colors.primary} />
      </View>
      <View style={styles.menuTextWrap}>
        <View style={styles.menuTitleLine}>
          <Text
            style={{
              color: theme.colors.textPrimary,
              fontSize: theme.typography.body,
              fontWeight: theme.typography.weightMedium,
            }}
          >
            {title}
          </Text>
          {badge ? (
            <View
              style={[
                styles.countPill,
                { backgroundColor: theme.colors.surfaceMuted },
              ]}
            >
              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: 11,
                  fontWeight: '700',
                }}
              >
                {badge}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          numberOfLines={1}
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.caption - 1,
            marginTop: 2,
          }}
        >
          {subtitle}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.textSecondary} />
    </Pressable>
  );

  const subTitle =
    drawerView === 'history'
      ? 'Destination History'
      : drawerView === 'favorites'
        ? 'Saved Locations'
        : drawerView === 'help'
          ? 'Help Centers'
          : '';

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <View style={styles.modalRoot}>
        <Animated.View
          style={[
            styles.backdrop,
            {
              opacity: backdropAnim,
            },
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handleClose}
            accessibilityLabel="Close profile menu"
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawer,
            {
              width: DRAWER_WIDTH,
              backgroundColor: theme.colors.surface,
              borderRightColor: theme.colors.border,
              borderRightWidth: theme.highContrast ? 2 : 1,
              transform: [{ translateX: slideAnim }],
            },
          ]}
        >
          <SafeAreaView edges={['top', 'bottom', 'left']} style={styles.drawerSafe}>
            {/* Header */}
            {drawerView === 'menu' ? (
              <View
                style={[
                  styles.profileHeader,
                  { borderBottomColor: theme.colors.border },
                ]}
              >
                <View style={styles.headerTopRow}>
                  <View
                    style={[
                      styles.avatar,
                      { backgroundColor: theme.colors.accentSurface },
                    ]}
                  >
                    <Text
                      style={{
                        color: theme.colors.primary,
                        fontSize: 20,
                        fontWeight: '700',
                      }}
                    >
                      {initials}
                    </Text>
                  </View>
                  <Pressable
                    onPress={handleClose}
                    accessibilityRole="button"
                    accessibilityLabel="Close menu"
                    style={[
                      styles.closeBtn,
                      { backgroundColor: theme.colors.surfaceMuted },
                    ]}
                  >
                    <Ionicons name="close" size={20} color={theme.colors.textPrimary} />
                  </Pressable>
                </View>

                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.colors.textPrimary,
                    fontSize: theme.typography.subheading,
                    fontWeight: theme.typography.weightBold,
                    marginTop: 12,
                  }}
                >
                  {displayName}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.colors.textSecondary,
                    fontSize: theme.typography.caption,
                    marginTop: 2,
                  }}
                >
                  {profile.personal.email || 'Signed in locally'}
                </Text>
                <View
                  style={[
                    styles.statusTag,
                    { backgroundColor: theme.colors.surfaceMuted },
                  ]}
                >
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: theme.colors.primary },
                    ]}
                  />
                  <Text
                    style={{
                      color: theme.colors.textSecondary,
                      fontSize: 11,
                      fontWeight: '600',
                    }}
                  >
                    {syncStatus === 'SYNCED' ? 'Cloud Synced' : 'Local Profile'}
                  </Text>
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.subHeader,
                  { borderBottomColor: theme.colors.border },
                ]}
              >
                <Pressable
                  onPress={() => setDrawerView('menu')}
                  accessibilityRole="button"
                  accessibilityLabel="Back to profile menu"
                  style={[
                    styles.closeBtn,
                    { backgroundColor: theme.colors.surfaceMuted },
                  ]}
                >
                  <Ionicons name="arrow-back" size={20} color={theme.colors.textPrimary} />
                </Pressable>
                <Text
                  style={{
                    flex: 1,
                    color: theme.colors.textPrimary,
                    fontSize: theme.typography.subheading,
                    fontWeight: theme.typography.weightBold,
                    marginLeft: 12,
                  }}
                >
                  {subTitle}
                </Text>
                <Pressable
                  onPress={handleClose}
                  accessibilityRole="button"
                  accessibilityLabel="Close menu"
                  style={[
                    styles.closeBtn,
                    { backgroundColor: theme.colors.surfaceMuted },
                  ]}
                >
                  <Ionicons name="close" size={20} color={theme.colors.textPrimary} />
                </Pressable>
              </View>
            )}

            {/* Content */}
            <ScrollView
              style={styles.scrollBody}
              contentContainerStyle={{ padding: 14, gap: 6 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {drawerView === 'menu' ? (
                <>
                  {renderMenuRow(
                    'person-outline',
                    'Personal Information',
                    'Name, phone, home address & contacts',
                    () => handleNavigate('/profile/edit')
                  )}
                  {renderMenuRow(
                    'settings-outline',
                    'Settings',
                    'Accessibility, voice, haptics & storage',
                    () => handleNavigate('/(tabs)/profile')
                  )}
                  {renderMenuRow(
                    'time-outline',
                    'Destination History',
                    'Your recently searched & visited places',
                    () => setDrawerView('history'),
                    recentDestinations.length > 0
                      ? String(recentDestinations.length)
                      : undefined
                  )}
                  {renderMenuRow(
                    'bookmark-outline',
                    'Saved Locations',
                    'Home, work & saved places for quick routing',
                    () => setDrawerView('favorites'),
                    favoritePlaces.length > 0
                      ? String(favoritePlaces.length)
                      : undefined
                  )}
                  {renderMenuRow(
                    'help-circle-outline',
                    'Help Centers',
                    'Emergency contact, helplines & support',
                    () => setDrawerView('help')
                  )}

                  <View
                    style={{
                      marginTop: 12,
                      padding: 12,
                      borderRadius: theme.radii.md,
                      borderWidth: 1,
                      borderColor: theme.colors.border,
                      backgroundColor: theme.colors.surfaceMuted,
                    }}
                  >
                    <Text
                      style={{
                        color: theme.colors.textSecondary,
                        fontSize: 11,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        marginBottom: 8,
                      }}
                    >
                      {t.common.language}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {(
                        [
                          { code: 'EN', label: 'English' },
                          { code: 'HI', label: 'हिन्दी' },
                          { code: 'TE', label: 'తెలుగు' },
                        ] as { code: LanguageCode; label: string }[]
                      ).map((opt) => {
                        const active = profile.personal.preferredLanguage === opt.code;
                        return (
                          <Pressable
                            key={opt.code}
                            onPress={() => {
                              void triggerNavigationHaptic(
                                'SELECTION',
                                profile.interfacePrefs.vibrationEnabled
                              );
                              void setPreferredLanguage(opt.code);
                            }}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            style={{
                              flex: 1,
                              paddingVertical: 8,
                              borderRadius: 99,
                              alignItems: 'center',
                              backgroundColor: active
                                ? theme.colors.primary
                                : theme.colors.surface,
                              borderWidth: 1,
                              borderColor: active
                                ? theme.colors.primary
                                : theme.colors.border,
                            }}
                          >
                            <Text
                              style={{
                                color: active
                                  ? theme.colors.primaryText
                                  : theme.colors.textPrimary,
                                fontSize: 12,
                                fontWeight: '700',
                              }}
                            >
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </>
              ) : null}

              {drawerView === 'history' ? (
                recentDestinations.length === 0 ? (
                  <View
                    style={[
                      styles.emptyCard,
                      {
                        backgroundColor: theme.colors.surfaceMuted,
                        borderRadius: theme.radii.md,
                      },
                    ]}
                  >
                    <Ionicons name="time-outline" size={28} color={theme.colors.textSecondary} />
                    <Text
                      style={{
                        color: theme.colors.textPrimary,
                        fontSize: theme.typography.body,
                        fontWeight: theme.typography.weightMedium,
                        marginTop: 8,
                      }}
                    >
                      No destination history yet
                    </Text>
                    <Text
                      style={{
                        color: theme.colors.textSecondary,
                        fontSize: theme.typography.caption,
                        textAlign: 'center',
                        marginTop: 4,
                      }}
                    >
                      Search for a place on the Home map and it will show up here.
                    </Text>
                  </View>
                ) : (
                  recentDestinations.map((place) => (
                    <View
                      key={place.id}
                      style={[
                        styles.placeItem,
                        {
                          borderColor: theme.colors.border,
                          backgroundColor: theme.colors.surface,
                          borderRadius: theme.radii.md,
                        },
                      ]}
                    >
                      <Pressable
                        onPress={() => handlePickPlace(place)}
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${place.label}`}
                        style={styles.favRowMain}
                      >
                        <View
                          style={[
                            styles.placeIcon,
                            { backgroundColor: theme.colors.surfaceMuted },
                          ]}
                        >
                          <Ionicons
                            name="location-outline"
                            size={18}
                            color={theme.colors.primary}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: theme.colors.textPrimary,
                              fontSize: theme.typography.body - 1,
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
                            {place.address}
                          </Text>
                        </View>
                      </Pressable>
                      <Pressable
                        onPress={() => void shareLocation(place)}
                        accessibilityRole="button"
                        accessibilityLabel={`Share ${place.label}`}
                        style={styles.removeBtn}
                      >
                        <Ionicons
                          name="share-social-outline"
                          size={18}
                          color={theme.colors.textSecondary}
                        />
                      </Pressable>
                    </View>
                  ))
                )
              ) : null}

              {drawerView === 'favorites' ? (
                <>
                  {currentPlace &&
                  !favoritePlaces.some((f) => f.id === currentPlace.id) ? (
                    <Pressable
                      onPress={() => void toggleFavoritePlace(currentPlace)}
                      style={[
                        styles.quickSaveBanner,
                        {
                          backgroundColor: theme.colors.accentSurface,
                          borderColor: theme.colors.primary,
                          borderRadius: theme.radii.md,
                        },
                      ]}
                    >
                      <Ionicons name="heart-outline" size={18} color={theme.colors.primary} />
                      <Text
                        numberOfLines={1}
                        style={{
                          flex: 1,
                          color: theme.colors.textPrimary,
                          fontSize: theme.typography.caption,
                          fontWeight: '600',
                        }}
                      >
                        Save &quot;{currentPlace.label}&quot;
                      </Text>
                      <Text
                        style={{
                          color: theme.colors.primary,
                          fontSize: theme.typography.caption,
                          fontWeight: '700',
                        }}
                      >
                        Add
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() => setShowAddFavorite((prev) => !prev)}
                    style={[
                      styles.addFavBtn,
                      {
                        backgroundColor: theme.colors.primary,
                        borderRadius: theme.radii.md,
                      },
                    ]}
                  >
                    <Ionicons
                      name={showAddFavorite ? 'close' : 'add'}
                      size={18}
                      color={theme.colors.primaryText}
                    />
                    <Text
                      style={{
                        color: theme.colors.primaryText,
                        fontSize: theme.typography.caption + 1,
                        fontWeight: '700',
                      }}
                    >
                      {showAddFavorite ? 'Cancel' : 'Add a Saved Location'}
                    </Text>
                  </Pressable>

                  {showAddFavorite ? (
                    <View
                      style={[
                        styles.addFavForm,
                        {
                          borderColor: theme.colors.border,
                          backgroundColor: theme.colors.surfaceMuted,
                          borderRadius: theme.radii.md,
                        },
                      ]}
                    >
                      <TextInput
                        value={favLabel}
                        onChangeText={setFavLabel}
                        placeholder="Label (e.g. Office, Clinic, Mom's House)"
                        placeholderTextColor={theme.colors.textSecondary}
                        style={[
                          styles.favInput,
                          {
                            backgroundColor: theme.colors.surface,
                            borderColor: theme.colors.border,
                            color: theme.colors.textPrimary,
                            borderRadius: theme.radii.sm,
                          },
                        ]}
                      />
                      <TextInput
                        value={favAddress}
                        onChangeText={handleFavAddressChange}
                        placeholder="Search place or address..."
                        placeholderTextColor={theme.colors.textSecondary}
                        style={[
                          styles.favInput,
                          {
                            backgroundColor: theme.colors.surface,
                            borderColor: theme.colors.border,
                            color: theme.colors.textPrimary,
                            borderRadius: theme.radii.sm,
                          },
                        ]}
                      />
                      <Pressable
                        onPress={() => void handleUseCurrentGpsForFav()}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          paddingVertical: 4,
                        }}
                      >
                        <Ionicons name="locate" size={16} color={theme.colors.primary} />
                        <Text
                          style={{
                            color: theme.colors.primary,
                            fontSize: theme.typography.caption,
                            fontWeight: '600',
                          }}
                        >
                          {favGpsLoading ? 'Finding current location...' : 'Use current GPS location'}
                        </Text>
                      </Pressable>
                      {favSearching ? (
                        <ActivityIndicator size="small" color={theme.colors.primary} />
                      ) : null}
                      {favSuggestions.map((s) => (
                        <Pressable
                          key={s.id}
                          onPress={() => {
                            setFavPickedPlace(s);
                            setFavAddress(s.address);
                            if (!favLabel.trim()) setFavLabel(s.label);
                            setFavSuggestions([]);
                          }}
                          style={{
                            paddingVertical: 6,
                            paddingHorizontal: 8,
                            borderRadius: theme.radii.sm,
                            backgroundColor: theme.colors.surface,
                            borderWidth: 1,
                            borderColor: theme.colors.border,
                          }}
                        >
                          <Text
                            numberOfLines={1}
                            style={{
                              color: theme.colors.textPrimary,
                              fontSize: theme.typography.caption,
                              fontWeight: '600',
                            }}
                          >
                            {s.label}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: theme.colors.textSecondary,
                              fontSize: 11,
                            }}
                          >
                            {s.address}
                          </Text>
                        </Pressable>
                      ))}
                      <Pressable
                        onPress={() => void handleAddCustomFavorite()}
                        style={[
                          styles.saveFavSubmit,
                          {
                            backgroundColor: theme.colors.primary,
                            borderRadius: theme.radii.sm,
                            opacity:
                              favLabel.trim() && (favPickedPlace || favAddress.trim() || currentPlace)
                                ? 1
                                : 0.5,
                          },
                        ]}
                        disabled={
                          !favLabel.trim() || (!favPickedPlace && !favAddress.trim() && !currentPlace)
                        }
                      >
                        <Text
                          style={{
                            color: theme.colors.primaryText,
                            fontSize: theme.typography.caption + 1,
                            fontWeight: '700',
                          }}
                        >
                          Save Location
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}

                  {favoritePlaces.length === 0 ? (
                    <View
                      style={[
                        styles.emptyCard,
                        {
                          backgroundColor: theme.colors.surfaceMuted,
                          borderRadius: theme.radii.md,
                          marginTop: 6,
                        },
                      ]}
                    >
                      <Ionicons
                        name="heart-outline"
                        size={28}
                        color={theme.colors.textSecondary}
                      />
                      <Text
                        style={{
                          color: theme.colors.textPrimary,
                          fontSize: theme.typography.body,
                          fontWeight: theme.typography.weightMedium,
                          marginTop: 8,
                        }}
                      >
                        No favorites saved yet
                      </Text>
                      <Text
                        style={{
                          color: theme.colors.textSecondary,
                          fontSize: theme.typography.caption,
                          textAlign: 'center',
                          marginTop: 4,
                        }}
                      >
                        Tap the heart on any destination or add one above.
                      </Text>
                    </View>
                  ) : (
                    favoritePlaces.map((place) => (
                      <View
                        key={place.id}
                        style={[
                          styles.placeItem,
                          {
                            borderColor: theme.colors.border,
                            backgroundColor: theme.colors.surface,
                            borderRadius: theme.radii.md,
                          },
                        ]}
                      >
                        <Pressable
                          onPress={() => handlePickPlace(place)}
                          style={styles.favRowMain}
                        >
                          <View
                            style={[
                              styles.placeIcon,
                              { backgroundColor: theme.colors.accentSurface },
                            ]}
                          >
                            <Ionicons name="heart" size={18} color={theme.colors.primary} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text
                              numberOfLines={1}
                              style={{
                                color: theme.colors.textPrimary,
                                fontSize: theme.typography.body - 1,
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
                              {place.address}
                            </Text>
                          </View>
                        </Pressable>
                        <Pressable
                          onPress={() => void shareLocation(place)}
                          accessibilityRole="button"
                          accessibilityLabel={`Share ${place.label}`}
                          style={styles.removeBtn}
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
                          accessibilityLabel={`Remove ${place.label} from saved locations`}
                          style={styles.removeBtn}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={18}
                            color={theme.colors.textSecondary}
                          />
                        </Pressable>
                      </View>
                    ))
                  )}
                </>
              ) : null}

              {drawerView === 'help' ? (
                <View style={{ gap: 10 }}>
                  <View
                    style={[
                      styles.helpCard,
                      {
                        backgroundColor: theme.colors.surfaceMuted,
                        borderRadius: theme.radii.md,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: theme.colors.textPrimary,
                        fontSize: theme.typography.body,
                        fontWeight: theme.typography.weightBold,
                      }}
                    >
                      Emergency Helpline
                    </Text>
                    <Text
                      style={{
                        color: theme.colors.textSecondary,
                        fontSize: theme.typography.caption,
                        marginTop: 4,
                        lineHeight: 19,
                      }}
                    >
                      National Emergency: 112{'\n'}
                      Accessibility Support: Available inside the Assistant tab anytime.
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.helpCard,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.border,
                        borderWidth: 1,
                        borderRadius: theme.radii.md,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: theme.colors.textPrimary,
                        fontSize: theme.typography.body,
                        fontWeight: theme.typography.weightBold,
                      }}
                    >
                      Your Emergency Contact
                    </Text>
                    <Text
                      style={{
                        color: theme.colors.textSecondary,
                        fontSize: theme.typography.caption,
                        marginTop: 4,
                        lineHeight: 19,
                      }}
                    >
                      {primaryContact
                        ? `${primaryContact.contactName} (${primaryContact.relationship})\n${primaryContact.phoneNumber}`
                        : 'No emergency contact saved yet. Add one in Personal Information.'}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => handleNavigate('/reports/submit')}
                    style={[
                      styles.addFavBtn,
                      {
                        backgroundColor: theme.colors.accentSurface,
                        borderColor: theme.colors.primary,
                        borderWidth: 1,
                        borderRadius: theme.radii.md,
                      },
                    ]}
                  >
                    <Ionicons
                      name="alert-circle-outline"
                      size={18}
                      color={theme.colors.primary}
                    />
                    <Text
                      style={{
                        color: theme.colors.primary,
                        fontSize: theme.typography.caption + 1,
                        fontWeight: '700',
                      }}
                    >
                      Report an Accessibility Barrier
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </ScrollView>

            {/* Footer */}
            <View
              style={[
                styles.footer,
                { borderTopColor: theme.colors.border },
              ]}
            >
              <Pressable
                onPress={() => {
                  onClose();
                  void signOut();
                }}
                accessibilityRole="button"
                accessibilityLabel="Sign out"
                style={({ pressed }) => [
                  styles.signOutBtn,
                  {
                    borderRadius: theme.radii.md,
                    backgroundColor: pressed ? theme.colors.dangerSurface : 'transparent',
                  },
                ]}
              >
                <Ionicons name="log-out-outline" size={20} color={theme.colors.danger} />
                <Text
                  style={{
                    color: theme.colors.danger,
                    fontSize: theme.typography.body,
                    fontWeight: theme.typography.weightMedium,
                  }}
                >
                  Sign Out
                </Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.34)',
  },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderTopRightRadius: 24,
    borderBottomRightRadius: 24,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 6, height: 0 },
    elevation: 16,
  },
  drawerSafe: {
    flex: 1,
  },
  profileHeader: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    marginTop: 10,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  scrollBody: {
    flex: 1,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    gap: 12,
  },
  menuIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTextWrap: {
    flex: 1,
  },
  menuTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  countPill: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 99,
  },
  placeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    padding: 10,
    gap: 10,
  },
  favRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  placeIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  quickSaveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    marginBottom: 4,
  },
  addFavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    marginBottom: 4,
  },
  addFavForm: {
    padding: 10,
    borderWidth: 1,
    gap: 8,
    marginBottom: 6,
  },
  favInput: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  saveFavSubmit: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  helpCard: {
    padding: 14,
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
});
