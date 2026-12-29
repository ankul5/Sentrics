import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { color, font, radius, size, space, touch } from '@/theme/tokens';
import { Txt } from './Txt';

type Props = TextInputProps & { label: string; hint?: string; error?: string | null };

/** Label above, hint or error below. The label is always visible, never just a placeholder. */
export function Field({ label, hint, error, style, ...input }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={s.wrap}>
      <Txt variant="caption" style={[s.label, focused && { color: color.volt }]}>
        {label}
      </Txt>
      <TextInput
        {...input}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={color.text3}
        selectionColor={color.volt}
        cursorColor={color.volt}
        maxFontSizeMultiplier={1.5}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={[s.input, focused && s.focused, !!error && s.invalid, style]}
      />
      {error ? (
        <Txt variant="caption" style={{ color: color.danger }} accessibilityLiveRegion="polite">
          {error}
        </Txt>
      ) : hint ? (
        <Txt variant="caption">{hint}</Txt>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: space.sm - 2 },
  label: { color: color.text2 },
  input: {
    minHeight: touch.primary - 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.lineStrong,
    backgroundColor: color.raised,
    paddingHorizontal: space.lg,
    color: color.text,
    fontFamily: font.body,
    fontSize: size.body,
  },
  focused: { borderColor: color.volt, backgroundColor: color.surface },
  invalid: { borderColor: color.danger },
});
