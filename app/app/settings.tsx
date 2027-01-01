import { Feather } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/components/Button';
import { Divider, Section } from '@/components/Card';
import { Reveal, Screen } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import { useCommunity } from '@/data/CommunityProvider';
import { useProfile } from '@/data/ProfileProvider';
import { useAuth } from '@/hooks/useAuth';
import { CAN_AUTO_SMS } from '@/lib/alerts';
import { Native } from '@/lib/native';
import { useSafety } from '@/safety/SafetyProvider';
import { color, font, icon, radius, size, space, tabular } from '@/theme/tokens';

export default function SettingsScreen() {
  const { session, signOut } = useAuth();
  const p = useProfile();
  const safety = useSafety();
  const community = useCommunity();
  const router = useRouter();
  const limit = p.settings.speedLimit;
  const setLimit = (v: number) => void p.saveSettings({ ...p.settings, speedLimit: Math.min(120, Math.max(30, v)) });

  return (
    <Screen back title="Safety settings">
      <Reveal i={0}>
        <Section title="Speed">
          <View style={s.line}>
            <View style={{ flex: 1 }}>
              <Txt variant="label">Speed limit</Txt>
              <Txt variant="small">Sentrics warns you above this whenever your helmet is linked or a ride is on.</Txt>
            </View>
            <Stepper value={limit} onChange={setLimit} />
          </View>
          <Divider />
          <Toggle
            label="Tell contacts if I keep speeding"
            note="After 30 s over the limit or 3 warnings. At most once every 10 minutes."
            value={p.settings.overspeedSms}
            onChange={(v) => void p.saveSettings({ ...p.settings, overspeedSms: v })}
          />
        </Section>
      </Reveal>

      <Reveal i={1}>
        <Section title="Crash">
          <Toggle
            label="Crash detection"
            note="Works whenever your helmet is linked, ride or not. A hard fall while moving starts a 15 s alarm before anyone is messaged."
            value={p.settings.crashDetection}
            onChange={(v) => void p.saveSettings({ ...p.settings, crashDetection: v })}
          />
        </Section>
      </Reveal>

      <Reveal i={2}>
        <Section title="Emergency texts">
          <View style={s.line}>
            <Feather name={CAN_AUTO_SMS ? 'check-circle' : 'info'} size={icon.md} color={CAN_AUTO_SMS ? color.volt : color.warn} />
            <Txt variant="small" style={{ flex: 1 }}>
              {CAN_AUTO_SMS
                ? 'Texts go out automatically from your SIM. Keep some balance or an SMS pack active.'
                : 'In Expo Go, Messages opens with the text filled in and you tap send. The installed app sends by itself.'}
            </Txt>
          </View>
          {Native?.runInBackground ? (
            <Button label="Check permissions" variant="secondary" icon="shield" onPress={() => router.push('/permissions' as Href)} />
          ) : null}
        </Section>
      </Reveal>

      <Reveal i={3}>
        <Section title="Account">
          <View style={s.line}>
            <Feather name="mail" size={icon.md} color={color.text3} />
            <Txt variant="body" style={{ flex: 1 }} numberOfLines={1}>
              {session?.user.email}
            </Txt>
          </View>
          <Button label="Sign out" variant="secondary" icon="log-out" onPress={() => {
              // Ends and saves a ride first: a trip belongs to whoever is signed in.
              safety.stopRide();
              // Take the live position offline while still allowed to, but never hang on a bad connection.
              const wait = new Promise<void>((done) => setTimeout(done, 3_000));
              void Promise.race([Promise.all([safety.share.stop(), community.setVisible(false)]), wait]).then(signOut);
            }} />
        </Section>
      </Reveal>

      {p.syncError ? <Txt variant="caption">{p.syncError}</Txt> : null}
    </Screen>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <View style={s.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel="Lower limit by 5" onPress={() => onChange(value - 5)} style={({ pressed }) => [s.step, pressed && { backgroundColor: color.pressed }]}>
        <Feather name="minus" size={icon.md} color={color.text} />
      </Pressable>
      <View style={{ alignItems: 'center', minWidth: 56 }}>
        <Txt style={[s.stepValue, tabular]} accessibilityLabel={`${value} kilometres per hour`} accessibilityLiveRegion="polite">
          {value}
        </Txt>
        <Txt variant="caption" style={{ fontSize: size.micro, marginTop: -2 }}>
          km/h
        </Txt>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Raise limit by 5" onPress={() => onChange(value + 5)} style={({ pressed }) => [s.step, pressed && { backgroundColor: color.pressed }]}>
        <Feather name="plus" size={icon.md} color={color.text} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  step: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center' },
  stepValue: { fontFamily: font.numeral, fontSize: size.title + 2, color: color.text, lineHeight: size.title + 6 },
});
