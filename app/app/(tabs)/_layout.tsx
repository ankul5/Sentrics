import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useProfile } from '@/data/ProfileProvider';
import { color } from '@/theme/tokens';

export default function TabsLayout() {
  const { contacts, ready } = useProfile();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: color.bg },
        // Screens shift slightly sideways when switching tabs.
        animation: 'shift',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Ride' }} />
      {/* A red dot until at least one emergency contact exists. */}
      <Tabs.Screen name="contacts" options={{ title: 'Contacts', tabBarBadge: ready && contacts.length === 0 ? '' : undefined }} />
      <Tabs.Screen name="sentrics" options={{ title: 'Sentrics' }} />
      <Tabs.Screen name="community" options={{ title: 'Community' }} />
    </Tabs>
  );
}
