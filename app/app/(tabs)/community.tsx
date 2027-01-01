import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { MAPS_OK, NIGHT } from '@/components/MapPanel';
import { useMenu } from '@/components/Menu';
import { Bone, SkeletonGroup } from '@/components/Skeleton';
import { Txt } from '@/components/Txt';
import { useCommunity, type NearbyRider } from '@/data/CommunityProvider';
import { BIKES } from '@/lib/bikers';
import { useLivePosition, type LivePosition } from '@/lib/useLivePosition';
import { useSafety } from '@/safety/SafetyProvider';
import { color, font, icon, motion, radius, size, space, tabular, touch } from '@/theme/tokens';

const MOST = 50;
const CARD = 148;
const GAP = space.sm;
/** The bikes are drawn from above, so the middle of the picture is the position. */
const MIDDLE = { x: 0.5, y: 0.5 };
/** Beyond this the phone is guessing the street, so the map shows how far off it may be. */
const ROUGH_M = 25;

type Placed = NearbyRider & { key: string; at: { latitude: number; longitude: number } };

/** Riders in the same area get the same rounded position: fan them out so each one shows. */
function place(riders: NearbyRider[]): Placed[] {
  const seen = new Map<string, number>();
  return riders.map((r) => {
    const cell = `${r.lat},${r.lng}`;
    const n = seen.get(cell) ?? 0;
    seen.set(cell, n + 1);
    const turn = n * 2.4;
    const out = n ? 0.0006 * Math.sqrt(n) : 0;
    return {
      ...r,
      key: `${cell},${n}`,
      at: { latitude: r.lat + Math.cos(turn) * out, longitude: r.lng + Math.sin(turn) * out },
    };
  });
}

export default function CommunityScreen() {
  const community = useCommunity();
  const { visible, riders, problem, setVisible, watch } = community;
  const safety = useSafety();
  const menu = useMenu();
  const insets = useSafeAreaInsets();
  const [refusal, setRefusal] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [tray, setTray] = useState(0);
  const [recentre, setRecentre] = useState(0);
  useFocusEffect(watch);

  // This rider's own exact position. It stays on the phone: others only ever get the rounded one.
  const { at: me, approximate } = useLivePosition([safety.fix, community.me], visible);
  const placed = visible && riders ? place(riders) : [];
  const flip = (on: boolean) => {
    setPicked(null);
    void setVisible(on).then(setRefusal);
  };
  const message =
    refusal ??
    (visible ? problem : null) ??
    (approximate ? 'Your location is approximate. Turn on “Use precise location” for Sentrics in phone settings.' : null);

  return (
    <View style={s.screen}>
      {MAPS_OK && me ? (
        <RiderMap
          me={me}
          hidden={!visible}
          riders={placed}
          picked={picked}
          onPick={setPicked}
          recentre={recentre}
          padding={{ top: insets.top + 64, right: 0, bottom: tray, left: 0 }}
        />
      ) : (
        // No position yet, so there is no map to open.
        <View style={[s.waiting, { paddingBottom: tray }]}>
          <Image source={BIKES.me} style={s.waitingBiker} />
          {visible ? <Txt variant="small">Finding your position…</Txt> : null}
        </View>
      )}

      <View style={[s.top, { top: insets.top + space.sm }]} pointerEvents="box-none">
        <View style={s.topRow} pointerEvents="box-none">
          <RoundButton icon="menu" label="Open menu" onPress={menu.open} />
          <Pressable
            onPress={() => flip(!visible)}
            accessibilityRole="switch"
            accessibilityState={{ checked: visible }}
            accessibilityLabel="Show my location"
            style={({ pressed }) => [s.floating, s.switch, pressed && { backgroundColor: color.pressed }]}
          >
            <Txt variant="label" style={{ fontSize: size.small }}>
              Show my location
            </Txt>
            <Switch
              value={visible}
              onValueChange={flip}
              importantForAccessibility="no"
              trackColor={{ false: color.lineStrong, true: color.volt }}
              thumbColor={visible ? color.onVolt : color.text2}
            />
          </Pressable>
        </View>
        {message ? (
          <View style={[s.floating, s.message]} accessibilityRole="alert">
            <Feather name="alert-circle" size={icon.sm} color={color.warn} />
            <Txt variant="small" style={{ flex: 1, color: color.text }}>
              {message}
            </Txt>
          </View>
        ) : null}
      </View>

      <View style={s.bottom} pointerEvents="box-none" onLayout={(e) => setTray(e.nativeEvent.layout.height)}>
        {MAPS_OK && me ? (
          <View style={s.locate} pointerEvents="box-none">
            <RoundButton
              icon="crosshair"
              label="Show me and the nearest riders"
              onPress={() => {
                setPicked(null);
                setRecentre((n) => n + 1);
              }}
            />
          </View>
        ) : null}
        {!visible ? (
          <Animated.View entering={FadeInDown.duration(motion.slow)} exiting={FadeOutDown.duration(motion.fast)} style={[s.floating, s.sheet]}>
            <View style={{ gap: space.xs }}>
              <Txt variant="title">You’re hidden</Txt>
              <Txt variant="small">
                Show your location to see riders near you. They see a bike in your area, about 250 m off. Never your name,
                number or bike.
              </Txt>
            </View>
            <Button large label="Show my location" icon="eye" onPress={() => flip(true)} />
          </Animated.View>
        ) : riders && !placed.length ? (
          <Animated.View entering={FadeInDown.duration(motion.slow)} style={[s.floating, s.sheet]}>
            <View style={{ gap: space.xs }}>
              <Txt variant="title">No riders within 10 km</Txt>
              <Txt variant="small">They appear here when they show their location. Others can see you now.</Txt>
            </View>
          </Animated.View>
        ) : riders ? (
          <RiderTray riders={placed} picked={picked} onPick={setPicked} />
        ) : !problem ? (
          <SkeletonGroup label="Looking for riders" style={s.loading}>
            <Bone w={CARD} h={96} r={radius.lg} />
            <Bone w={CARD} h={96} r={radius.lg} />
            <Bone w={CARD} h={96} r={radius.lg} />
          </SkeletonGroup>
        ) : null}
      </View>
    </View>
  );
}

