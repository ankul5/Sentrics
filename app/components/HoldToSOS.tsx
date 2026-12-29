import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { color, font, radius, size, space } from '@/theme/tokens';

const HOLD_MS = 2000;

/** Press and hold for 2 s to start an SOS. A red fill sweeps across while held,
 *  so a pocket tap or a bump can't send it. */
export function HoldToSOS({ onTrigger }: { onTrigger: () => void }) {
  const progress = useSharedValue(0);
  const [holding, setHolding] = useState(false);

  const fire = () => {
    setHolding(false);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    onTrigger();
  };

  const begin = () => {
    setHolding(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    progress.value = withTiming(1, { duration: HOLD_MS, easing: Easing.linear }, (done) => {
      if (done) {
        progress.value = 0;
        scheduleOnRN(fire);
      }
    });
  };

  const release = () => {
    setHolding(false);
    cancelAnimation(progress);
    progress.value = withTiming(0, { duration: 180 });
  };

  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.value }] }));

  return (
    <Pressable
      onPressIn={begin}
      onPressOut={release}
      accessibilityRole="button"
      accessibilityLabel="Emergency SOS"
      accessibilityHint="Hold for two seconds to alert your emergency contacts with your location"
      accessibilityActions={[{ name: 'activate', label: 'Send SOS' }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'activate' && fire()}
      style={s.shell}
    >
      <View style={StyleSheet.absoluteFill}>
        <Animated.View style={[s.fill, fillStyle]} />
      </View>
      <View style={s.badge}>
        <Text style={s.badgeText}>SOS</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text maxFontSizeMultiplier={1.4} style={s.label}>
          {holding ? 'Keep holding' : 'Hold for SOS'}
        </Text>
        <Text maxFontSizeMultiplier={1.4} style={s.sub}>
          {holding ? 'Let go to stop' : 'Texts your location to your contacts'}
        </Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  shell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 76,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: color.danger,
    backgroundColor: color.dangerDim,
    paddingHorizontal: space.lg,
    overflow: 'hidden',
  },
  fill: { ...StyleSheet.absoluteFill, backgroundColor: color.danger, transformOrigin: 'left' },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: color.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: font.numeral, fontSize: 14, color: color.onDanger, letterSpacing: 0.5 },
  label: { fontFamily: font.headBold, fontSize: size.lead, color: color.onDanger },
  sub: { fontFamily: font.body, fontSize: size.small, color: color.onDangerSoft, marginTop: 1 },
});
