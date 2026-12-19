import React, { useEffect, useState } from 'react';
import {
  Animated,
  Image,
  ImageSourcePropType,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GenderOption } from '../types/domain';
import { useAppTheme } from '../theme/ThemeContext';
import { GUIDE_POSE_META, GuidePose } from '../services/navigation/guidePose';

export const GUIDE_ASSETS: Record<GenderOption, Record<GuidePose, ImageSourcePropType>> = {
  FEMALE: {
    LEFT: require('../../assets/guide/female/left.png'),
    RIGHT: require('../../assets/guide/female/right.png'),
    STRAIGHT: require('../../assets/guide/female/straight.png'),
    TURN_BACK_LEFT: require('../../assets/guide/female/turn_back_left.png'),
    TURN_BACK_RIGHT: require('../../assets/guide/female/turn_back_right.png'),
    STOP: require('../../assets/guide/female/stop.png'),
  },
  MALE: {
    LEFT: require('../../assets/guide/male/left.png'),
    RIGHT: require('../../assets/guide/male/right.png'),
    STRAIGHT: require('../../assets/guide/male/straight.png'),
    TURN_BACK_LEFT: require('../../assets/guide/male/turn_back_left.png'),
    TURN_BACK_RIGHT: require('../../assets/guide/male/turn_back_right.png'),
    STOP: require('../../assets/guide/male/stop.png'),
  },
};

interface GuideAvatarProps {
  gender?: GenderOption;
  pose: GuidePose;
  size?: number;
  showLabel?: boolean;
  labelOverride?: string;
  onPress?: () => void;
}

/**
 * Floating 3D guide character that visually demonstrates navigation directions
 * (left, right, straight, turn back left/right, stop) without blending into cards.
 */
export function GuideAvatar({
  gender = 'MALE',
  pose,
  size = 112,
  showLabel = true,
  labelOverride,
  onPress,
}: GuideAvatarProps) {
  const theme = useAppTheme();
  const [popAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    popAnim.setValue(0.86);
    Animated.spring(popAnim, {
      toValue: 1,
      friction: 6,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }, [pose, gender, popAnim]);

  const meta = GUIDE_POSE_META[pose];
  const imgWidth = Math.round(size * (320 / 360));
  const labelText = labelOverride ?? meta.label;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Navigation guide showing ${labelText}`}
      accessibilityHint={onPress ? 'Tap to preview next direction or hear step' : undefined}
      style={({ pressed }) => [
        styles.wrapper,
        { opacity: pressed ? 0.88 : 1 },
      ]}
    >
      <Animated.View
        style={[
          styles.avatarContainer,
          {
            transform: [{ scale: popAnim }],
          },
        ]}
      >
        <Image
          source={GUIDE_ASSETS[gender][pose]}
          resizeMode="contain"
          style={[
            styles.image,
            {
              width: imgWidth,
              height: size,
            },
          ]}
        />
      </Animated.View>

      {showLabel ? (
        <View
          style={[
            styles.labelPill,
            {
              backgroundColor: theme.highContrast
                ? theme.colors.surface
                : 'rgba(255, 255, 255, 0.94)',
              borderColor:
                pose === 'STOP' ? theme.colors.border : theme.colors.primary,
              borderWidth: theme.highContrast ? 2 : 1,
            },
          ]}
        >
          <Ionicons
            name={meta.icon}
            size={12}
            color={pose === 'STOP' ? theme.colors.textPrimary : theme.colors.primary}
          />
          <Text
            numberOfLines={1}
            style={{
              color:
                pose === 'STOP' ? theme.colors.textPrimary : theme.colors.primary,
              fontSize: 11,
              fontWeight: '700',
            }}
          >
            {labelText}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  avatarContainer: {
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  image: {
    backgroundColor: 'transparent',
  },
  labelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
    marginTop: -2,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
});
