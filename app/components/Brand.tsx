import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';
import { color } from '@/theme/tokens';

// Same geometry as the app icon (assets/source/render-icon.js), so the in-app
// mark and the launcher icon are one shape.
const SHELL =
  'M 250 700 C 228 480 340 268 548 262 C 738 258 846 392 846 560 L 846 640 C 846 700 808 742 750 744 L 300 744 C 270 744 252 728 250 700 Z';
const VISOR = 'M 470 474 C 470 448 490 428 516 428 L 900 428 L 900 560 L 516 560 C 490 560 470 540 470 514 Z';
const GAP = 'M 446 474 C 446 432 478 406 516 406 L 900 406 L 900 582 L 516 582 C 478 582 446 556 446 514 Z';

/** The Sentrics helmet mark. `cut` must match whatever it sits on. */
export function Mark({
  size = 28,
  shell = color.text,
  visor = color.volt,
  cut = color.bg,
}: {
  size?: number;
  shell?: string;
  visor?: string;
  cut?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="230 240 640 525" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        <ClipPath id="sentrics-shell">
          <Path d={SHELL} />
        </ClipPath>
      </Defs>
      <Path d={SHELL} fill={shell} />
      <G clipPath="url(#sentrics-shell)">
        <Path d={GAP} fill={cut} />
        <Path d={VISOR} fill={visor} />
        <Path d="M 300 676 L 720 676" stroke={cut} strokeWidth={22} strokeLinecap="round" />
      </G>
    </Svg>
  );
}
