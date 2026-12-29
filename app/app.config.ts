import type { ConfigContext, ExpoConfig } from 'expo/config';
import { withGradleProperties } from 'expo/config-plugins';

// Release builds shrink their code by default (R8). That removed the constructor
// of WorkManager's database, so the installed app crashed before it could open:
// "Failed to create an instance of class androidx.work.impl.WorkDatabase".
const KEEP_ALL_CODE: Record<string, string> = {
  'android.enableMinifyInReleaseBuilds': 'false',
  'android.enableShrinkResourcesInReleaseBuilds': 'false', // needs minify, so both go
};

const withoutShrinking = (config: ExpoConfig) =>
  withGradleProperties(config, (c) => {
    c.modResults = c.modResults.filter((p) => p.type !== 'property' || !(p.key in KEEP_ALL_CODE));
    for (const [key, value] of Object.entries(KEEP_ALL_CODE)) c.modResults.push({ type: 'property', key, value });
    return c;
  });

// Injects the optional Google Maps key at build time. Without a key the
// installed APK shows a coordinates panel instead of the map (a native map
// with no key crashes on Android).
export default ({ config }: ConfigContext): ExpoConfig => {
  // Stop a cloud build that would produce an app with no backend.
  if (process.env.EAS_BUILD && !(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY)) {
    throw new Error('Supabase variables are missing. Add them with `eas env:push` (see README.md).');
  }
  const mapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY;
  const base = config as ExpoConfig;
  return withoutShrinking({
    ...base,
    android: {
      ...base.android,
      ...(mapsKey ? { config: { googleMaps: { apiKey: mapsKey } } } : {}),
    },
  });
};
