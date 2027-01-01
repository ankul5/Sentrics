import { Feather } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Mark } from '@/components/Brand';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { HelmetChip } from '@/components/HelmetStatus';
import { HoldToSOS } from '@/components/HoldToSOS';
import { MapPanel } from '@/components/MapPanel';
import { NumberPlate, NumberPlateSkeleton } from '@/components/NumberPlate';
import { Reveal, Screen } from '@/components/Screen';
import { SpeedGauge } from '@/components/SpeedGauge';
import { TurnCard } from '@/components/TurnCard';
import { Txt } from '@/components/Txt';
import { WarningBar } from '@/components/WarningBar';
import { useProfile } from '@/data/ProfileProvider';
import { useTrips } from '@/data/TripsProvider';
import { useDevice } from '@/device/DeviceProvider';
import { CAN_HANDS_FREE } from '@/lib/hear';
import { useSafety } from '@/safety/SafetyProvider';
import { color, font, layoutFor, motion, radius, size, space, tabular } from '@/theme/tokens';

function KeepAwake() {
  useKeepAwake();
  return null;
}

export default function RideScreen() {
  const router = useRouter();
  const safety = useSafety();
  const profile = useProfile();
  const device = useDevice();
  const { trips } = useTrips();
  const { width, height } = useWindowDimensions();
  const { gutter, max, wide } = layoutFor(width);
  const { ride } = safety;
  const [mapBig, setMapBig] = useState(false);
  const bigMap = mapBig && !!safety.fix;

  // Two columns on tablets and in landscape; one column on phones.
  const column = wide ? Math.min(width - gutter * 2, max * 2) / 2 - space.xl : Math.min(width - gutter * 2, max);
  const gauge = Math.min(column, 340);

  const map = (
    <MapPanel
      fix={safety.fix}
      riding={safety.tracking}
      height={bigMap ? Math.round(height / 2) : wide ? 240 : 180}
      big={bigMap}
      onToggleBig={() => setMapBig(!mapBig)}
      speedKmh={safety.speedKmh}
      speedLimit={profile.settings.speedLimit}
    />
  );

  const rideButton = (
    <Button
      large
      label={ride.active ? 'End ride' : 'Start ride'}
      icon={ride.active ? 'square' : 'play'}
      variant={ride.active ? 'secondary' : 'primary'}
      onPress={ride.active ? safety.stopRide : safety.startRide}
    />
  );

  // Always here between rides, so saved trips are never more than one tap away.
  const tripsLink = ride.active ? null : (
    <Pressable
      onPress={() => router.navigate('/trips' as Href)}
      accessibilityRole="button"
      style={({ pressed }) => [s.saved, pressed && { backgroundColor: color.pressed }]}
    >
      <Feather name={ride.startedAt ? 'check' : 'clock'} size={18} color={color.volt} />
      <Txt variant="label" style={{ flex: 1 }}>
        {ride.startedAt ? 'Trip saved. View trips' : 'Saved trips'}
      </Txt>
      {trips.length ? <Txt variant="caption" style={tabular}>{trips.length}</Txt> : null}
      <Feather name="chevron-right" size={18} color={color.text2} />
    </Pressable>
  );

  const cluster = (
    <>
      <Reveal i={0}>
        <SpeedGauge kmh={safety.speedKmh} limit={profile.settings.speedLimit} riding={safety.tracking} size={gauge} />
      </Reveal>
      <Reveal i={1}>
        <RideStats />
      </Reveal>
      <Reveal i={2} style={{ gap: space.md }}>
        <ProtectionRow />
        {rideButton}
        {ride.active ? <ShareRow /> : tripsLink}
      </Reveal>
    </>
  );

  const details = (
    <>
      <Reveal i={3}>
        {map}
      </Reveal>
      <Reveal i={4}>
        {profile.ready ? (
          <NumberPlate
            plate={profile.bike.plate}
            rider={profile.rider.name}
            blood={profile.rider.bloodGroup}
            model={profile.bike.model}
            onPress={() => router.navigate('/profile' as Href)}
          />
        ) : (
          <NumberPlateSkeleton />
        )}
      </Reveal>
      <Reveal i={5}>
        <HoldToSOS onTrigger={safety.triggerSos} />
      </Reveal>
      {device.mode === 'simulator' ? (
        <Reveal i={6}>
          <TestTools />
        </Reveal>
      ) : null}
    </>
  );

  return (
    <Screen
      inTabs
      titleSlot={
        <View style={s.brand}>
          <Mark size={24} />
          <Txt style={s.word}>Sentrics</Txt>
        </View>
      }
      right={<HelmetChip />}
      top={bigMap ? map : undefined}
    >
      {ride.active ? <KeepAwake /> : null}

      <TurnCard />
      {safety.warning ? <WarningBar text={safety.warning} onDismiss={safety.dismissWarning} /> : null}
      {device.error ? <Notice text={device.error} /> : null}
      {safety.locationError ? <Notice text={safety.locationError} /> : null}
      {profile.ready && profile.contacts.length === 0 ? (
        <Pressable
          onPress={() => router.navigate('/contacts')}
          accessibilityRole="button"
          style={({ pressed }) => [s.setup, pressed && { backgroundColor: color.pressed }]}
        >
          <View style={s.setupDot} />
          <Txt variant="small" style={{ flex: 1, color: color.text }}>
            Add an emergency contact so SOS has someone to reach.
          </Txt>
          <Feather name="chevron-right" size={18} color={color.text2} />
        </Pressable>
      ) : null}

      {bigMap ? (
        // The map shows the speed, so the gauge makes way and SOS stays in reach.
        <View style={{ gap: space.lg }}>
          <ProtectionRow />
          {rideButton}
          {ride.active ? <ShareRow /> : tripsLink}
          <HoldToSOS onTrigger={safety.triggerSos} />
          <RideStats />
          {device.mode === 'simulator' ? <TestTools /> : null}
        </View>
      ) : wide ? (
        <View style={s.columns}>
          <View style={[s.col, { gap: space.xl }]}>{cluster}</View>
          <View style={[s.col, { gap: space.lg }]}>{details}</View>
        </View>
      ) : (
        <>
          <View style={{ gap: space.xl }}>{cluster}</View>
          <View style={{ gap: space.lg }}>{details}</View>
        </>
      )}
    </Screen>
  );
}

