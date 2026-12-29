import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, font, radius, size, space } from '@/theme/tokens';
import { Bone, SkeletonGroup } from './Skeleton';

type Props = { plate: string; rider: string; blood: string; model: string; onPress?: () => void };

/** The rider/bike card, drawn as an Indian HSRP number plate. */
export function NumberPlate({ plate, rider, blood, model, onPress }: Props) {
  const reg = formatPlate(plate);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [s.plate, pressed && { opacity: 0.85 }]}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`Bike ${reg || 'not set'}. Rider ${rider || 'not set'}${blood ? `, blood group ${blood}` : ''}.`}
      accessibilityHint={onPress ? 'Edit rider and bike' : undefined}
    >
      <View style={s.strip}>
        <View style={s.chakra} />
        <Text style={s.ind}>IND</Text>
      </View>
      <View style={s.body}>
        <Text style={[s.reg, !reg && s.regEmpty]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>
          {reg || 'Add your bike'}
        </Text>
        <View style={s.metaRow}>
          <Text style={s.meta} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {[rider, model].filter(Boolean).join(' · ') || 'Rider details go in every SOS text'}
          </Text>
          {blood ? <Text style={s.blood}>{blood}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

export function NumberPlateSkeleton() {
  return (
    <SkeletonGroup style={[s.plate, { backgroundColor: color.surface, borderColor: color.line }]} label="Loading bike">
      <View style={[s.strip, { backgroundColor: color.raised }]} />
      <View style={[s.body, { gap: space.sm }]}>
        <Bone w="70%" h={30} />
        <Bone w="45%" h={12} />
      </View>
    </SkeletonGroup>
  );
}

/** "mh01ab1234" → "MH 01 AB 1234" */
export function formatPlate(raw: string) {
  const p = raw.replace(/[^a-z0-9]/gi, '').toUpperCase();
  const m = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/.exec(p);
  return m ? [m[1], m[2], m[3], m[4]].filter(Boolean).join(' ') : p;
}

const s = StyleSheet.create({
  plate: {
    flexDirection: 'row',
    backgroundColor: color.plate,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: color.plateInk,
    overflow: 'hidden',
    minHeight: 86,
  },
  strip: {
    width: 32,
    backgroundColor: color.plateBlue,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  chakra: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: '#cfe0ff' },
  ind: { fontFamily: font.bodySemi, fontSize: 10, color: '#fff', letterSpacing: 0.5 },
  body: { flex: 1, paddingHorizontal: space.lg, paddingVertical: space.md, justifyContent: 'center' },
  reg: { fontFamily: font.numeral, fontSize: 34, color: color.plateInk, letterSpacing: 1.5, lineHeight: 40 },
  regEmpty: { fontFamily: font.headBold, fontSize: 24, color: '#5d6168', letterSpacing: 0 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: 2 },
  meta: { flex: 1, fontFamily: font.bodyMedium, fontSize: size.small, color: '#43474d' },
  blood: {
    fontFamily: font.bodySemi,
    fontSize: size.micro,
    color: '#fff',
    backgroundColor: color.danger,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
});
