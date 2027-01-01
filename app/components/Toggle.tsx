import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { color, space } from '@/theme/tokens';
import { Txt } from './Txt';

export function Toggle({ label, note, value, onChange }: { label: string; note: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={s.line} accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={label} accessibilityHint={note}>
      <View style={{ flex: 1 }}>
        <Txt variant="label">{label}</Txt>
        <Txt variant="small">{note}</Txt>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        importantForAccessibility="no"
        trackColor={{ false: color.lineStrong, true: color.volt }}
        thumbColor={value ? color.onVolt : color.text2}
      />
    </Pressable>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
