import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { confirm } from '@/components/Confirm';
import { EmptyState } from '@/components/EmptyState';
import { Field } from '@/components/Field';
import { Reveal, Screen } from '@/components/Screen';
import { RowSkeleton, SkeletonGroup } from '@/components/Skeleton';
import { Txt } from '@/components/Txt';
import { MAX_CONTACTS, useProfile, type Contact } from '@/data/ProfileProvider';
import { pickFromPhone } from '@/lib/phonebook';
import { color, font, icon, motion, radius, size, space, tabular } from '@/theme/tokens';

const validPhone = (p: string) => p.replace(/[^\d]/g, '').length >= 10;

export default function ContactsScreen() {
  const { contacts, addContact, removeContact, syncError, ready } = useProfile();
  const [adding, setAdding] = useState(false);
  const full = contacts.length >= MAX_CONTACTS;

  const confirmRemove = (c: Contact) =>
    confirm({
      title: `Remove ${c.name}?`,
      body: 'They will no longer get SOS or crash messages.',
      action: 'Remove',
      onYes: () => void removeContact(c.id),
    });

  return (
    <Screen
      inTabs
      title="Contacts"
      right={
        ready ? (
          <Txt variant="caption" style={tabular} accessibilityLabel={`${contacts.length} of ${MAX_CONTACTS} contacts`}>
            {contacts.length}/{MAX_CONTACTS}
          </Txt>
        ) : null
      }
    >
      {!ready ? (
        <SkeletonGroup label="Loading contacts" style={{ gap: space.xs }}>
          <RowSkeleton />
          <RowSkeleton />
          <RowSkeleton />
        </SkeletonGroup>
      ) : contacts.length === 0 && !adding ? (
        <EmptyState
          art="contacts"
          title="No one to alert yet"
          body="Add the people who should get your location if you crash or press SOS. The first one also gets a call."
          action="Add a contact"
          onAction={() => setAdding(true)}
        />
      ) : (
        <>
          <Reveal i={0}>
            <Txt variant="small">
              They get a text with your location after SOS or a crash. The first person also gets a call.
            </Txt>
          </Reveal>

          {contacts.length ? (
            <Reveal i={1}>
              <Card style={{ paddingVertical: space.xs }}>
                {contacts.map((c, i) => (
                  <Animated.View
                    key={c.id}
                    entering={FadeInDown.duration(motion.base)}
                    exiting={FadeOut.duration(motion.fast)}
                    layout={LinearTransition.duration(motion.base)}
                  >
                    {i > 0 ? <View style={s.divider} /> : null}
                    <ContactRow contact={c} primary={i === 0} onRemove={() => confirmRemove(c)} />
                  </Animated.View>
                ))}
              </Card>
            </Reveal>
          ) : null}

          {full ? (
            <Txt variant="caption" style={{ textAlign: 'center' }}>
              That's the most Sentrics messages at once. Remove someone to add another.
            </Txt>
          ) : adding ? (
            <AddContact
              onSave={async (c) => {
                await addContact(c);
                setAdding(false);
              }}
              onCancel={() => setAdding(false)}
            />
          ) : (
            <Reveal i={2}>
              <Button label="Add a contact" variant="secondary" icon="plus" onPress={() => setAdding(true)} />
            </Reveal>
          )}
        </>
      )}

      {syncError ? <Txt variant="caption">{syncError}</Txt> : null}
    </Screen>
  );
}

function ContactRow({ contact, primary, onRemove }: { contact: Contact; primary: boolean; onRemove: () => void }) {
  const initials = contact.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return (
    <View style={s.row}>
      <View style={[s.avatar, primary && s.avatarPrimary]}>
        <Txt style={[s.avatarText, primary && { color: color.onVolt }]}>{initials || '?'}</Txt>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Txt variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
            {contact.name}
          </Txt>
          {primary ? (
            <View style={s.tag}>
              <Feather name="phone" size={11} color={color.volt} />
              <Txt variant="caption" style={{ color: color.volt, fontSize: size.micro }}>
                Called first
              </Txt>
            </View>
          ) : null}
        </View>
        <Txt variant="small" style={tabular}>
          {contact.phone}
        </Txt>
      </View>
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${contact.name}`}
        style={({ pressed }) => [s.remove, pressed && { backgroundColor: color.pressed }]}
      >
        <Feather name="trash-2" size={icon.md - 2} color={color.text3} />
      </Pressable>
    </View>
  );
}

function AddContact({ onSave, onCancel }: { onSave: (c: { name: string; phone: string }) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const n = !name.trim() ? 'Add a name so Sentrics knows who to call.' : null;
    const p = !validPhone(phone) ? 'Enter a 10-digit mobile number. +91 is optional.' : null;
    setNameError(n);
    setPhoneError(p);
    if (n || p) return;
    setBusy(true);
    await onSave({ name: name.trim(), phone: phone.replace(/[^\d+]/g, '') });
    setBusy(false);
  };

  const pick = async () => {
    const c = await pickFromPhone().catch(() => null);
    if (c) {
      setName(c.name);
      setPhone(c.phone);
      setNameError(null);
      setPhoneError(null);
    }
  };

  return (
    <Animated.View entering={FadeIn.duration(motion.base)}>
      <Card style={{ gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Txt variant="label" style={{ flex: 1 }}>
            New contact
          </Txt>
          <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel adding contact" style={s.remove}>
            <Feather name="x" size={icon.md} color={color.text2} />
          </Pressable>
        </View>
        <Pressable
          onPress={pick}
          accessibilityRole="button"
          style={({ pressed }) => [s.pick, pressed && { backgroundColor: color.pressed }]}
        >
          <Feather name="book-open" size={icon.md} color={color.volt} />
          <Txt variant="label" style={{ flex: 1 }}>
            Choose from phone contacts
          </Txt>
          <Feather name="chevron-right" size={18} color={color.text3} />
        </Pressable>
        <Field label="Name" value={name} onChangeText={setName} placeholder="Mom" autoCapitalize="words" error={nameError} />
        <Field
          label="Mobile number"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="98765 43210"
          error={phoneError}
          onSubmitEditing={save}
        />
        <Button label="Save contact" onPress={save} busy={busy} />
      </Card>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: color.line, marginLeft: 44 + space.md },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPrimary: { backgroundColor: color.volt },
  avatarText: { fontFamily: font.headBold, fontSize: size.body - 1, color: color.text },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: color.voltDim,
  },
  remove: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: color.raised,
  },
});
