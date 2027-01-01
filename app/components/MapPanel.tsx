import { Feather } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { HAS_MAPS_KEY, IS_EXPO_GO } from '@/lib/env';
import type { Fix } from '@/lib/alerts';
import { color, font, icon, radius, size, space, tabular, touch } from '@/theme/tokens';
import { Illustration } from './EmptyState';
import { Bone, SkeletonGroup } from './Skeleton';
import { Txt } from './Txt';

// A native map with no Google key crashes the installed app, so it only
// renders in Expo Go (which has its own key) or when a key was built in.
export const MAPS_OK = IS_EXPO_GO || HAS_MAPS_KEY;

// Muted night style so the map sits under the speed, not over it.
export const NIGHT = [
  { elementType: 'geometry', stylers: [{ color: '#15171a' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#7f868f' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#15171a' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2a2e34' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#4a5320' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0e1a22' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

type Props = {
  fix: Fix;
  riding: boolean;
  height?: number;
  /** Pinned to the top half of the screen, edge to edge. */
  big?: boolean;
  onToggleBig: () => void;
  speedKmh: number;
  speedLimit: number;
};

export function MapPanel({ fix, riding, height = 190, big = false, onToggleBig, speedKmh, speedLimit }: Props) {
  // Riding but no GPS fix yet: the map is on its way.
  if (!fix && riding) {
    return (
      <SkeletonGroup label="Finding your position" style={[s.box, { height }]}>
        <Bone w="100%" h="100%" r={0} />
        <View style={s.overlay}>
          <Txt variant="caption" style={{ color: color.text2 }}>
            Finding GPS…
          </Txt>
        </View>
      </SkeletonGroup>
    );
  }
  if (!fix) {
    return (
      <View style={[s.box, s.empty, { height }]}>
        <Illustration art="map" size={64} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="label">Map appears when you ride</Txt>
          <Txt variant="small">Your live position is also what goes into an SOS text.</Txt>
        </View>
      </View>
    );
  }
  if (!MAPS_OK) {
    return (
      <View style={[s.box, s.empty, { height: Math.min(height, 120) }]}>
        <View style={s.pin}>
          <Feather name="map-pin" size={20} color={color.onVolt} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="label" style={tabular}>
            {fix.lat.toFixed(5)}, {fix.lng.toFixed(5)}
          </Txt>
          <Txt variant="caption">Add a Google Maps key to see the map in the installed app.</Txt>
        </View>
      </View>
    );
  }
  return (
    <LiveMap
      fix={fix}
      riding={riding}
      height={height}
      big={big}
      onToggleBig={onToggleBig}
      speedKmh={speedKmh}
      speedLimit={speedLimit}
    />
  );
}

type LiveProps = Omit<Props, 'fix' | 'height' | 'big'> & { fix: NonNullable<Fix>; height: number; big: boolean };

function LiveMap({ fix, riding, height, big, onToggleBig, speedKmh, speedLimit }: LiveProps) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Maps = require('react-native-maps') as typeof import('react-native-maps');
  const MapView = Maps.default;
  const ref = useRef<import('react-native-maps').default>(null);

  // Dragging the map stops it following the rider until they recentre.
  const [following, setFollowing] = useState(true);

  useEffect(() => {
    if (!following) return;
    ref.current?.animateCamera({ center: { latitude: fix.lat, longitude: fix.lng } }, { duration: 600 });
  }, [fix.lat, fix.lng, following]);

  const recentre = () => {
    setFollowing(true);
    ref.current?.animateCamera({ center: { latitude: fix.lat, longitude: fix.lng }, zoom: 16 }, { duration: 400 });
  };
  const over = speedKmh > speedLimit;

  return (
    <View style={[s.box, big && s.boxBig, { height }]}>
      <MapView
        ref={ref}
        accessibilityLabel="Map of your current position"
        provider={Maps.PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        customMapStyle={NIGHT}
        initialRegion={{ latitude: fix.lat, longitude: fix.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
        showsUserLocation
        showsMyLocationButton={false}
        toolbarEnabled={false}
        pitchEnabled={false}
        // The small map sits in a scrolling page, so a swipe there scrolls the page.
        scrollEnabled={big}
        onPanDrag={() => setFollowing(false)}
      />
      <View style={s.overlay} pointerEvents="none">
        <View style={[s.liveDot, !riding && { backgroundColor: color.text3 }]} />
        <Txt variant="caption" style={{ color: color.text }}>
          {riding ? 'Live' : 'Last position'}
        </Txt>
      </View>
      {big ? (
        <View
          style={[s.speed, over && { backgroundColor: color.dangerDeep }]}
          pointerEvents="none"
          accessible
          accessibilityLabel={`${Math.round(speedKmh)} kilometres per hour`}
        >
          <Txt style={[s.speedValue, tabular]}>{Math.round(speedKmh)}</Txt>
          <Txt variant="caption" style={{ color: color.text }}>
            km/h
          </Txt>
        </View>
      ) : null}
      <View style={s.controls} pointerEvents="box-none">
        <MapButton icon={big ? 'minimize-2' : 'maximize-2'} label={big ? 'Make map smaller' : 'Make map bigger'} onPress={onToggleBig} />
        <MapButton icon="crosshair" label="Centre map on me" onPress={recentre} active={!following} />
      </View>
    </View>
  );
}

function MapButton({
  icon: name,
  label,
  onPress,
  active,
}: {
  icon: 'maximize-2' | 'minimize-2' | 'crosshair';
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.mapBtn, active && s.mapBtnActive, pressed && { opacity: 0.7 }]}
    >
      <Feather name={name} size={icon.md} color={active ? color.onVolt : color.text} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: color.surface },
  boxBig: { borderRadius: 0, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  controls: { position: 'absolute', top: space.md, right: space.md, gap: space.sm },
  mapBtn: {
    width: touch.min,
    height: touch.min,
    borderRadius: touch.min / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.raised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.lineStrong,
  },
  mapBtnActive: { backgroundColor: color.volt, borderColor: color.volt },
  speed: {
    position: 'absolute',
    top: space.xxxl,
    left: space.md,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.md,
    backgroundColor: 'rgba(12,13,15,0.8)',
  },
  speedValue: { fontFamily: font.numeral, fontSize: size.hero, color: color.text },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingHorizontal: space.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  overlay: {
    position: 'absolute',
    top: space.md,
    left: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(12,13,15,0.8)',
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: color.volt },
  pin: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.volt, alignItems: 'center', justifyContent: 'center' },
});
