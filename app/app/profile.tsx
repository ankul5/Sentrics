import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/components/Button';
import { Section } from '@/components/Card';
import { Field } from '@/components/Field';
import { NumberPlate } from '@/components/NumberPlate';
import { Reveal, Screen } from '@/components/Screen';
import { Bone, SkeletonGroup } from '@/components/Skeleton';
import { Toggle } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import { useMedical } from '@/data/MedicalProvider';
import { useProfile } from '@/data/ProfileProvider';
import { medicalCard } from '@/lib/medical';
import { Native } from '@/lib/native';
import { color, font, radius, size, space } from '@/theme/tokens';

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

export default function ProfileScreen() {
  const p = useProfile();
  const [rider, setRider] = useState(p.rider);
  const [bike, setBike] = useState(p.bike);
  const medical = useMedical();
  const [notes, setNotes] = useState(medical.notes);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  useEffect(() => setRider(p.rider), [p.rider]);
  useEffect(() => setBike(p.bike), [p.bike]);
  useEffect(() => setNotes(medical.notes), [medical.notes]);

  const dirty =
    JSON.stringify(rider) !== JSON.stringify(p.rider) ||
    JSON.stringify(bike) !== JSON.stringify(p.bike) ||
    notes !== medical.notes;

  const card = medicalCard(rider, notes, p.contacts[0]);

  const save = async () => {
    setState('saving');
    await medical.save({ on: medical.on, notes });
    await p.saveProfile(rider, bike);
    setState('saved');
    setTimeout(() => setState('idle'), 1800);
  };

  return (
    <Screen
      back
      title="Profile and bike"
      footer={
        <Button
          large
          label={state === 'saved' ? 'Saved' : 'Save changes'}
          icon={state === 'saved' ? 'check' : undefined}
          busy={state === 'saving'}
          disabled={!dirty && state !== 'saved'}
          onPress={save}
        />
      }
    >
      {!p.ready ? (
        <SkeletonGroup label="Loading profile" style={{ gap: space.lg }}>
          <Bone h={86} r={radius.md} />
          <Bone w="30%" h={14} />
          <Bone h={52} r={radius.md} />
          <Bone h={52} r={radius.md} />
          <Bone h={52} r={radius.md} />
        </SkeletonGroup>
      ) : (
        <>
          <Reveal i={0} style={{ gap: space.sm }}>
            <NumberPlate plate={bike.plate} rider={rider.name} blood={rider.bloodGroup} model={bike.model} />
            <Txt variant="caption" style={{ textAlign: 'center' }}>
              This is what goes into every emergency text.
            </Txt>
          </Reveal>

          <Reveal i={1}>
            <Section title="Rider">
              <Field label="Full name" value={rider.name} onChangeText={(name) => setRider({ ...rider, name })} autoCapitalize="words" placeholder="Your full name" />
              <View style={{ gap: space.sm }}>
                <Txt variant="caption" style={{ color: color.text2 }}>
                  Blood group
                </Txt>
                <View style={s.wrap}>
                  {BLOOD.map((b) => {
                    const on = rider.bloodGroup === b;
                    return (
                      <Pressable
                        key={b}
                        onPress={() => setRider({ ...rider, bloodGroup: on ? '' : b })}
                        accessibilityRole="button"
                        accessibilityLabel={`Blood group ${b}`}
                        accessibilityState={{ selected: on }}
                        style={[s.chip, on && s.chipOn]}
                      >
                        <Txt style={[s.chipText, on && { color: color.onDanger }]}>{b}</Txt>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <Field
                label="Your mobile number"
                value={rider.phone}
                onChangeText={(phone) => setRider({ ...rider, phone })}
                keyboardType="phone-pad"
                placeholder="98765 43210"
              />
            </Section>
          </Reveal>

          <Reveal i={2}>
            <Section title="Bike">
              <Field label="Make and model" value={bike.model} onChangeText={(model) => setBike({ ...bike, model })} placeholder="Honda Shine 125" />
              <Field
                label="Registration number"
                value={bike.plate}
                onChangeText={(plate) => setBike({ ...bike, plate: plate.toUpperCase() })}
                autoCapitalize="characters"
                placeholder="MH01AB1234"
              />
            </Section>
          </Reveal>
          <Reveal i={3}>
            <Section title="Medical card" note="For whoever finds you, readable without unlocking your phone.">
              <Field
                label="Allergies and conditions"
                value={notes}
                onChangeText={setNotes}
                placeholder="Penicillin allergy, asthma"
                hint="Stays on this phone. It is never uploaded."
                maxLength={200}
                multiline
                style={s.notes}
              />
              <Toggle
                label="Show on lock screen"
                note="While your helmet is linked or a ride is on, and after an SOS or crash. Anyone holding your phone can read it."
                value={medical.on}
                onChange={(on) => void medical.save({ on, notes: medical.notes })}
              />
              {medical.on ? (
                <View style={s.card}>
                  <Txt variant="label">{card.title}</Txt>
                  <Txt variant="small">{card.text}</Txt>
                </View>
              ) : null}
              {!Native?.showCard ? <Txt variant="caption">The card needs the newest installed Sentrics app.</Txt> : null}
            </Section>
          </Reveal>
          {p.syncError ? <Txt variant="caption">{p.syncError}</Txt> : null}
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minWidth: 56,
    minHeight: 44,
    borderRadius: radius.pill,
    backgroundColor: color.raised,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  notes: { minHeight: 88, paddingVertical: space.md, textAlignVertical: 'top' },
  card: { gap: space.xs, padding: space.md, borderRadius: radius.md, backgroundColor: color.raised },
  chipOn: { backgroundColor: color.danger },
  chipText: { fontFamily: font.bodySemi, fontSize: size.small, color: color.text },
});
