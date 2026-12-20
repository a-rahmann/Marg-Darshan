import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import {
  getCurrentCoordinatesOnDevice,
  reverseGeocodePlace,
} from '../../services/mapping/mappingProvider';
import { sendEmergencySosNotification } from '../../services/aws/sosClient';
import { triggerNavigationHaptic } from '../../services/navigation/haptics';

type SosStage = 'IDLE' | 'HOLDING' | 'ARMED' | 'SENDING' | 'SENT';

const HOLD_DURATION_MS = 5000;

export default function EmergencySosScreen() {
  const theme = useAppTheme();
  const { profile } = useAppState();
  const primaryContact =
    profile.emergencyContacts.find((c) => c.isPrimary) ??
    profile.emergencyContacts[0] ??
    null;

  const [stage, setStage] = useState<SosStage>('IDLE');
  const [secondsLeft, setSecondsLeft] = useState(5);
  const [statusMessage, setStatusMessage] = useState('');
  const [missingModalDismissed, setMissingModalDismissed] = useState(false);

  const missingModalVisible = !primaryContact && !missingModalDismissed;

  const [holdProgress] = useState(() => new Animated.Value(0));
  const [pulseAnim] = useState(() => new Animated.Value(1));
  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) {
        clearInterval(holdTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (stage !== 'ARMED') {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.06,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [stage, pulseAnim]);

  const cancelHold = () => {
    if (holdTimerRef.current) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdProgress.stopAnimation();
    holdProgress.setValue(0);
    setSecondsLeft(5);
    setStage((cur) => (cur === 'HOLDING' ? 'IDLE' : cur));
  };

  const startHold = () => {
    if (!primaryContact) {
      setMissingModalDismissed(false);
      return;
    }
    if (stage === 'ARMED' || stage === 'SENDING') return;
    setStatusMessage('');
    setStage('HOLDING');
    setSecondsLeft(5);
    holdProgress.setValue(0);

    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);

    Animated.timing(holdProgress, {
      toValue: 1,
      duration: HOLD_DURATION_MS,
      useNativeDriver: false,
    }).start();

    if (holdTimerRef.current) clearInterval(holdTimerRef.current);
    let elapsed = 0;
    holdTimerRef.current = setInterval(() => {
      elapsed += 100;
      const remaining = Math.max(0, Math.ceil((HOLD_DURATION_MS - elapsed) / 1000));
      setSecondsLeft(remaining);
      if (elapsed >= HOLD_DURATION_MS) {
        if (holdTimerRef.current) {
          clearInterval(holdTimerRef.current);
          holdTimerRef.current = null;
        }
        setStage('ARMED');
        void triggerNavigationHaptic(
          'DESTINATION_REACHED',
          profile.interfacePrefs.vibrationEnabled
        );
      }
    }, 100);
  };

  const handleConfirmSendSos = async () => {
    if (!primaryContact) {
      setMissingModalDismissed(false);
      return;
    }
    setStage('SENDING');
    setStatusMessage('');
    void triggerNavigationHaptic(
      'DESTINATION_REACHED',
      profile.interfacePrefs.vibrationEnabled
    );

    const coords = await getCurrentCoordinatesOnDevice(false);
    let locationLabel: string | undefined;
    if (coords) {
      try {
        const resolved = await reverseGeocodePlace(coords, 'Current Location');
        locationLabel = resolved.label || resolved.address;
      } catch {
        locationLabel = undefined;
      }
    }

    const res = await sendEmergencySosNotification({
      senderName: profile.personal.fullName || profile.personal.email || 'Margdarshan User',
      contactName: primaryContact.contactName,
      phoneNumber: primaryContact.phoneNumber,
      latitude: coords?.latitude,
      longitude: coords?.longitude,
      locationLabel,
    });

    if (res.status === 'ERROR') {
      setStatusMessage(res.message);
      setStage('ARMED');
      return;
    }

    setStatusMessage(res.message);
    setStage('SENT');
  };

  const ringWidth = holdProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <ScreenContainer scroll={false}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View
            style={[
              styles.badge,
              {
                backgroundColor: '#FEE2E2',
                borderColor: '#FCA5A5',
              },
            ]}
          >
            <Ionicons name="shield-checkmark" size={14} color="#B91C1C" />
            <Text style={styles.badgeText}>EMERGENCY SOS</Text>
          </View>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: theme.colors.textPrimary }]}
          >
            Emergency Help
          </Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
            {stage === 'ARMED'
              ? 'SOS armed. Tap the button below to notify your emergency contact immediately.'
              : stage === 'SENT'
                ? 'Your emergency contact has been notified.'
                : 'Press and hold the SOS button for 5 seconds to arm an emergency alert.'}
          </Text>
        </View>

        {/* Center SOS Action Area */}
        <View style={styles.centerArea}>
          {stage === 'IDLE' || stage === 'HOLDING' ? (
            <View style={styles.circleStack}>
              <View style={styles.haloBox}>
                <View style={styles.outerHalo} />
                <Pressable
                  onPressIn={startHold}
                  onPressOut={cancelHold}
                  accessibilityRole="button"
                  accessibilityLabel="Hold for 5 seconds to arm Emergency SOS"
                  style={[
                    styles.sosCircle,
                    stage === 'HOLDING' ? styles.sosCirclePressed : styles.sosCircleIdle,
                  ]}
                >
                  <Ionicons name="warning" size={44} color="#FFFFFF" />
                  <Text style={styles.sosMainLabel}>
                    {stage === 'HOLDING' ? `${secondsLeft}s` : 'SOS'}
                  </Text>
                  <Text style={styles.sosSubLabel}>
                    {stage === 'HOLDING' ? 'Keep holding...' : 'Hold 5 sec'}
                  </Text>
                </Pressable>
              </View>

              <View
                style={[
                  styles.progressTrack,
                  { opacity: stage === 'HOLDING' ? 1 : 0 },
                ]}
              >
                <Animated.View
                  style={[styles.progressFill, { width: ringWidth }]}
                />
              </View>
            </View>
          ) : null}

          {stage === 'ARMED' || stage === 'SENDING' ? (
            <Animated.View
              style={[
                styles.armedWrap,
                { transform: [{ scale: pulseAnim }] },
              ]}
            >
              <Pressable
                onPress={() => void handleConfirmSendSos()}
                disabled={stage === 'SENDING'}
                accessibilityRole="button"
                accessibilityLabel="Tap to send emergency SOS notification"
                style={({ pressed }) => [
                  styles.confirmSosCircle,
                  { opacity: pressed ? 0.88 : 1 },
                ]}
              >
                {stage === 'SENDING' ? (
                  <ActivityIndicator size="large" color="#FFFFFF" />
                ) : (
                  <Ionicons name="send" size={40} color="#FFFFFF" />
                )}
                <Text style={styles.confirmMainLabel}>
                  {stage === 'SENDING' ? 'SENDING...' : 'SEND SOS'}
                </Text>
                <Text style={styles.confirmSubLabel}>
                  Tap to alert {primaryContact?.contactName || 'contact'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setStage('IDLE');
                  setStatusMessage('');
                }}
                style={styles.cancelLink}
              >
                <Text style={{ color: theme.colors.textSecondary, fontWeight: '700' }}>
                  Cancel
                </Text>
              </Pressable>
            </Animated.View>
          ) : null}

          {stage === 'SENT' ? (
            <View style={styles.sentWrap}>
              <View style={styles.sentCircle}>
                <Ionicons name="checkmark-circle" size={64} color="#15803D" />
              </View>
              <Text style={[styles.sentTitle, { color: theme.colors.textPrimary }]}>
                SOS Notification Sent
              </Text>
              <Text style={[styles.sentDesc, { color: theme.colors.textSecondary }]}>
                {statusMessage}
              </Text>
              <Pressable
                onPress={() => {
                  setStage('IDLE');
                  setStatusMessage('');
                }}
                style={[
                  styles.resetBtn,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Text style={{ color: theme.colors.textPrimary, fontWeight: '700' }}>
                  Done
                </Text>
              </Pressable>
            </View>
          ) : null}

          {statusMessage && stage !== 'SENT' ? (
            <Text style={styles.errorText}>{statusMessage}</Text>
          ) : null}
        </View>

        {/* Saved Contact Summary Footer */}
        <View
          style={[
            styles.contactCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Ionicons
            name="person-circle-outline"
            size={28}
            color={primaryContact ? theme.colors.primary : '#DC2626'}
          />
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.colors.textSecondary, fontSize: 11.5, fontWeight: '600' }}>
              EMERGENCY CONTACT
            </Text>
            <Text
              numberOfLines={1}
              style={{ color: theme.colors.textPrimary, fontSize: 14, fontWeight: '700', marginTop: 2 }}
            >
              {primaryContact
                ? `${primaryContact.contactName} (${primaryContact.relationship}) • ${primaryContact.phoneNumber}`
                : 'No emergency contact saved'}
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/(onboarding)/emergency-contacts?mode=edit')}
            style={[styles.editContactBtn, { backgroundColor: theme.colors.accentSurface }]}
          >
            <Text style={{ color: theme.colors.primary, fontSize: 12, fontWeight: '700' }}>
              {primaryContact ? 'Edit' : 'Add'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Pop-up if emergency contact is not saved */}
      <Modal
        visible={missingModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMissingModalDismissed(true)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={styles.modalIconWrap}>
              <Ionicons name="alert-circle" size={34} color="#DC2626" />
            </View>
            <Text style={[styles.modalTitle, { color: theme.colors.textPrimary }]}>
              Add an Emergency Contact
            </Text>
            <Text style={[styles.modalBody, { color: theme.colors.textSecondary }]}>
              You haven&apos;t saved an emergency contact yet. Add a trusted person so Margdarshan can notify them if you trigger SOS.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setMissingModalDismissed(true)}
                style={[
                  styles.modalBtn,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Text style={{ color: theme.colors.textPrimary, fontWeight: '700' }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMissingModalDismissed(true);
                  router.push('/(onboarding)/emergency-contacts?mode=edit');
                }}
                style={[
                  styles.modalBtn,
                  { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
                ]}
              >
                <Text style={{ color: theme.colors.primaryText, fontWeight: '700' }}>
                  Add Contact
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingBottom: 92,
  },
  header: {
    alignItems: 'center',
    marginTop: 8,
    gap: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  badgeText: {
    color: '#B91C1C',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 16,
  },
  centerArea: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 260,
  },
  circleStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloBox: {
    width: 232,
    height: 232,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outerHalo: {
    position: 'absolute',
    width: 232,
    height: 232,
    borderRadius: 116,
    backgroundColor: 'rgba(220, 38, 38, 0.12)',
  },
  sosCircle: {
    width: 196,
    height: 196,
    borderRadius: 98,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  sosCircleIdle: {
    backgroundColor: '#DC2626',
    elevation: 10,
    shadowColor: '#DC2626',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
  },
  sosCirclePressed: {
    backgroundColor: '#991B1B',
    borderWidth: 5,
    borderColor: '#7F1D1D',
    transform: [{ scale: 0.93 }],
    elevation: 2,
    shadowColor: '#991B1B',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  sosMainLabel: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 1,
  },
  sosSubLabel: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
    fontWeight: '700',
  },
  progressTrack: {
    width: 180,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FEE2E2',
    overflow: 'hidden',
    marginTop: 22,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#DC2626',
  },
  armedWrap: {
    alignItems: 'center',
    gap: 14,
  },
  confirmSosCircle: {
    width: 204,
    height: 204,
    borderRadius: 102,
    backgroundColor: '#991B1B',
    borderWidth: 5,
    borderColor: '#FCA5A5',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 12,
    shadowColor: '#991B1B',
    shadowOpacity: 0.45,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 6 },
    gap: 4,
    paddingHorizontal: 14,
  },
  confirmMainLabel: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  confirmSubLabel: {
    color: '#FEE2E2',
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  cancelLink: {
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  sentWrap: {
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 10,
  },
  sentCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  sentDesc: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  resetBtn: {
    marginTop: 6,
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 99,
    borderWidth: 1,
  },
  errorText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 14,
    paddingHorizontal: 16,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  editContactBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
  },
  modalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  modalBody: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
});
