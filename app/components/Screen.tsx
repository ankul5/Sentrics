import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, icon, layoutFor, motion, space, touch } from '@/theme/tokens';
import { useMenu } from './Menu';
import { Txt } from './Txt';

type Props = {
  title?: string;
  /** Replaces the title area, e.g. the brand on the Ride screen. */
  titleSlot?: ReactNode;
  right?: ReactNode;
  /** Detail screens show a back arrow instead of the menu. */
  back?: boolean;
  /** Inside the tab bar, the bar already clears the system navigation buttons. */
  inTabs?: boolean;
  footer?: ReactNode;
  /** Full-width area fixed under the header; the body scrolls below it. */
  top?: ReactNode;
  children: ReactNode;
};

/** Header + responsive body shared by every screen. */
export function Screen({ title, titleSlot, right, back, inTabs, footer, top, children }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { gutter, max } = layoutFor(width);
  const bottom = inTabs ? 0 : insets.bottom;

  // The body changes when the fixed area opens or closes, so start from its top.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const hasTop = !!top;
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [hasTop]);

  return (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <Header title={title} titleSlot={titleSlot} right={right} back={back} gutter={gutter} />
      {top}
      <ScrollView
        ref={scroll}
        contentContainerStyle={[
          s.body,
          top ? { paddingTop: space.lg } : null,
          { paddingHorizontal: gutter, maxWidth: max + gutter * 2, paddingBottom: space.xxl + (footer ? 0 : bottom) },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View style={[s.footer, { paddingBottom: bottom + space.md, paddingHorizontal: gutter }]}>
          <View style={{ width: '100%', maxWidth: max, alignSelf: 'center' }}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
}

export function Header({
  title,
  titleSlot,
  right,
  back,
  gutter,
}: {
  title?: string;
  titleSlot?: ReactNode;
  right?: ReactNode;
  back?: boolean;
  gutter: number;
}) {
  const router = useRouter();
  const menu = useMenu();
  return (
    <View style={[s.header, { paddingLeft: gutter - 10, paddingRight: gutter }]}>
      {back ? (
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [s.iconBtn, pressed && s.iconBtnPressed]}
        >
          <Feather name="arrow-left" size={icon.lg} color={color.text} />
        </Pressable>
      ) : (
        <MenuButton onPress={menu.open} />
      )}
      <View style={{ flex: 1 }}>
        {titleSlot ?? (
          <Txt variant="title" numberOfLines={1} accessibilityRole="header">
            {title}
          </Txt>
        )}
      </View>
      {right}
    </View>
  );
}

/** Hamburger drawn as three bars, the middle one shorter. */
function MenuButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Open menu"
      style={({ pressed }) => [s.iconBtn, pressed && s.iconBtnPressed]}
    >
      <View style={s.burger}>
        <View style={[s.bar, { width: 20 }]} />
        <View style={[s.bar, { width: 13 }]} />
        <View style={[s.bar, { width: 20 }]} />
      </View>
    </Pressable>
  );
}

/** Staggered entrance for screen sections. */
export function Reveal({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.duration(motion.slow).delay(i * motion.stagger).withInitialValues({ transform: [{ translateY: 12 }] })} style={style}>
      {children}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 60 },
  iconBtn: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  iconBtnPressed: { backgroundColor: color.pressed },
  burger: { gap: 5, alignItems: 'flex-start', width: 20 },
  bar: { height: 2, borderRadius: 1, backgroundColor: color.text },
  body: { width: '100%', alignSelf: 'center', paddingTop: space.sm, gap: space.xl },
  footer: { paddingTop: space.md, backgroundColor: color.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
});
