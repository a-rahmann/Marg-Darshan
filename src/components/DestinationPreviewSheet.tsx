import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../theme/ThemeContext';
import { PlaceCandidate } from '../types/domain';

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
                Home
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
              <Ionicons name="bookmark" size={11} color={theme.colors.primary} />
              <Text
                numberOfLines={1}
                style={{
                  color: theme.colors.primary,
                  fontSize: 11,
                  fontWeight: '700',
                  maxWidth: 96,
                }}
              >
                {saved.label}
              </Text>
            </Pressable>
          ))}
          {[
            { label: 'Bus Stops', query: 'bus stop', icon: 'bus-outline' as const },
            { label: 'Metro', query: 'metro station', icon: 'subway-outline' as const },
            { label: 'Railway', query: 'railway station', icon: 'train-outline' as const },
            { label: 'Hospitals', query: 'hospital', icon: 'medkit-outline' as const },
            { label: 'Cafes', query: 'cafe', icon: 'cafe-outline' as const },
            { label: 'Parks', query: 'park', icon: 'leaf-outline' as const },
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

  const hasLivePhotos = Boolean(place.imageUrls && place.imageUrls.length > 0);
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
        },
      ]}
    >
      <View style={styles.handleWrap}>
        <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
      </View>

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
        </View>

        <Pressable
          onPress={() => onToggleFavorite(place)}
          accessibilityRole="button"
          accessibilityLabel={isFavorite ? 'Remove favorite' : 'Add to favorites'}
          style={[
            styles.circleIconBtn,
            {
              backgroundColor: isFavorite
                ? theme.colors.accentSurface
                : theme.colors.surfaceMuted,
            },
          ]}
        >
          <Ionicons
            name={isFavorite ? 'heart' : 'heart-outline'}
            size={19}
            color={isFavorite ? theme.colors.primary : theme.colors.textPrimary}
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
            Preview slots • Live images load when connected
          </Text>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.galleryRow}
      >
        {hasLivePhotos
          ? place.imageUrls!.map((uri, idx) => (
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
            Directions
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
            {isFavorite ? 'Saved' : 'Save'}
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
              Share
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
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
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
});
