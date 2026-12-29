import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { Tabs } from 'expo-router';
import { useEffect, type ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, font, icon, motion, size, space } from '@/theme/tokens';

type BarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICONS: Record<string, keyof typeof Feather.glyphMap> = {
  index: 'navigation',
  contacts: 'users',
  sentrics: 'mic',
};

/**
 * Bottom bar that pads itself by the system navigation inset, so it sits
 * above Android's back / home / recents buttons instead of under them.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]} accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const focused = index === state.index;
        const label = typeof options.title === 'string' ? options.title : route.name;
        const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            void Haptics.selectionAsync();
            navigateToTab(route.key);
          }
        };
        return (
          <Tab
            key={route.key}
            label={label}
            icon={ICONS[route.name] ?? 'circle'}
            focused={focused}
            onPress={onPress}
            badge={options.tabBarBadge != null}
          />
        );
      })}
    </View>
  );
}

function Tab({
  label,
  icon: name,
  focused,
  onPress,
  badge,
}: {
  label: string;
  icon: keyof typeof Feather.glyphMap;
  focused: boolean;
  onPress: () => void;
  badge: boolean;
}) {
  const on = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    on.value = focused ? withSpring(1, motion.spring) : withTiming(0, { duration: motion.fast });
  }, [focused, on]);
  const pill = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scaleX: 0.6 + on.value * 0.4 }] }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      style={s.tab}
      android_ripple={{ color: color.pressed, borderless: true, radius: 40 }}
    >
      <View style={s.iconWrap}>
        <Animated.View style={[s.pill, pill]} />
        <Feather name={name} size={icon.md + 2} color={focused ? color.onVolt : color.text3} />
        {badge ? <View style={s.badge} /> : null}
      </View>
      <Animated.Text maxFontSizeMultiplier={1.3} style={[s.label, { color: focused ? color.text : color.text3 }]}>
        {label}
      </Animated.Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: color.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line,
    paddingTop: space.sm,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xs, minHeight: 56 },
  iconWrap: { width: 64, height: 32, alignItems: 'center', justifyContent: 'center' },
  pill: { ...StyleSheet.absoluteFill, borderRadius: 16, backgroundColor: color.volt },
  badge: { position: 'absolute', top: 4, right: 18, width: 8, height: 8, borderRadius: 4, backgroundColor: color.danger },
  label: { fontFamily: font.bodySemi, fontSize: size.micro },
});
