import { Feather } from '@expo/vector-icons';
import { usePathname, useRouter, type Href } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useProfile } from '@/data/ProfileProvider';
import { useDevice } from '@/device/DeviceProvider';
import { useSafety } from '@/safety/SafetyProvider';
import { useAuth } from '@/hooks/useAuth';
import { color, font, icon, motion, radius, size, space, touch } from '@/theme/tokens';
import { Mark } from './Brand';
import { formatPlate } from './NumberPlate';
import { Txt } from './Txt';

type MenuValue = { open: () => void; close: () => void };
const MenuContext = createContext<MenuValue>({ open: () => {}, close: () => {} });
export const useMenu = () => useContext(MenuContext);

type Item = { label: string; href: Href; icon: keyof typeof Feather.glyphMap; match: (p: string) => boolean };

const RIDE: Item[] = [
  { label: 'Ride', href: '/', icon: 'navigation', match: (p) => p === '/' },
  { label: 'Saved trips', href: '/trips' as Href, icon: 'clock', match: (p) => p.startsWith('/trips') },
  { label: 'Emergency contacts', href: '/contacts', icon: 'users', match: (p) => p.startsWith('/contacts') },
  { label: 'Community', href: '/community' as Href, icon: 'map', match: (p) => p.startsWith('/community') },
  { label: 'Sentrics assistant', href: '/sentrics', icon: 'mic', match: (p) => p.startsWith('/sentrics') },
];
const SETUP: Item[] = [
  { label: 'Profile and bike', href: '/profile' as Href, icon: 'user', match: (p) => p.startsWith('/profile') },
  { label: 'Helmet', href: '/helmet' as Href, icon: 'bluetooth', match: (p) => p.startsWith('/helmet') },
  { label: 'Safety settings', href: '/settings' as Href, icon: 'sliders', match: (p) => p.startsWith('/settings') },
];

/** Holds the drawer above every screen. Opened from the hamburger in each header. */
export function MenuProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const progress = useSharedValue(0);
  const reduce = useReducedMotion();

  const open = useCallback(() => {
    setMounted(true);
    progress.value = withTiming(1, { duration: reduce ? 0 : motion.slow, easing: Easing.out(Easing.cubic) });
  }, [progress, reduce]);

  const close = useCallback(() => {
    // Exit is quicker than entry.
    progress.value = withTiming(0, { duration: reduce ? 0 : motion.base, easing: Easing.in(Easing.cubic) }, (done) => {
      if (done) scheduleOnRN(setMounted, false);
    });
  }, [progress, reduce]);

  useEffect(() => {
    if (!mounted) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [mounted, close]);

  const value = useMemo(() => ({ open, close }), [open, close]);

  return (
    <MenuContext.Provider value={value}>
      {children}
      {mounted ? <Drawer progress={progress} onClose={close} /> : null}
    </MenuContext.Provider>
  );
}

function Drawer({ progress, onClose }: { progress: SharedValue<number>; onClose: () => void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const { rider, bike } = useProfile();
  const device = useDevice();
  const { signOut, session } = useAuth();
  const safety = useSafety();
  const panelW = Math.min(340, width * 0.84);

  const scrim = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panel = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(progress.value, [0, 1], [-panelW, 0]) }],
  }));

  const go = (href: Href) => {
    onClose();
    // Let the drawer start closing before the screen changes, so the two motions don't fight.
    setTimeout(() => router.navigate(href), 90);
  };

  const initials =
    rider.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || '?';
  const linked = device.status === 'connected';

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim }, scrim]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close menu" />
      </Animated.View>

      <Animated.View style={[s.panel, { width: panelW, paddingTop: insets.top + space.md, paddingBottom: insets.bottom }, panel]}>
        <View style={s.top}>
          <View style={s.brand}>
            <Mark size={26} cut={color.surface} />
            <Txt style={s.word}>Sentrics</Txt>
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close menu" style={s.close} hitSlop={6}>
            <Feather name="x" size={icon.lg} color={color.text2} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: space.lg }} showsVerticalScrollIndicator={false}>
          <Pressable
            onPress={() => go('/profile' as Href)}
            accessibilityRole="button"
            accessibilityLabel={`${rider.name || 'Your profile'}. Opens profile and bike.`}
            style={({ pressed }) => [s.rider, pressed && { backgroundColor: color.pressed }]}
          >
            <View style={s.avatar}>
              <Txt style={s.avatarText}>{initials}</Txt>
            </View>
            <View style={{ flex: 1 }}>
              <Txt variant="label" numberOfLines={1}>
                {rider.name || 'Add your name'}
              </Txt>
              <Txt variant="caption" numberOfLines={1}>
                {formatPlate(bike.plate) || session?.user.email || 'No bike added'}
              </Txt>
            </View>
            <View style={[s.dot, { backgroundColor: linked ? color.volt : color.text3 }]} />
          </Pressable>

          <Group title="Ride" items={RIDE} pathname={pathname} onGo={go} />
          <Group title="Setup" items={SETUP} pathname={pathname} onGo={go} />
        </ScrollView>

        <View style={s.footer}>
          <Pressable
            onPress={() => {
              onClose();
              // Ends and saves a ride first: a trip belongs to whoever is signed in.
              safety.stopRide();
              void signOut();
            }}
            accessibilityRole="button"
            style={({ pressed }) => [s.item, pressed && { backgroundColor: color.pressed }]}
          >
            <Feather name="log-out" size={icon.md} color={color.text2} />
            <Txt variant="label" style={{ color: color.text2, flex: 1 }}>
              Sign out
            </Txt>
          </Pressable>
          <Txt variant="caption" style={{ paddingHorizontal: space.lg, paddingTop: space.xs }}>
            Sentrics 1.0
          </Txt>
        </View>
      </Animated.View>
    </View>
  );
}

function Group({ title, items, pathname, onGo }: { title: string; items: Item[]; pathname: string; onGo: (h: Href) => void }) {
  return (
    <View style={{ marginTop: space.xl }}>
      <Txt variant="caption" style={s.groupTitle}>
        {title}
      </Txt>
      {items.map((it) => {
        const on = it.match(pathname);
        return (
          <Pressable
            key={it.label}
            onPress={() => onGo(it.href)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [s.item, on && s.itemOn, pressed && !on && { backgroundColor: color.pressed }]}
          >
            <Feather name={it.icon} size={icon.md} color={on ? color.onVolt : color.text2} />
            <Txt variant="label" style={{ flex: 1, color: on ? color.onVolt : color.text }}>
              {it.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: color.surface,
    borderTopRightRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    paddingHorizontal: space.md,
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.sm },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  word: { fontFamily: font.headBold, fontSize: size.lead, color: color.text, letterSpacing: -0.2 },
  close: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  rider: {
    marginTop: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.raised,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.volt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: font.headBold, fontSize: size.body, color: color.onVolt },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: space.xs },
  groupTitle: { paddingHorizontal: space.lg, marginBottom: space.xs },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: touch.min + 4,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
  },
  itemOn: { backgroundColor: color.volt },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line, paddingTop: space.sm, paddingBottom: space.md },
});
