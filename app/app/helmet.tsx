import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/components/Button';
import { Card, Divider, Section } from '@/components/Card';
import { confirm } from '@/components/Confirm';
import { EmptyState } from '@/components/EmptyState';
import { Field } from '@/components/Field';
import { StatusDot } from '@/components/HelmetStatus';
import { Reveal, Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { useDevice } from '@/device/DeviceProvider';
import { color, font, icon, radius, size, space, tabular, touch } from '@/theme/tokens';

const statusText = {
  off: 'Not linked',
  scanning: 'Looking for your helmet',
  connecting: 'Linking',
  connected: 'Linked',
} as const;

export default function HelmetScreen() {
  const device = useDevice();
  const { status, telemetry, mode } = device;
  const linked = status === 'connected';
  const busy = status === 'scanning' || status === 'connecting';
  const hot = (telemetry?.tempC ?? 0) >= 60;

  return (
    <Screen back title="Helmet">
      <Reveal i={0}>
        {mode === 'helmet' && !device.paired ? (
          <PairForm />
        ) : linked && telemetry ? (
          <Card style={{ gap: space.lg }}>
            <View style={s.head}>
              <StatusDot state="on" />
              <Txt variant="label" style={{ flex: 1 }}>
                {statusText[status]}
                {mode === 'simulator' ? ' · simulator' : ''}
              </Txt>
            </View>
            <View style={s.readings}>
              <Reading label="Battery" value={`${telemetry.battery}`} unit="%" alert={telemetry.battery < 20} />
              {telemetry.tempC != null ? (
                <>
                  <View style={s.vr} />
                  <Reading label="Unit temperature" value={`${Math.round(telemetry.tempC)}`} unit="°C" alert={hot} />
                </>
              ) : null}
            </View>
            <Button label="Unlink" variant="secondary" icon="link-2" onPress={device.disconnect} />
          </Card>
        ) : (
          <Card>
            <EmptyState
              compact
              art="helmet"
              title={busy ? statusText[status] : 'Helmet not linked'}
              body={
                busy
                  ? 'Keep the helmet switched on and close to your phone.'
                  : 'Switch the helmet on, then link it. Bluetooth must be on.'
              }
            />
            <Button label={busy ? 'Linking…' : 'Link helmet'} icon="bluetooth" busy={busy} onPress={device.connect} />
          </Card>
        )}
      </Reveal>

      {device.error ? (
        <Txt variant="small" style={{ color: color.danger }}>
          {device.error}
        </Txt>
      ) : null}

      <Reveal i={1}>
        <Section title="Connection" note={!device.canUseHelmet ? 'The real helmet links over Bluetooth, which needs the installed app.' : undefined}>
          <View style={s.segment} accessibilityRole="radiogroup">
            {(['simulator', 'helmet'] as const).map((m) => {
              const on = mode === m;
              const off = m === 'helmet' && !device.canUseHelmet;
              return (
                <Pressable
                  key={m}
                  disabled={off}
                  onPress={() => device.setMode(m)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, disabled: off }}
                  style={[s.segmentItem, on && s.segmentOn, off && { opacity: 0.4 }]}
                >
                  <Feather name={m === 'simulator' ? 'cpu' : 'bluetooth'} size={icon.sm} color={on ? color.onVolt : color.text2} />
                  <Txt style={[s.segmentText, on && { color: color.onVolt }]}>{m === 'simulator' ? 'Simulator' : 'Real helmet'}</Txt>
                </Pressable>
              );
            })}
          </View>
          <Divider />
          <View style={s.line}>
            <Feather name="hash" size={icon.md - 2} color={color.text3} />
            <View style={{ flex: 1 }}>
              <Txt variant="caption">Device ID</Txt>
              <Txt variant="body" style={tabular}>
                {device.deviceId ?? 'None linked to this account'}
              </Txt>
            </View>
          </View>
          {device.deviceId && mode === 'helmet' ? (
            <Button
              label="Forget this helmet"
              variant="ghost"
              icon="trash-2"
              onPress={() =>
                confirm({
                  title: 'Forget this helmet?',
                  body: 'Another phone will be able to link it after this.',
                  action: 'Forget',
                  onYes: () => void device.forget(),
                })
              }
            />
          ) : null}
        </Section>
      </Reveal>

      <Reveal i={2}>
        <Section title="On the helmet">
          <Tip icon="alert-octagon" title="SOS button" body="Hold to alert your contacts. Works with the phone locked while the helmet is linked." />
          <Tip icon="x-circle" title="Cancel button" body="Stops a countdown. Double-press to talk to Sentrics." />
          <Tip icon="volume-2" title="Buzzer" body="Sounds for 15 s after a crash before anyone is messaged." />
        </Section>
      </Reveal>
    </Screen>
  );
}

/** First link: the ID and pairing code from the sticker inside the helmet. */
function PairForm() {
  const device = useDevice();
  const [id, setId] = useState('SX-');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setProblem(await device.pair(id, code));
    setBusy(false);
  };

  return (
    <Card style={{ gap: space.lg }}>
      <EmptyState compact art="helmet" title="Link your helmet" body="Type the helmet ID and pairing code from the sticker inside the helmet. Only your account can use it after this." />
      <Field
        label="Helmet ID"
        value={id}
        onChangeText={setId}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="SX-0001"
      />
      <Field
        label="Pairing code"
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase())}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={32}
        placeholder="8 letters and numbers"
        hint="Linking the first time needs the internet. After that it works offline."
        error={problem}
        onSubmitEditing={submit}
      />
      <Button large label="Link helmet" icon="bluetooth" busy={busy} disabled={id.length < 4 || code.length < 6} onPress={submit} />
    </Card>
  );
}

function Reading({ label, value, unit, alert }: { label: string; value: string; unit: string; alert?: boolean }) {
  return (
    <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${label} ${value}${unit}`}>
      <Txt variant="caption">{label}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
        <Txt style={[s.value, tabular, alert && { color: color.danger }]}>{value}</Txt>
        <Txt variant="small">{unit}</Txt>
      </View>
    </View>
  );
}

function Tip({ icon: name, title, body }: { icon: keyof typeof Feather.glyphMap; title: string; body: string }) {
  return (
    <View style={s.line}>
      <View style={s.tipIcon}>
        <Feather name={name} size={icon.sm + 2} color={color.text2} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="label">{title}</Txt>
        <Txt variant="small">{body}</Txt>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  readings: { flexDirection: 'row', gap: space.lg },
  vr: { width: StyleSheet.hairlineWidth, backgroundColor: color.line },
  value: { fontFamily: font.numeral, fontSize: size.h1 + 4, color: color.text },
  segment: { flexDirection: 'row', backgroundColor: color.bg, borderRadius: radius.pill, padding: 4, gap: 4 },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    gap: space.sm,
    minHeight: touch.min - 4,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOn: { backgroundColor: color.volt },
  segmentText: { fontFamily: font.bodySemi, fontSize: size.small, color: color.text },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tipIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center' },
});
