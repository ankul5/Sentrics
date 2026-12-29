import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Card } from '@/components/Card';
import { confirm } from '@/components/Confirm';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { Bone, SkeletonGroup } from '@/components/Skeleton';
import { Txt } from '@/components/Txt';
import { useTrips, type Trip } from '@/data/TripsProvider';
import { color, font, icon, motion, radius, size, space, tabular, touch } from '@/theme/tokens';

const time = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

function day(ms: number) {
  const d = new Date(ms);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function duration(ms: number) {
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return `${Math.max(0, Math.floor(ms / 1000))} s`;
  return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
}

export default function TripsScreen() {
  const { trips, ready, waiting, removeTrip } = useTrips();
  const total = trips.reduce((km, t) => km + t.distanceKm, 0);
  const bestLean = Math.max(0, ...trips.map((t) => t.maxLeanDeg ?? 0));

  const confirmRemove = (t: Trip) =>
    confirm({
      title: 'Delete this trip?',
      body: `${day(t.startedAt)}, ${time(t.startedAt)}. This can't be undone.`,
      action: 'Delete',
      onYes: () => removeTrip(t.id),
    });

  return (
    <Screen back title="Saved trips">
      {!ready ? (
        <SkeletonGroup label="Loading trips" style={{ gap: space.md }}>
          <Bone h={124} r={radius.lg} />
          <Bone h={124} r={radius.lg} />
          <Bone h={124} r={radius.lg} />
        </SkeletonGroup>
      ) : trips.length === 0 ? (
        <EmptyState art="map" title="No trips yet" body="Tap Start ride, then End ride when you arrive. The trip is saved here." />
      ) : (
        <View style={{ gap: space.md }}>
          <Txt variant="small" style={tabular}>
            {trips.length} {trips.length === 1 ? 'trip' : 'trips'}, {total.toFixed(1)} km in total
            {bestLean ? `, best lean ${bestLean}°` : ''}
          </Txt>
          {trips.map((t, i) => (
            <Animated.View
              key={t.id}
              entering={FadeInDown.duration(motion.base).delay(Math.min(i, 6) * motion.stagger)}
              exiting={FadeOut.duration(motion.fast)}
              layout={LinearTransition.duration(motion.base)}
            >
              <TripCard trip={t} onRemove={() => confirmRemove(t)} />
            </Animated.View>
          ))}
        </View>
      )}
      {waiting ? <Txt variant="caption">Saved on this phone. Some changes will sync when you are online.</Txt> : null}
    </Screen>
  );
}

function TripCard({ trip, onRemove }: { trip: Trip; onRemove: () => void }) {
  const ms = Math.max(0, trip.endedAt - trip.startedAt);
  const average = ms > 0 ? trip.distanceKm / (ms / 3_600_000) : 0;
  return (
    <Card style={s.card}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Txt variant="label">{day(trip.startedAt)}</Txt>
          <Txt variant="caption" style={tabular}>
            {time(trip.startedAt)} to {time(trip.endedAt)}
          </Txt>
        </View>
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`Delete trip from ${day(trip.startedAt)}, ${time(trip.startedAt)}`}
          style={({ pressed }) => [s.remove, pressed && { backgroundColor: color.pressed }]}
        >
          <Feather name="trash-2" size={icon.md - 2} color={color.text3} />
        </Pressable>
      </View>
      <View style={s.stats}>
        <Stat label="Distance" value={`${trip.distanceKm.toFixed(1)} km`} />
        <Stat label="Time" value={duration(ms)} />
        <Stat label="Average" value={`${Math.round(average)} km/h`} />
        <Stat label="Top speed" value={`${Math.round(trip.maxKmh)} km/h`} />
        <Stat label="Max lean (estimate)" value={trip.maxLeanDeg != null ? `${trip.maxLeanDeg}°` : 'No corners'} />
        <Stat label="Max helmet tilt" value={trip.helmetTiltDeg != null ? `${trip.helmetTiltDeg}°` : 'No helmet'} />
      </View>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat} accessible accessibilityLabel={`${label} ${value}`}>
      <Txt variant="caption">{label}</Txt>
      <Txt style={[s.value, tabular]}>{value}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  card: { gap: space.md, paddingTop: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  remove: {
    width: touch.min,
    height: touch.min,
    borderRadius: touch.min / 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -space.md,
  },
  stats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md },
  stat: { width: '50%', gap: 2 },
  value: { fontFamily: font.headBold, fontSize: size.lead, color: color.text },
});
