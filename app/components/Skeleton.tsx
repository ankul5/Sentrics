import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { color, radius, space } from '@/theme/tokens';

// One shared pulse per group, so every bone in a skeleton breathes in step.
const PulseContext = createContext<SharedValue<number> | null>(null);

/** Wraps skeleton bones. Announces "Loading" once instead of reading every bone. */
export function SkeletonGroup({ children, style, label = 'Loading' }: { children: ReactNode; style?: StyleProp<ViewStyle>; label?: string }) {
  const reduce = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    pulse.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [reduce, pulse]);
  return (
    <PulseContext.Provider value={pulse}>
      <View style={style} accessible accessibilityLabel={label} accessibilityRole="progressbar">
        {children}
      </View>
    </PulseContext.Provider>
  );
}

export function Bone({
  w = '100%',
  h = 14,
  r = radius.sm,
  style,
}: {
  w?: DimensionValue;
  h?: DimensionValue;
  r?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const pulse = useContext(PulseContext);
  const anim = useAnimatedStyle(() => ({ opacity: 0.55 + (pulse ? pulse.value : 0) * 0.45 }));
  return <Animated.View style={[{ width: w, height: h, borderRadius: r, backgroundColor: color.raised }, anim, style]} />;
}

/** Skeleton for a list row: avatar, two lines of text, trailing action. */
export function RowSkeleton() {
  return (
    <View style={s.row}>
      <Bone w={44} h={44} r={22} />
      <View style={{ flex: 1, gap: space.sm }}>
        <Bone w="55%" h={15} />
        <Bone w="35%" h={12} />
      </View>
      <Bone w={32} h={32} r={16} />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
});