function RoundButton({ icon: name, label, onPress }: { icon: 'menu' | 'crosshair'; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.floating, s.round, pressed && { backgroundColor: color.pressed }]}
    >
      <Feather name={name} size={icon.md + 2} color={color.text} />
    </Pressable>
  );
}

const picture = (r: NearbyRider) => (r.riding ? BIKES.rider : BIKES.parked);

/** Nearest first. Swipe through them; tap one to fly there. */
function RiderTray({ riders, picked, onPick }: { riders: Placed[]; picked: string | null; onPick: (key: string) => void }) {
  const list = useRef<ComponentRef<typeof FlatList<Placed>>>(null);
  const index = riders.findIndex((r) => r.key === picked);
  useEffect(() => {
    if (index >= 0) list.current?.scrollToIndex({ index, viewPosition: 0.5 });
  }, [index]);

  return (
    <Animated.View entering={FadeInDown.duration(motion.slow)} style={{ gap: space.sm }}>
      <View style={[s.floating, s.count]}>
        <Txt variant="label" style={{ fontSize: size.small }} accessibilityRole="header">
          {riders.length}
          {riders.length === MOST ? '+' : ''} {riders.length === 1 ? 'rider' : 'riders'} within 10 km
        </Txt>
      </View>
      <FlatList
        ref={list}
        horizontal
        data={riders}
        keyExtractor={(r) => r.key}
        extraData={picked}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.cards}
        getItemLayout={(_d, i) => ({ length: CARD + GAP, offset: space.md + (CARD + GAP) * i, index: i })}
        renderItem={({ item: r }) => {
          const on = r.key === picked;
          const close = r.km < 0.5;
          const state = r.riding ? 'Riding' : 'Stopped';
          return (
            <Pressable
              onPress={() => onPick(r.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${close ? 'Under half a kilometre' : `About ${r.km.toFixed(1)} kilometres`} away. ${state}.${r.helmet ? ' Helmet connected.' : ''}`}
              accessibilityHint="Shows this rider on the map"
              style={({ pressed }) => [s.floating, s.card, on && s.cardOn, pressed && { backgroundColor: color.pressed }]}
            >
              <Image source={picture(r)} style={[s.face, { transform: [{ rotate: `${r.heading}deg` }] }]} />
              <View style={{ flex: 1 }}>
                <Txt style={[s.km, tabular]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                  {close ? '<0.5' : r.km.toFixed(1)} km
                </Txt>
                <Txt variant="caption" style={{ color: r.riding ? color.volt : color.text2 }} maxFontSizeMultiplier={1.2}>
                  {state}
                </Txt>
              </View>
            </Pressable>
          );
        }}
      />
    </Animated.View>
  );
}

type MapProps = {
  me: LivePosition;
  hidden: boolean;
  riders: Placed[];
  picked: string | null;
  onPick: (key: string) => void;
  recentre: number;
  padding: { top: number; right: number; bottom: number; left: number };
};

function RiderMap({ me, hidden, riders, picked, onPick, recentre, padding }: MapProps) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Maps = require('react-native-maps') as typeof import('react-native-maps');
  const MapView = Maps.default;
  const ref = useRef<import('react-native-maps').default>(null);
  const { width } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  const here = { latitude: me.lat, longitude: me.lng };
  const start = useRef({ center: here, pitch: 0, heading: 0, zoom: 16.5, altitude: 0 }).current;
  /** Keeps the rider in the middle until they drag the map or pick someone. */
  const following = useRef(true);

  // Me in the middle, zoomed out just enough for the nearest few riders.
  const showAll = () => {
    following.current = true;
    const far = riders.length ? riders[Math.min(riders.length, 5) - 1].km : 0;
    const metresAcross = far * 2600;
    const zoom = Math.log2((156_543 * Math.cos((me.lat * Math.PI) / 180) * width) / metresAcross);
    ref.current?.animateCamera({ center: here, heading: 0, zoom: Math.min(16.5, Math.max(10.5, zoom)) }, { duration: 700 });
  };

  // Once when the first riders arrive, then only on request, so a dragged map stays put.
  const framed = useRef(false);
  useEffect(() => {
    if (hidden) framed.current = false;
    if (!ready || framed.current || !riders.length) return;
    framed.current = true;
    showAll();
  });
  useEffect(() => {
    if (recentre) showAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recentre]);

  useEffect(() => {
    if (ready && following.current) ref.current?.animateCamera({ center: { latitude: me.lat, longitude: me.lng } }, { duration: 600 });
  }, [ready, me.lat, me.lng]);

  const target = riders.find((r) => r.key === picked);
  const { latitude, longitude } = target?.at ?? {};
  useEffect(() => {
    if (latitude == null || longitude == null) return;
    following.current = false;
    ref.current?.animateCamera({ center: { latitude, longitude }, zoom: 15.5 }, { duration: 700 });
  }, [latitude, longitude]);

  return (
    <MapView
      ref={ref}
      accessibilityLabel={hidden ? 'Map of your area' : `Map with ${riders.length} ${riders.length === 1 ? 'rider' : 'riders'} near you`}
      provider={Maps.PROVIDER_GOOGLE}
      style={StyleSheet.absoluteFill}
      customMapStyle={NIGHT}
      initialCamera={start}
      mapPadding={padding}
      onMapReady={() => setReady(true)}
      onPanDrag={() => {
        following.current = false;
      }}
      pitchEnabled={false}
      showsBuildings={false}
      showsCompass={false}
      showsMyLocationButton={false}
      toolbarEnabled={false}
    >
      {target ? (
        <Maps.Circle center={target.at} radius={250} fillColor="rgba(212,245,60,0.16)" strokeColor="rgba(212,245,60,0.55)" strokeWidth={1.5} />
      ) : null}
      {me.accuracy > ROUGH_M ? (
        <Maps.Circle center={here} radius={me.accuracy} fillColor="rgba(238,241,244,0.10)" strokeColor="rgba(238,241,244,0.35)" strokeWidth={1} />
      ) : null}
      {riders.map((r) => (
        <Maps.Marker
          key={r.key}
          coordinate={r.at}
          image={picture(r)}
          rotation={r.heading}
          anchor={MIDDLE}
          flat
          zIndex={r.key === picked ? 3 : 1}
          onPress={() => onPick(r.key)}
          accessibilityLabel={r.riding ? 'Rider, riding' : 'Rider, stopped'}
        />
      ))}
      <Maps.Marker
        coordinate={here}
        image={BIKES.me}
        rotation={me.heading}
        anchor={MIDDLE}
        flat
        opacity={hidden ? 0.45 : 1}
        zIndex={2}
        tappable={false}
        accessibilityLabel="You"
      />
    </MapView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface, overflow: 'hidden' },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  waitingBiker: { width: 56, height: 56 },
  // Everything that sits on the map shares one surface.
  floating: { backgroundColor: 'rgba(12,13,15,0.92)', borderWidth: StyleSheet.hairlineWidth, borderColor: color.lineStrong },
  top: { position: 'absolute', left: space.md, right: space.md, gap: space.sm },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  round: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  switch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: touch.min,
    paddingLeft: space.lg,
    paddingRight: space.sm,
    borderRadius: radius.pill,
  },
  message: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: space.md, gap: space.sm },
  locate: { alignItems: 'flex-end', paddingHorizontal: space.md },
  sheet: { marginHorizontal: space.md, padding: space.lg, gap: space.lg, borderRadius: radius.lg },
  count: { alignSelf: 'flex-start', marginLeft: space.md, paddingHorizontal: space.md, paddingVertical: space.sm - 2, borderRadius: radius.pill },
  cards: { paddingHorizontal: space.md, gap: GAP },
  card: { width: CARD, minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingRight: space.sm, borderRadius: radius.lg },
  cardOn: { borderWidth: 1.5, borderColor: color.volt },
  face: { width: 56, height: 56 },
  km: { fontFamily: font.headBold, fontSize: size.body, color: color.text },
  loading: { flexDirection: 'row', gap: GAP, paddingHorizontal: space.md },
});