/** What the linked helmet is watching for. A ride is only needed to save the trip. */
function ProtectionRow() {
  const { protection, ride, pauseProtection, resumeProtection } = useSafety();
  const { settings } = useProfile();
  if (ride.active || protection === 'off' || protection === 'blocked') return null;
  const paused = protection === 'paused';
  const watching = settings.crashDetection ? 'Crash and speed alerts are on' : 'Speed alerts are on';
  return (
    <View style={s.row}>
      <Feather name={paused ? 'pause-circle' : 'shield'} size={18} color={paused ? color.warn : color.volt} />
      <View style={{ flex: 1 }}>
        <Txt variant="label">{paused ? 'Crash and speed alerts are off' : watching}</Txt>
        <Txt variant="caption">
          {paused ? 'Back on when you stop. SOS still works.' : 'No ride needed. Start one to save the trip.'}
        </Txt>
      </View>
      <RowButton label={paused ? 'Turn on' : 'Not riding'} onPress={paused ? resumeProtection : pauseProtection} />
    </View>
  );
}

/** A private link that shows this ride on a map, until the ride ends. */
function ShareRow() {
  const { share } = useSafety();
  const { rider } = useProfile();
  const [problem, setProblem] = useState<string | null>(null);

  const send = async () => {
    setProblem(null);
    try {
      const url = share.url ?? (await share.start());
      await Share.share({ message: `${rider.name || 'A Sentrics rider'} is sharing their ride with you: ${url}` });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Sharing didn’t open. Try again.');
    }
  };

  const note = !share.available
    ? 'The tracking page isn’t online yet.'
    : (problem ??
      (share.behind
        ? 'No internet. They see your last position.'
        : share.url
          ? 'Anyone with the link can follow until the ride ends.'
          : 'Let family follow this ride on a map.'));

  return (
    <View style={s.row}>
      <Feather name="radio" size={18} color={share.url ? color.volt : color.text2} />
      <View style={{ flex: 1 }}>
        <Txt variant="label">{share.url ? 'Sharing live location' : 'Live location'}</Txt>
        <Txt variant="caption" style={problem ? { color: color.warn } : undefined}>
          {note}
        </Txt>
      </View>
      {share.url ? <RowButton label="Stop" onPress={() => void share.stop()} /> : null}
      {share.available ? <RowButton label={share.busy ? 'Starting' : share.url ? 'Send' : 'Share'} disabled={share.busy} onPress={() => void send()} /> : null}
    </View>
  );
}

function RowButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [s.rowButton, pressed && { backgroundColor: color.pressed }, disabled && { opacity: 0.45 }]}
    >
      <Txt variant="label" style={{ fontSize: size.small }}>
        {label}
      </Txt>
    </Pressable>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <View style={s.notice} accessibilityRole="alert">
      <Feather name="alert-circle" size={18} color={color.danger} />
      <Txt variant="small" style={{ flex: 1, color: color.text }}>
        {text}
      </Txt>
    </View>
  );
}

/** Time, distance and top speed. Shows dashes until a ride starts. */
function RideStats() {
  const { ride } = useSafety();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!ride.active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ride.active]);

  const started = !!ride.startedAt;
  const secs = started ? Math.max(0, Math.floor((now - (ride.startedAt ?? now)) / 1000)) : 0;
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const time = h ? `${h}:${String(m).padStart(2, '0')}` : `${m}:${String(secs % 60).padStart(2, '0')}`;

  return (
    <Animated.View layout={LinearTransition.duration(motion.base)} style={s.stats}>
      <Stat label="Time" value={started ? time : '–'} unit={h ? 'h' : 'min'} live={ride.active} />
      <View style={s.statDivider} />
      <Stat label="Distance" value={started ? ride.distanceKm.toFixed(1) : '–'} unit="km" />
      <View style={s.statDivider} />
      <Stat label="Top speed" value={started ? String(Math.round(ride.maxKmh)) : '–'} unit="km/h" />
    </Animated.View>
  );
}

