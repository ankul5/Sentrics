import AsyncStorage from '@react-native-async-storage/async-storage';
import { HubotSans_600SemiBold, HubotSans_700Bold, HubotSans_800ExtraBold } from '@expo-google-fonts/hubot-sans';
import { MonaSans_400Regular, MonaSans_500Medium, MonaSans_600SemiBold } from '@expo-google-fonts/mona-sans';
import { useFonts } from 'expo-font';
import { Stack, useRouter, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MenuProvider } from '@/components/Menu';
import { AssistantProvider } from '@/data/AssistantProvider';
import { CommunityProvider } from '@/data/CommunityProvider';
import { GuideProvider } from '@/data/GuideProvider';
import { MedicalProvider } from '@/data/MedicalProvider';
import { ProfileProvider } from '@/data/ProfileProvider';
import { TripsProvider } from '@/data/TripsProvider';
import { ConfirmHost } from '@/components/Confirm';
import { CAN_HANDS_FREE } from '@/lib/hear';
import { Native } from '@/lib/native';
import { PERMISSIONS_SEEN_KEY } from '@/lib/permissions-seen';
import { DeviceProvider, useDevice } from '@/device/DeviceProvider';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { SafetyProvider, useSafety } from '@/safety/SafetyProvider';
import { color } from '@/theme/tokens';

void SplashScreen.preventAutoHideAsync();
void SystemUI.setBackgroundColorAsync(color.bg);

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    MonaSans_400Regular,
    MonaSans_500Medium,
    MonaSans_600SemiBold,
    HubotSans_600SemiBold,
    HubotSans_700Bold,
    HubotSans_800ExtraBold,
  });

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <ProfileProvider>
          <TripsProvider>
            <DeviceProvider>
              <MedicalProvider>
                <SafetyProvider>
                  <GuideProvider>
                    <AssistantProvider>
                      <CommunityProvider>
                        {fontsLoaded ? <Gate /> : null}
                        {fontsLoaded ? <ConfirmHost /> : null}
                      </CommunityProvider>
                    </AssistantProvider>
                  </GuideProvider>
                </SafetyProvider>
              </MedicalProvider>
            </DeviceProvider>
          </TripsProvider>
        </ProfileProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function Gate() {
  const { session, loading } = useAuth();

  useEffect(() => {
    if (!loading) void SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;

  return (
    <MenuProvider>
      {session ? <AlertRouter /> : null}
      {session ? <FirstStart /> : null}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: color.bg },
          // Detail screens slide in from the right; top-level changes cross-fade.
          animation: 'slide_from_right',
          animationDuration: 280,
        }}
      >
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="profile" />
          <Stack.Screen name="trips" />
          <Stack.Screen name="permissions" />
          <Stack.Screen name="helmet" />
          <Stack.Screen name="settings" />
          <Stack.Screen
            name="alert"
            options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: 'fade', animationDuration: 200 }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
        </Stack.Protected>
      </Stack>
    </MenuProvider>
  );
}

/** Asks for everything Sentrics needs, once, the first time someone signs in. */
function FirstStart() {
  const router = useRouter();
  useEffect(() => {
    // Expo Go can't text, call or ride in the background, so there is nothing to ask.
    if (!Native?.runInBackground) return;
    AsyncStorage.getItem(PERMISSIONS_SEEN_KEY)
      .then((seen) => {
        if (!seen) router.push('/permissions' as Href);
      })
      .catch(() => undefined);
  }, [router]);
  return null;
}

/** Opens the full-screen alert when a countdown starts, and Sentrics when the
 *  helmet's cancel button is double-pressed. */
function AlertRouter() {
  const router = useRouter();
  const { alert } = useSafety();
  const device = useDevice();

  const alerting = alert?.phase === 'countdown' || alert?.phase === 'sending';
  const countdownId = alert && alert.phase === 'countdown' ? alert.id : null;
  useEffect(() => {
    if (countdownId) router.push('/alert');
  }, [countdownId, router]);

  useEffect(
    () =>
      device.subscribe((e) => {
        // Never cover an SOS that is on screen.
        if (e.type !== 'assistant' || alerting) return;
        // AssistantProvider does the listening. Older phones can only listen with this screen open.
        router.navigate(CAN_HANDS_FREE ? '/sentrics' : { pathname: '/sentrics', params: { listen: '1' } });
      }),
    [device, router, alerting],
  );

  return null;
}
