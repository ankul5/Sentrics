import { Feather } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useDevice } from '@/device/DeviceProvider';
import { color, radius, space, tabular } from '@/theme/tokens';
import { Txt } from './Txt';

/** Compact helmet state for the Ride header. Unlinked: tap to link. Linked: tap for details. */
export function HelmetChip() {
  const router = useRouter();
  const { status, telemetry, connect, mode, paired } = useDevice();
  const needsPairing = mode === 'helmet' && !paired;
  const linked = status === 'connected';
  const busy = status === 'scanning' || status === 'connecting';
  const low = (telemetry?.battery ?? 100) < 20;

  return (
    <Pressable
      onPress={() => (linked || busy || needsPairing ? router.navigate('/helmet' as Href) : connect())}
      accessibilityRole="button"
      accessibilityLabel={
        linked ? `Helmet linked, battery ${telemetry?.battery ?? 0} percent` : busy ? 'Linking helmet' : 'Helmet not linked. Link helmet'
      }
      style={({ pressed }) => [s.chip, linked && s.chipOn, pressed && { opacity: 0.75 }]}
      hitSlop={4}
    >
      <StatusDot state={linked ? 'on' : busy ? 'busy' : 'off'} />
      {linked && telemetry ? (
        <View style={s.row}>
          <Feather name="battery" size={14} color={low ? color.danger : color.text2} />
          <Txt variant="caption" style={[{ color: low ? color.danger : color.text }, tabular]}>
            {telemetry.battery}%
          </Txt>
        </View>
      ) : (
        <Txt variant="caption" style={{ color: color.text }}>
          {busy ? 'Linking' : 'Link helmet'}
        </Txt>
      )}
    </Pressable>
  );
}

/** Pulses while searching; steady when linked; grey when off. */
export function StatusDot({ state }: { state: 'on' | 'busy' | 'off' }) {
  const reduce = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = state === 'busy' && !reduce ? withRepeat(withTiming(0.3, { duration: 650 }), -1, true) : withTiming(1);
  }, [state, reduce, pulse]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Animated.View
      style={[s.dot, { backgroundColor: state === 'on' ? color.volt : state === 'busy' ? color.warn : color.text3 }, style]}
    />
  );
}

const s = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: color.raised,
  },
  chipOn: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
