import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../theme/ThemeContext';
import { useAppState } from '../context/AppContext';
import { MapTypeOption } from '../types/domain';
import { triggerNavigationHaptic } from '../services/navigation/haptics';

interface MapLayersSheetProps {
  visible: boolean;
  onClose: () => void;
}

const MAP_TYPES: {
  id: MapTypeOption;
  label: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  swatch: string;
}[] = [
  {
    id: 'Standard',
    label: 'Default',
    subtitle: 'Clear streets & landmarks',
    icon: 'map-outline',
    swatch: '#E0F2FE',
  },
  {
    id: 'Satellite',
    label: 'Satellite',
    subtitle: 'Aerial imagery',
    icon: 'earth-outline',
    swatch: '#1E3A2F',
  },
  {
    id: 'Hybrid',
    label: 'Hybrid',
    subtitle: 'Satellite + road labels',
    icon: 'layers-outline',
    swatch: '#1E293B',
  },
  {
    id: 'Monochrome',
    label: 'Minimal',
    subtitle: 'Low-clutter contrast',
    icon: 'contrast-outline',
    swatch: '#F1F5F9',
  },
];

export function MapLayersSheet({ visible, onClose }: MapLayersSheetProps) {
  const theme = useAppTheme();
  const { profile, mapType, mapDetails, updateMapType, updateMapDetails } =
    useAppState();

  if (!visible) return null;

  const handleSelectType = (next: MapTypeOption) => {
    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);
    void updateMapType(next);
  };

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Close map layers"
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              borderTopWidth: theme.highContrast ? 2 : 1,
            },
          ]}
        >
          <SafeAreaView edges={['bottom']} style={{ flexShrink: 1 }}>
            <View style={styles.handleWrap}>
              <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
            </View>

            <View style={styles.headerRow}>
              <Text
                style={{
                  color: theme.colors.textPrimary,
                  fontSize: theme.typography.subheading,
                  fontWeight: theme.typography.weightBold,
                }}
              >
                Map Type & Details
              </Text>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close map type and details"
                style={[styles.closeBtn, { backgroundColor: theme.colors.surfaceMuted }]}
              >
                <Ionicons name="close" size={20} color={theme.colors.textPrimary} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={true}
              style={{ flexShrink: 1 }}
              contentContainerStyle={styles.body}
            >
              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: theme.typography.caption,
                  fontWeight: '700',
                  marginBottom: 10,
                }}
              >
                MAP TYPE
              </Text>

              <View style={styles.typeGrid}>
                {MAP_TYPES.map((item) => {
                  const selected = mapType === item.id;
                  const darkSwatch = item.id === 'Satellite' || item.id === 'Hybrid';
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => handleSelectType(item.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${item.label} map type`}
                      style={[
                        styles.typeCard,
                        {
                          backgroundColor: selected
                            ? theme.colors.accentSurface
                            : theme.colors.surfaceMuted,
                          borderColor: selected
                            ? theme.colors.primary
                            : theme.colors.border,
                          borderWidth: selected ? 2 : 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.swatchBox,
                          {
                            backgroundColor: item.swatch,
                            borderColor: selected
                              ? theme.colors.primary
                              : theme.colors.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name={item.icon}
                          size={22}
                          color={darkSwatch ? '#FFFFFF' : theme.colors.primary}
                        />
                      </View>
                      <Text
                        style={{
                          color: selected
                            ? theme.colors.primary
                            : theme.colors.textPrimary,
                          fontSize: theme.typography.caption,
                          fontWeight: '700',
                          marginTop: 6,
                        }}
                      >
                        {item.label}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: theme.colors.textSecondary,
                          fontSize: 11,
                          marginTop: 2,
                        }}
                      >
                        {item.subtitle}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: theme.typography.caption,
                  fontWeight: '700',
                  marginTop: 18,
                  marginBottom: 8,
                }}
              >
                MAP DETAILS
              </Text>

              <View
                style={[
                  styles.detailsCard,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radii.md,
                  },
                ]}
              >
                <View style={styles.detailRow}>
                  <View
                    style={[
                      styles.detailIcon,
                      { backgroundColor: '#FEE2E2' },
                    ]}
                  >
                    <Ionicons name="warning-outline" size={18} color="#D92D20" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: theme.colors.textPrimary,
                        fontSize: theme.typography.body,
                        fontWeight: '600',
                      }}
                    >
                      Accessibility Barriers
                    </Text>
                    <Text
                      style={{
                        color: theme.colors.textSecondary,
                        fontSize: 12,
                      }}
                    >
                      Show community ramp, lift & path reports on map
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel="Show accessibility barriers on map"
                    value={mapDetails.showAccessibilityReports}
                    onValueChange={(val) =>
                      void updateMapDetails({ showAccessibilityReports: val })
                    }
                  />
                </View>

                <View
                  style={[styles.divider, { backgroundColor: theme.colors.border }]}
                />

                <View style={styles.detailRow}>
                  <View
                    style={[
                      styles.detailIcon,
                      { backgroundColor: '#E0F2FE' },
                    ]}
                  >
                    <Ionicons name="bus-outline" size={18} color="#0284C7" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: theme.colors.textPrimary,
                        fontSize: theme.typography.body,
                        fontWeight: '600',
                      }}
                    >
                      Public Transit Stops
                    </Text>
                    <Text
                      style={{
                        color: theme.colors.textSecondary,
                        fontSize: 12,
                      }}
                    >
                      Show nearby bus stops, metro & railway stations
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel="Show public transit stops on map"
                    value={mapDetails.showTransitStops}
                    onValueChange={(val) =>
                      void updateMapDetails({ showTransitStops: val })
                    }
                  />
                </View>

                <View
                  style={[styles.divider, { backgroundColor: theme.colors.border }]}
                />

                <View style={styles.detailRow}>
                  <View
                    style={[
                      styles.detailIcon,
                      { backgroundColor: '#EDE9FE' },
                    ]}
                  >
                    <Ionicons name="bookmark-outline" size={18} color="#7C3AED" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: theme.colors.textPrimary,
                        fontSize: theme.typography.body,
                        fontWeight: '600',
                      }}
                    >
                      Saved Locations
                    </Text>
                    <Text
                      style={{
                        color: theme.colors.textSecondary,
                        fontSize: 12,
                      }}
                    >
                      Show Home & saved favorites pins
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel="Show saved locations on map"
                    value={mapDetails.showSavedPlaces}
                    onValueChange={(val) =>
                      void updateMapDetails({ showSavedPlaces: val })
                    }
                  />
                </View>

                <View
                  style={[styles.divider, { backgroundColor: theme.colors.border }]}
                />

                <View style={styles.detailRow}>
                  <View
                    style={[
                      styles.detailIcon,
                      { backgroundColor: '#CCFBF1' },
                    ]}
                  >
                    <Ionicons name="walk-outline" size={18} color="#0D9488" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: theme.colors.textPrimary,
                        fontSize: theme.typography.body,
                        fontWeight: '600',
                      }}
                    >
                      Footpaths, Stairs & Slopes
                    </Text>
                    <Text
                      style={{
                        color: theme.colors.textSecondary,
                        fontSize: 12,
                      }}
                    >
                      Highlight pedestrian paths, steps & steep inclines
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel="Show footpaths, stairs and slopes on map"
                    value={Boolean(mapDetails.showFootpaths)}
                    onValueChange={(val) =>
                      void updateMapDetails({ showFootpaths: val })
                    }
                  />
                </View>

                <View
                  style={[styles.divider, { backgroundColor: theme.colors.border }]}
                />

                <View style={styles.detailRow}>
                  <View
                    style={[
                      styles.detailIcon,
                      { backgroundColor: theme.colors.accentSurface },
                    ]}
                  >
                    <Ionicons name="cube-outline" size={18} color={theme.colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: theme.colors.textPrimary,
                        fontSize: theme.typography.body,
                        fontWeight: '600',
                      }}
                    >
                      3D Perspective Tilt
                    </Text>
                    <Text
                      style={{
                        color: theme.colors.textSecondary,
                        fontSize: 12,
                      }}
                    >
                      Tilt camera view for navigation depth
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel="Toggle 3D perspective tilt"
                    value={mapDetails.enable3DPitch}
                    onValueChange={(val) =>
                      void updateMapDetails({ enable3DPitch: val })
                    }
                  />
                </View>
              </View>
            </ScrollView>
          </SafeAreaView>
        </View>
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
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '78%',
    elevation: 18,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: 18,
    paddingBottom: 20,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  typeCard: {
    width: '48%',
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
  },
  swatchBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailsCard: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  detailIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: 1,
  },
});
