import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/components/Button';
import { Txt } from '@/components/Txt';
import { color, radius, space } from '@/theme/tokens';

type Ask = { title: string; body: string; action: string; onYes: () => void };

let show: ((a: Ask) => void) | null = null;

/** Asks before something is removed, in the app's own look instead of Android's pop-up. */
export const confirm = (a: Ask) => show?.(a);

/** Mounted once, in the root layout. */
export function ConfirmHost() {
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => {
    show = setAsk;
    return () => {
      show = null;
    };
  }, []);

  const close = () => setAsk(null);
  return (
    <Modal visible={!!ask} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <View style={s.fill}>
        <Pressable style={[StyleSheet.absoluteFill, s.scrim]} onPress={close} accessibilityLabel="Close" accessibilityRole="button" />
        <View style={s.box} accessibilityViewIsModal>
          <View style={{ gap: space.xs }}>
            <Txt variant="title" accessibilityRole="header">
              {ask?.title}
            </Txt>
            <Txt variant="small">{ask?.body}</Txt>
          </View>
          <View style={s.row}>
            <Button label="Keep" variant="secondary" style={{ flex: 1 }} onPress={close} />
            <Button
              label={ask?.action ?? ''}
              style={{ flex: 1 }}
              onPress={() => {
                ask?.onYes();
                close();
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'center', padding: space.lg },
  scrim: { backgroundColor: color.scrim },
  box: {
    gap: space.lg,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.lineStrong,
    backgroundColor: color.surface,
  },
  row: { flexDirection: 'row', gap: space.sm },
});
