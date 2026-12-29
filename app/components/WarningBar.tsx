import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { color, font, icon, radius, space } from '@/theme/tokens';
import { Txt } from './Txt';

/** Amber road-sign notice for overspeed and overheat. */
export function WarningBar({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <Animated.View
      entering={FadeInUp.duration(260)}
      exiting={FadeOutUp.duration(160)}
      style={s.bar}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
    >
      <Feather name="alert-triangle" size={icon.lg - 2} color={color.onWarn} />
      <Txt variant="body" style={s.text}>
        {text}
      </Txt>
      <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Dismiss warning" style={s.close}>
        <Feather name="x" size={icon.md} color={color.onWarn} />
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.warn,
    borderRadius: radius.md,
    paddingLeft: space.lg,
    paddingVertical: space.xs,
  },
  text: { flex: 1, color: color.onWarn, fontFamily: font.bodySemi },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
