import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../theme/ThemeContext';
import { useAppState } from '../context/AppContext';
import { getTranslations } from '../i18n';
import { PlaceCandidate } from '../types/domain';
import {
  fetchWeatherForLocation,
  LocationWeather,
} from '../services/weather/weatherService';
import {
  fetchRichPlaceDetails,
  RichPlaceDetails,
} from '../services/places/placeDetailsService';

interface DestinationPreviewSheetProps {
  place: PlaceCandidate | null;
  isFavorite: boolean;
  hasHomeAddress: boolean;
  savedPlaces?: PlaceCandidate[];
  onQuickChipPress: (query: string) => void;
  onHomePress: () => void;
  onSelectSavedPlace?: (place: PlaceCandidate) => void;
  onToggleFavorite: (place: PlaceCandidate) => void;
  onSharePlace?: (place: PlaceCandidate) => void;
  onPlanRoute: (place: PlaceCandidate) => void;
  onClearPlace: () => void;
}

function getPreviewSlots(category?: string): {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}[] {
  const c = category?.toLowerCase() ?? '';
  if (c.includes('cafe') || c.includes('coffee')) {
    return [
      { icon: 'cafe-outline', label: 'Seating Area' },
      { icon: 'enter-outline', label: 'Entrance & Ramp' },
      { icon: 'storefront-outline', label: 'Exterior View' },
    ];
  }
  if (c.includes('hospital') || c.includes('clinic')) {
    return [
      { icon: 'medkit-outline', label: 'Main Entrance' },
      { icon: 'accessibility-outline', label: 'Accessible Drop-off' },
      { icon: 'business-outline', label: 'Building View' },
    ];
  }
  if (c.includes('bus')) {
    return [
      { icon: 'bus-outline', label: 'Bus Bay' },
      { icon: 'accessibility-outline', label: 'Kerb & Boarding' },
      { icon: 'map-outline', label: 'Nearby Area' },
    ];
  }
  if (c.includes('metro') || c.includes('rail') || c.includes('transit') || c.includes('station')) {
    return [
      { icon: 'train-outline', label: 'Platform Access' },
      { icon: 'accessibility-outline', label: 'Lift / Ramp' },
      { icon: 'walk-outline', label: 'Station Gate' },
    ];
  }
  if (c.includes('park')) {
    return [
      { icon: 'leaf-outline', label: 'Walking Path' },
      { icon: 'enter-outline', label: 'Entry Gate' },
      { icon: 'sunny-outline', label: 'Surroundings' },
    ];
  }
  return [
    { icon: 'image-outline', label: 'Exterior View' },
    { icon: 'enter-outline', label: 'Entrance' },
    { icon: 'map-outline', label: 'Nearby Area' },
  ];
}

