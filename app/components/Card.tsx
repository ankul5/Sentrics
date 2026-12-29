import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { color, radius, space } from '@/theme/tokens';
import { Txt } from './Txt';

/** A raised surface. Used only where content forms a group. */
export function Card({ style, ...rest }: ViewProps) {
  return <View {...rest} style={[s.card, style]} />;
}

/** A titled group: small label above, card below. */
export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <View style={s.head}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="label" accessibilityRole="header">
            {title}
          </Txt>
          {note ? <Txt variant="small">{note}</Txt> : null}
        </View>
      </View>
      <Card style={{ gap: space.lg }}>{children}</Card>
    </View>
  );
}

/** A divider-separated row inside a card. */
export function Divider() {
  return <View style={s.divider} />;
}

const s = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    padding: space.lg,
  },
  head: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, paddingHorizontal: space.xs },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: color.line, marginHorizontal: -space.lg },
});
