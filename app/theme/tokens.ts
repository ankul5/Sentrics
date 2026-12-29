// Sentrics design tokens.
//
// Graphite surfaces like a matte helmet shell. One brand colour, hi-vis volt,
// the colour of rider safety vests: it marks "you are protected" (active ride,
// linked helmet, primary action). Amber is only for warnings; red is only for
// SOS and crash, so it never loses its meaning.
//
// Contrast on `bg`: text 17:1, text2 8.4:1, text3 5.0:1 (all ≥ 4.5:1).

export const color = {
  bg: '#0C0D0F', // app background
  surface: '#15171A', // cards, sheets
  raised: '#1D2024', // inputs, chips, controls on a card
  pressed: '#272B30', // pressed / selected surface
  line: '#25292E', // hairlines
  lineStrong: '#363B42', // control borders
  scrim: 'rgba(4,5,6,0.72)',

  text: '#F3F4F1',
  text2: '#A7ADB5',
  text3: '#7F868F',

  volt: '#D4F53C', // brand: protected / primary action
  voltDim: '#2A3110', // volt tint surface
  onVolt: '#121505',

  warn: '#FFB224', // overspeed, overheat
  onWarn: '#1F1400',

  danger: '#FF4438', // SOS, crash, over limit
  dangerDeep: '#8E1710',
  dangerDim: '#2B1210',
  onDanger: '#FFFFFF',
  onDangerSoft: '#FFD9D5',

  plate: '#F2F3EE', // number-plate white
  plateInk: '#111316',
  plateBlue: '#1F4FA8',
} as const;

// Mona Sans for reading, Hubot Sans (its mechanical sibling) for numbers and headings.
export const font = {
  body: 'MonaSans_400Regular',
  bodyMedium: 'MonaSans_500Medium',
  bodySemi: 'MonaSans_600SemiBold',
  head: 'HubotSans_600SemiBold',
  headBold: 'HubotSans_700Bold',
  numeral: 'HubotSans_800ExtraBold',
} as const;

export const size = {
  micro: 12,
  caption: 13,
  small: 14,
  body: 16,
  lead: 18,
  title: 22,
  h1: 28,
  hero: 34,
} as const;

// 4/8 rhythm.
export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

// 48dp Android minimum; primary actions are bigger for gloved hands.
export const touch = { min: 48, primary: 58 } as const;

export const icon = { sm: 16, md: 20, lg: 24 } as const;

export const tabular = { fontVariant: ['tabular-nums'] as 'tabular-nums'[] };

// Motion: enter slower than exit; distance decides duration.
export const motion = {
  fast: 140,
  base: 220,
  slow: 320,
  stagger: 45,
  spring: { damping: 20, stiffness: 220, mass: 0.9 },
} as const;

/** Content width and side gutter that adapt to phone, large phone and tablet. */
export function layoutFor(width: number) {
  const gutter = width < 360 ? 14 : width < 600 ? 20 : 32;
  const max = 640;
  return { gutter, max, wide: width >= 760 };
}