export function DestinationPreviewSheet({
  place,
  isFavorite,
  hasHomeAddress,
  savedPlaces = [],
  onQuickChipPress,
  onHomePress,
  onSelectSavedPlace,
  onToggleFavorite,
  onSharePlace,
  onPlanRoute,
  onClearPlace,
}: DestinationPreviewSheetProps) {
  const theme = useAppTheme();
  const { profile } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);
  const [weather, setWeather] = useState<LocationWeather | null>(null);
  const [details, setDetails] = useState<RichPlaceDetails | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'ACCESS' | 'ABOUT'>('OVERVIEW');

  const placeLat = place?.latitude;
  const placeLng = place?.longitude;
  const placeId = place?.id;

  useEffect(() => {
    if (placeLat == null || placeLng == null || !place) {
      return;
    }
    let active = true;
    void fetchWeatherForLocation(placeLat, placeLng).then((w) => {
      if (active) setWeather(w);
    });
    void fetchRichPlaceDetails(place).then((d) => {
      if (active) setDetails(d);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeId, placeLat, placeLng]);

  const activeWeather = place ? weather : null;
  const activeDetails = place ? details : null;

  if (!place) {
    return (
      <View
        style={[
          styles.peekSheet,
          {
            backgroundColor: theme.highContrast
              ? theme.colors.surface
              : 'rgba(255, 255, 255, 0.94)',
            borderColor: theme.colors.border,
            borderWidth: theme.highContrast ? 2 : 1,
          },
        ]}
      >
        <View style={styles.handleWrap}>
          <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {hasHomeAddress ? (
            <Pressable
              onPress={onHomePress}
              style={[
                styles.quickChip,
                {
                  backgroundColor: theme.colors.accentSurface,
                  borderColor: theme.colors.primary,
                },
              ]}
            >
              <Ionicons name="home-outline" size={12} color={theme.colors.primary} />
              <Text style={{ color: theme.colors.primary, fontSize: 11, fontWeight: '700' }}>
                {t.map.homeChip}
              </Text>
            </Pressable>
          ) : null}
          {savedPlaces.slice(0, 3).map((saved) => (
            <Pressable
              key={saved.id}
              onPress={() => onSelectSavedPlace?.(saved)}
              style={[
                styles.quickChip,
                {
                  backgroundColor: theme.colors.accentSurface,
                  borderColor: theme.colors.primary,
                },
              ]}
            >
              <Ionicons name="bookmark" size={14} color={theme.colors.primary} />
              <Text
                numberOfLines={1}
                style={{
                  color: theme.colors.primary,
                  fontSize: 13,
                  fontWeight: '700',
                  maxWidth: 140,
                }}
              >
                {saved.label}
              </Text>
            </Pressable>
          ))}
          {[
            { label: t.map.busStops, query: 'bus stop', icon: 'bus-outline' as const },
            { label: t.map.metro, query: 'metro station', icon: 'subway-outline' as const },
            { label: t.map.railway, query: 'railway station', icon: 'train-outline' as const },
            { label: t.map.hospitals, query: 'hospital', icon: 'medkit-outline' as const },
            { label: t.map.cafes, query: 'cafe', icon: 'cafe-outline' as const },
            { label: t.map.parks, query: 'park', icon: 'leaf-outline' as const },
          ].map((item) => (
            <Pressable
              key={item.label}
              onPress={() => onQuickChipPress(item.query)}
              style={[
                styles.quickChip,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Ionicons name={item.icon} size={12} color={theme.colors.primary} />
              <Text
                style={{
                  color: theme.colors.textPrimary,
                  fontSize: 11,
                  fontWeight: '600',
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    );
  }

  const mergedPhotos = activeDetails?.photoUrls?.length
    ? activeDetails.photoUrls
    : place.imageUrls ?? [];
  const hasLivePhotos = mergedPhotos.length > 0;
  const previewSlots = getPreviewSlots(place.category);

  return (
    <View
      style={[
        styles.expandedSheet,
        {
          backgroundColor: theme.highContrast
            ? theme.colors.surface
            : 'rgba(255, 255, 255, 0.97)',
          borderColor: theme.colors.border,
          borderWidth: theme.highContrast ? 2 : 1,
          maxHeight: expanded ? 480 : undefined,
        },
      ]}
    >
      <Pressable
        onPress={() => setExpanded((e) => !e)}
        accessibilityRole="button"
        accessibilityLabel={expanded ? 'Collapse place details' : 'Expand place details'}
        style={styles.handleWrap}
      >
        <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
      </Pressable>

      {/* Title & actions */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Text
              numberOfLines={1}
              style={{
                color: theme.colors.textPrimary,
                fontSize: theme.typography.subheading,
                fontWeight: theme.typography.weightBold,
                flexShrink: 1,
              }}
            >
              {place.label}
            </Text>
            {place.category ? (
              <View
                style={[
                  styles.categoryBadge,
                  { backgroundColor: theme.colors.accentSurface },
                ]}
              >
                <Text
                  style={{
                    color: theme.colors.primary,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  {place.category}
                </Text>
              </View>
            ) : null}
          </View>
          <Text
            numberOfLines={1}
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.caption,
              marginTop: 2,
            }}
          >
            {place.address}
          </Text>

          {/* Weather + Accessibility quick strip */}
          <View style={styles.metaStrip}>
            {activeWeather ? (
              <View
                style={[
                  styles.metaPill,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Ionicons name={activeWeather.icon} size={13} color={theme.colors.primary} />
                <Text
                  style={{
                    color: theme.colors.textPrimary,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  {activeWeather.temperatureC}°C • {activeWeather.condition}
                </Text>
              </View>
            ) : null}
            {activeDetails?.wheelchair ? (
              <View
                style={[
                  styles.metaPill,
                  {
                    backgroundColor:
                      activeDetails.wheelchair === 'yes' ? '#ECFDF3' : '#FEF3C7',
                    borderColor:
                      activeDetails.wheelchair === 'yes' ? '#86EFAC' : '#FCD34D',
                  },
                ]}
              >
                <Ionicons
                  name="accessibility-outline"
                  size={13}
                  color={activeDetails.wheelchair === 'yes' ? '#15803D' : '#B45309'}
                />
                <Text
                  style={{
                    color: activeDetails.wheelchair === 'yes' ? '#15803D' : '#B45309',
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  {activeDetails.wheelchair === 'yes'
                    ? 'Wheelchair OK'
                    : activeDetails.wheelchair === 'limited'
                      ? 'Limited Access'
                      : 'No Step-Free'}
                </Text>
              </View>
            ) : null}
            {activeDetails?.openingHours ? (
              <View
                style={[
                  styles.metaPill,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Ionicons name="time-outline" size={12} color={theme.colors.textSecondary} />
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.colors.textSecondary,
                    fontSize: 11,
                    fontWeight: '600',
                    maxWidth: 130,
                  }}
                >
                  {activeDetails.openingHours}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <Pressable
          onPress={() => setExpanded((e) => !e)}
          accessibilityRole="button"
          accessibilityLabel={expanded ? 'Show less details' : 'Show more details'}
          style={[
            styles.circleIconBtn,
            { backgroundColor: theme.colors.surfaceMuted },
          ]}
        >
          <Ionicons
            name={expanded ? 'chevron-down' : 'chevron-up'}
            size={19}
            color={theme.colors.textPrimary}
          />
        </Pressable>

        <Pressable
          onPress={onClearPlace}
          accessibilityRole="button"
          accessibilityLabel="Close destination preview"
          style={[
            styles.circleIconBtn,
            { backgroundColor: theme.colors.surfaceMuted },
          ]}
        >
          <Ionicons name="close" size={19} color={theme.colors.textPrimary} />
        </Pressable>
      </View>

      {/* Google-Maps-style Tabs when expanded */}
      {expanded ? (
        <View style={[styles.tabRow, { borderBottomColor: theme.colors.border }]}>
          {(
            [
              { id: 'OVERVIEW', label: 'Overview' },
              { id: 'ACCESS', label: 'Accessibility' },
              { id: 'ABOUT', label: 'About & Weather' },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setActiveTab(t.id)}
                style={[
                  styles.tabItem,
                  active && {
                    borderBottomColor: theme.colors.primary,
                    borderBottomWidth: 2,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? theme.colors.primary : theme.colors.textSecondary,
                    fontSize: 13,
                    fontWeight: active ? '700' : '600',
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {expanded && activeTab === 'ACCESS' ? (
        <View style={styles.tabBody}>
          <Text style={{ color: theme.colors.textPrimary, fontSize: 13, fontWeight: '700' }}>
            Accessibility & Ground Conditions
          </Text>
          <Text style={{ color: theme.colors.textSecondary, fontSize: 12, marginTop: 4 }}>
            Wheelchair Access: {activeDetails?.wheelchair ?? 'Not tagged in OpenStreetMap yet'}
          </Text>
          <Text style={{ color: theme.colors.textSecondary, fontSize: 12, marginTop: 2 }}>
            Tactile Paving: {activeDetails?.tactilePaving ? 'Reported available' : 'Unknown'}
          </Text>
          <Text style={{ color: theme.colors.textSecondary, fontSize: 12, marginTop: 2 }}>
            Accessible Restroom: {activeDetails?.accessibleToilet ? 'Available' : 'Unknown'}
          </Text>
          {activeWeather?.advisory ? (
            <Text style={{ color: '#B45309', fontSize: 12, fontWeight: '600', marginTop: 6 }}>
              Weather Advisory: {activeWeather.advisory}
            </Text>
          ) : null}
        </View>
      ) : expanded && activeTab === 'ABOUT' ? (
        <ScrollView style={styles.tabScroll} showsVerticalScrollIndicator={false}>
          {activeDetails?.description ? (
            <Text
              style={{
                color: theme.colors.textPrimary,
                fontSize: 12.5,
                lineHeight: 18,
                marginBottom: 8,
              }}
            >
              {activeDetails.description}
            </Text>
          ) : (
            <Text style={{ color: theme.colors.textSecondary, fontSize: 12, marginBottom: 8 }}>
              Coordinates: {place.latitude.toFixed(5)}, {place.longitude.toFixed(5)}
            </Text>
          )}
          {activeWeather ? (
            <View
              style={[
                styles.weatherBox,
                {
                  backgroundColor: theme.colors.surfaceMuted,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Ionicons name={activeWeather.icon} size={22} color={theme.colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.colors.textPrimary, fontSize: 13, fontWeight: '700' }}>
                  {activeWeather.temperatureC}°C (Feels like {activeWeather.feelsLikeC}°C) • {activeWeather.condition}
                </Text>
                <Text style={{ color: theme.colors.textSecondary, fontSize: 11.5 }}>
                  Wind {activeWeather.windKmh} km/h • Precipitation {activeWeather.precipitationMm} mm
                </Text>
              </View>
            </View>
          ) : null}
          <View style={styles.quickLinksRow}>
            {activeDetails?.phone ? (
              <Pressable
                onPress={() => void Linking.openURL(`tel:${activeDetails.phone}`)}
                style={[styles.linkPill, { borderColor: theme.colors.border }]}
              >
                <Ionicons name="call-outline" size={14} color={theme.colors.primary} />
                <Text style={{ color: theme.colors.primary, fontSize: 12, fontWeight: '600' }}>
                  Call
                </Text>
              </Pressable>
            ) : null}
            {activeDetails?.website ? (
              <Pressable
                onPress={() => void Linking.openURL(activeDetails.website!)}
                style={[styles.linkPill, { borderColor: theme.colors.border }]}
              >
                <Ionicons name="globe-outline" size={14} color={theme.colors.primary} />
                <Text style={{ color: theme.colors.primary, fontSize: 12, fontWeight: '600' }}>
                  Website
                </Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      ) : (
        <>
          {/* Photos Gallery */}
          <View style={styles.photosHeader}>
            <Text
              style={{
                color: theme.colors.textPrimary,
                fontSize: theme.typography.caption,
                fontWeight: '700',
              }}
            >
              Photos
            </Text>
            {!hasLivePhotos ? (
              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: 11,
                }}
              >
                Tap handle for details & weather
              </Text>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.galleryRow}
          >
            {hasLivePhotos
              ? mergedPhotos.map((uri, idx) => (
                  <Image
                    key={`${place.id}-img-${idx}`}
                    source={{ uri }}
                    accessibilityLabel={`${place.label} photo ${idx + 1}`}
                    style={[
                      styles.photoCard,
                      {
                        borderColor: theme.colors.border,
                        backgroundColor: theme.colors.surfaceMuted,
                      },
                    ]}
                  />
                ))
              : previewSlots.map((slot, idx) => (
                  <View
                    key={`${place.id}-slot-${idx}`}
                    style={[
                      styles.placeholderPhotoCard,
                      {
                        backgroundColor:
                          idx === 0
                            ? theme.colors.accentSurface
                            : theme.colors.surfaceMuted,
                        borderColor:
                          idx === 0 ? theme.colors.primary : theme.colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={slot.icon}
                      size={28}
                      color={
                        idx === 0 ? theme.colors.primary : theme.colors.textSecondary
                      }
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        color:
                          idx === 0
                            ? theme.colors.primary
                            : theme.colors.textSecondary,
                        fontSize: 12,
                        fontWeight: '600',
                        marginTop: 6,
                      }}
                    >
                      {slot.label}
                    </Text>
                  </View>
                ))}
          </ScrollView>
        </>
      )}

      {/* Primary Action Row */}
      <View style={styles.actionRow}>
        <Pressable
          onPress={() => onPlanRoute(place)}
          accessibilityRole="button"
          accessibilityLabel={`Plan route to ${place.label}`}
          style={({ pressed }) => [
            styles.primaryBtn,
            {
              backgroundColor: theme.colors.primary,
              opacity: pressed ? 0.88 : 1,
            },
          ]}
        >
          <Ionicons
            name="navigate"
            size={18}
            color={theme.colors.primaryText}
          />
          <Text
            style={{
              color: theme.colors.primaryText,
              fontSize: theme.typography.body,
              fontWeight: '700',
            }}
          >
            {t.common.directions}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => onToggleFavorite(place)}
          accessibilityRole="button"
          accessibilityLabel={isFavorite ? 'Remove from saved locations' : 'Save location'}
          style={({ pressed }) => [
            styles.secondaryBtn,
            {
              backgroundColor: isFavorite
                ? theme.colors.accentSurface
                : theme.colors.surface,
              borderColor: isFavorite ? theme.colors.primary : theme.colors.border,
              opacity: pressed ? 0.88 : 1,
            },
          ]}
        >
          <Ionicons
            name={isFavorite ? 'bookmark' : 'bookmark-outline'}
            size={18}
            color={isFavorite ? theme.colors.primary : theme.colors.textPrimary}
          />
          <Text
            style={{
              color: isFavorite ? theme.colors.primary : theme.colors.textPrimary,
              fontSize: theme.typography.body,
              fontWeight: '600',
            }}
          >
            {isFavorite ? t.common.saved : t.common.save}
          </Text>
        </Pressable>

        {onSharePlace ? (
          <Pressable
            onPress={() => onSharePlace(place)}
            accessibilityRole="button"
            accessibilityLabel={`Share ${place.label}`}
            style={({ pressed }) => [
              styles.secondaryBtn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <Ionicons
              name="share-social-outline"
              size={18}
              color={theme.colors.textPrimary}
            />
            <Text
              style={{
                color: theme.colors.textPrimary,
                fontSize: theme.typography.body,
                fontWeight: '600',
              }}
            >
              {t.common.share}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  peekSheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 7,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: -2 },
    elevation: 8,
  },
  expandedSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -3 },
    elevation: 14,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 5,
    paddingBottom: 5,
  },
  handle: {
    width: 30,
    height: 3,
    borderRadius: 2,
  },
  chipRow: {
    paddingHorizontal: 10,
    gap: 6,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  categoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
  },
  circleIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photosHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
  },
  galleryRow: {
    paddingHorizontal: 16,
    gap: 10,
    paddingBottom: 2,
  },
  photoCard: {
    width: 148,
    height: 98,
    borderRadius: 14,
    borderWidth: 1,
  },
  placeholderPhotoCard: {
    width: 140,
    height: 92,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 12,
  },
  primaryBtn: {
    flexGrow: 1.3,
    flexBasis: 118,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 46,
    borderRadius: 99,
  },
  secondaryBtn: {
    flexGrow: 1,
    flexBasis: 86,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 46,
    borderRadius: 99,
    borderWidth: 1,
  },
  metaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginTop: 8,
    borderBottomWidth: 1,
    gap: 16,
  },
  tabItem: {
    paddingVertical: 8,
  },
  tabBody: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  tabScroll: {
    maxHeight: 150,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  weatherBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  quickLinksRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  linkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
  },
});
