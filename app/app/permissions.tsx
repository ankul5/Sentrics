import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, PermissionsAndroid, Platform, Pressable, StyleSheet, View, type Permission } from 'react-native';
import { Button } from '@/components/Button';
import { Card, Divider } from '@/components/Card';
import { Reveal, Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { Native } from '@/lib/native';
import { PERMISSIONS_SEEN_KEY } from '@/lib/permissions-seen';
import { color, icon, radius, space, touch } from '@/theme/tokens';

const P = PermissionsAndroid.PERMISSIONS;
const api = Number(Platform.Version);

type Item = { id: string; title: string; why: string; icon: keyof typeof Feather.glyphMap } & (
  | { ask: Permission[] }
  | { check: () => boolean; open: () => void }
);

const ITEMS: Item[] = [
  { id: 'location', title: 'Location', why: 'Speed, map, and your position in an SOS text.', icon: 'map-pin', ask: [P.ACCESS_FINE_LOCATION, P.ACCESS_COARSE_LOCATION] },
  { id: 'sms', title: 'SMS', why: 'Texts your emergency contacts by itself.', icon: 'message-square', ask: [P.SEND_SMS] },
  { id: 'phone', title: 'Phone', why: 'Calls your first contact after an SOS or crash.', icon: 'phone', ask: [P.CALL_PHONE, P.READ_PHONE_STATE] },
  ...(api >= 33
    ? [{ id: 'notifications', title: 'Notifications', why: 'Shows your ride and helmet, and an SOS countdown you can cancel.', icon: 'bell', ask: [P.POST_NOTIFICATIONS] } as Item]
    : []),
  ...(api >= 31
    ? [{ id: 'nearby', title: 'Nearby devices', why: 'Connects to your helmet over Bluetooth.', icon: 'bluetooth', ask: [P.BLUETOOTH_SCAN, P.BLUETOOTH_CONNECT] } as Item]
    : []),
  { id: 'mic', title: 'Microphone', why: 'Lets you talk to Sentrics, with the phone locked too.', icon: 'mic', ask: [P.RECORD_AUDIO] },
  { id: 'contacts', title: 'Contacts', why: 'Finds people when you say “call Ankul”.', icon: 'users', ask: [P.READ_CONTACTS] },
  {
    id: 'top',
    title: 'Appear on top',
    why: 'Opens the SOS countdown over the lock screen or another app.',
    icon: 'layers',
    check: () => Native?.canAppearOnTop?.() ?? true,
    open: () => void Native?.askAppearOnTop?.(),
  },
  {
    id: 'battery',
    title: 'Run in the background',
    why: 'Stops the phone from putting Sentrics to sleep in your pocket.',
    icon: 'battery-charging',
    check: () => Native?.isBatteryUnrestricted?.() ?? true,
    open: () => void Native?.askBatteryUnrestricted?.(),
  },
];

export default function PermissionsScreen() {
  const router = useRouter();
  const [allowed, setAllowed] = useState<Record<string, boolean>>({});
  // Android stops showing its prompt after a refusal; only its settings page works then.
  const [refused, setRefused] = useState<Record<string, boolean>>({});

  const refresh = useCallback(async () => {
    const entries = await Promise.all(
      ITEMS.map(async (it) => {
        if (!('ask' in it)) return [it.id, it.check()] as const;
        const has = await Promise.all(it.ask.map((p) => PermissionsAndroid.check(p)));
        // Approximate location alone is not enough for an SOS, so all must be granted.
        return [it.id, has.every(Boolean)] as const;
      }),
    );
    setAllowed(Object.fromEntries(entries));
  }, []);

  useEffect(() => {
    void AsyncStorage.setItem(PERMISSIONS_SEEN_KEY, '1');
    void refresh();
    // Back from a Settings page: show what changed.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void refresh());
    return () => sub.remove();
  }, [refresh]);

  const request = async (items: Item[]) => {
    const wanted = items.flatMap((it) => ('ask' in it ? it.ask : []));
    const res = (await PermissionsAndroid.requestMultiple(wanted)) as Record<string, string>;
    const no = items.filter((it) => 'ask' in it && it.ask.some((p) => res[p] === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN));
    setRefused((r) => ({ ...r, ...Object.fromEntries(no.map((it) => [it.id, true])) }));
    await refresh();
  };

  const allow = (it: Item) => {
    if (!('ask' in it)) it.open();
    else if (refused[it.id]) void Linking.openSettings();
    else void request([it]);
  };

  const missing = ITEMS.filter((it) => !allowed[it.id]);
  const promptable = missing.filter((it) => 'ask' in it && !refused[it.id]);
  const special = missing.find((it) => !('ask' in it));
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const next = promptable.length
    ? { label: 'Allow all', run: () => void request(promptable) }
    : special
      ? { label: `Turn on ${special.title.toLowerCase()}`, run: () => allow(special) }
      : { label: 'Done', run: leave };

  return (
    <Screen
      back
      title="Permissions"
      footer={
        <View style={{ gap: space.sm }}>
          <Button large label={next.label} onPress={next.run} />
          {next.label !== 'Done' ? <Button label="Not now" variant="ghost" onPress={leave} /> : null}
        </View>
      }
    >
      <Reveal i={0} style={{ gap: space.xs }}>
        <Txt variant="title">Let Sentrics help in an emergency</Txt>
        <Txt variant="small">Android asks about each one. You can change them later in Settings.</Txt>
      </Reveal>
      <Reveal i={1}>
        <Card style={{ gap: space.md }}>
          {ITEMS.map((it, i) => {
            const on = !!allowed[it.id];
            return (
              <View key={it.id} style={{ gap: space.md }}>
                {i ? <Divider /> : null}
                <View style={s.row}>
                  <View style={[s.badge, on && { backgroundColor: color.voltDim }]}>
                    <Feather name={it.icon} size={icon.md} color={on ? color.volt : color.text2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt variant="label">{it.title}</Txt>
                    <Txt variant="small">{it.why}</Txt>
                  </View>
                  {on ? (
                    <Feather name="check" size={icon.lg} color={color.volt} accessibilityLabel="Allowed" />
                  ) : (
                    <Pressable
                      onPress={() => allow(it)}
                      accessibilityRole="button"
                      accessibilityLabel={`Allow ${it.title}`}
                      style={({ pressed }) => [s.allow, pressed && { opacity: 0.7 }]}
                    >
                      <Txt variant="label" style={{ color: color.onVolt }}>
                        {refused[it.id] ? 'Settings' : 'Allow'}
                      </Txt>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
        </Card>
      </Reveal>
      {refused.sms && !allowed.sms ? (
        <Txt variant="small" style={{ color: color.warn }}>
          Is SMS greyed out? On the App info page tap ⋮ at the top right, then Allow restricted settings, and try again.
        </Txt>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  badge: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center' },
  allow: {
    minHeight: touch.min,
    minWidth: 76,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: color.volt,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