function Stat({ label, value, unit, live }: { label: string; value: string; unit: string; live?: boolean }) {
  return (
    <View style={s.stat} accessible accessibilityLabel={`${label} ${value} ${unit}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {live ? <Animated.View entering={FadeIn} exiting={FadeOut} style={s.rec} /> : null}
        <Txt variant="caption">{label}</Txt>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <Txt style={[s.statValue, tabular]}>{value}</Txt>
        {value !== '–' ? <Txt variant="caption">{unit}</Txt> : null}
      </View>
    </View>
  );
}

/** Lets every flow be tried before the helmet exists. Collapsed by default. */
function TestTools() {
  const safety = useSafety();
  const device = useDevice();
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState(false);
  const [lockTest, setLockTest] = useState(false);
  const [voiceTest, setVoiceTest] = useState(false);
  const speeds = [0, 35, 75];

  return (
    <Card style={{ padding: 0 }}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={s.toolsHead}
      >
        <Feather name="tool" size={18} color={color.text2} />
        <View style={{ flex: 1 }}>
          <Txt variant="label">Test without the helmet</Txt>
          <Txt variant="caption">Simulated helmet buttons, crash and speed</Txt>
        </View>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={20} color={color.text2} />
      </Pressable>

      {open ? (
        <Animated.View entering={FadeIn.duration(motion.base)} style={s.toolsBody}>
          <View style={s.chipRow}>
            <Txt variant="caption" style={{ color: color.text2, marginRight: space.xs }}>
              Speed
            </Txt>
            {speeds.map((v) => {
              const on = (safety.simSpeed ?? -1) === v;
              return (
                <Pressable
                  key={v}
                  onPress={() => safety.setSimSpeed(on ? null : v)}
                  accessibilityRole="button"
                  accessibilityLabel={`Pretend ${v} kilometres per hour`}
                  accessibilityState={{ selected: on }}
                  style={[s.chip, on && s.chipOn]}
                >
                  <Txt variant="label" style={[{ color: on ? color.onVolt : color.text, fontSize: size.small }, tabular]}>
                    {v}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
          <View style={s.chipRow}>
            <Txt variant="caption" style={{ color: color.text2, marginRight: space.xs }}>
              Lean
            </Txt>
            {[0, 20, 35].map((v) => {
              const on = safety.simLean === v;
              return (
                <Pressable
                  key={v}
                  onPress={() => safety.setSimLean(on ? null : v)}
                  accessibilityRole="button"
                  accessibilityLabel={`Pretend ${v} degrees of lean`}
                  accessibilityState={{ selected: on }}
                  style={[s.chip, on && s.chipOn]}
                >
                  <Txt variant="label" style={[{ color: on ? color.onVolt : color.text, fontSize: size.small }, tabular]}>
                    {v}°
                  </Txt>
                </Pressable>
              );
            })}
          </View>
          <View style={s.grid}>
            <Button label="Helmet SOS" variant="secondary" icon="alert-octagon" style={s.half} onPress={() => device.simulate({ type: 'sos' })} />
            <Button label="Crash" variant="secondary" icon="zap" style={s.half} onPress={safety.simulateCrash} />
            <Button label="Cancel" variant="secondary" icon="x-circle" style={s.half} onPress={() => device.simulate({ type: 'cancel' })} />
            <Button
              label={hot ? 'Cool down' : 'Overheat'}
              variant="secondary"
              icon="thermometer"
              style={s.half}
              onPress={() => {
                device.simulateHeat(!hot);
                setHot(!hot);
              }}
            />
          </View>
          <Button
            label={lockTest ? 'Lock your phone now' : 'Helmet SOS in 10 seconds'}
            variant="secondary"
            icon="lock"
            disabled={lockTest || device.status !== 'connected'}
            onPress={() => {
              setLockTest(true);
              setTimeout(() => {
                setLockTest(false);
                device.simulate({ type: 'sos' });
              }, 10_000);
            }}
          />
          <Txt variant="caption">
            To test with the phone locked: link the helmet, tap this, then lock the phone. It sends real texts and makes a real call.
          </Txt>
          {CAN_HANDS_FREE ? (
            <>
              <Button
                label={voiceTest ? 'Lock your phone now' : 'Sentrics listens in 10 seconds'}
                variant="secondary"
                icon="mic"
                disabled={voiceTest || device.status !== 'connected'}
                onPress={() => {
                  setVoiceTest(true);
                  setTimeout(() => {
                    setVoiceTest(false);
                    device.simulate({ type: 'assistant' });
                  }, 10_000);
                }}
              />
              <Txt variant="caption">
                Tap this, lock the phone and wait for the beep. Then say “what’s my speed”. The Sentrics tab shows what it heard and which mic it
                used.
              </Txt>
            </>
          ) : null}
          <Txt variant="caption">A crash only counts while moving, so Crash pretends 42 km/h first. For speed warnings, link the helmet and pick a speed.</Txt>
        </Animated.View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.xs },
  word: { fontFamily: font.headBold, fontSize: size.lead + 2, color: color.text, letterSpacing: -0.3 },
  columns: { flexDirection: 'row', gap: space.xxl, alignItems: 'flex-start' },
  col: { flex: 1 },
  setup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  saved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingVertical: space.sm,
    paddingLeft: space.lg,
    paddingRight: space.sm,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  rowButton: {
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.raised,
  },
  setupDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.danger },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: color.dangerDim,
  },
  stats: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    paddingVertical: space.md,
  },
  stat: { flex: 1, paddingHorizontal: space.lg, gap: 2 },
  statDivider: { width: StyleSheet.hairlineWidth, backgroundColor: color.line },
  statValue: { fontFamily: font.headBold, fontSize: size.title, color: color.text },
  rec: { width: 6, height: 6, borderRadius: 3, backgroundColor: color.danger },
  toolsHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, minHeight: 64 },
  toolsBody: { paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.md },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  chip: {
    minWidth: 56,
    minHeight: 44,
    borderRadius: radius.pill,
    backgroundColor: color.raised,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  chipOn: { backgroundColor: color.volt },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  half: { flexBasis: '47%', flexGrow: 1 },
});
