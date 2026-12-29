import { Text, type TextProps, type TextStyle } from 'react-native';
import { color, font, size } from '@/theme/tokens';

type Variant = 'hero' | 'h1' | 'title' | 'lead' | 'body' | 'small' | 'caption' | 'label';

const styles: Record<Variant, TextStyle> = {
  hero: { fontFamily: font.headBold, fontSize: size.hero, lineHeight: size.hero * 1.08, color: color.text, letterSpacing: -0.6 },
  h1: { fontFamily: font.headBold, fontSize: size.h1, lineHeight: size.h1 * 1.12, color: color.text, letterSpacing: -0.4 },
  title: { fontFamily: font.head, fontSize: size.title, lineHeight: size.title * 1.2, color: color.text, letterSpacing: -0.2 },
  lead: { fontFamily: font.bodyMedium, fontSize: size.lead, lineHeight: size.lead * 1.35, color: color.text },
  body: { fontFamily: font.body, fontSize: size.body, lineHeight: size.body * 1.5, color: color.text },
  small: { fontFamily: font.body, fontSize: size.small, lineHeight: size.small * 1.45, color: color.text2 },
  caption: { fontFamily: font.bodyMedium, fontSize: size.caption, lineHeight: size.caption * 1.35, color: color.text3 },
  // Short labels on controls and list rows.
  label: { fontFamily: font.bodySemi, fontSize: size.body, lineHeight: size.body * 1.3, color: color.text },
};

export function Txt({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  return <Text maxFontSizeMultiplier={1.6} {...rest} style={[styles[variant], style]} />;
}
