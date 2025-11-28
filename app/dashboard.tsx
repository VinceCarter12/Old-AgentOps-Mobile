import { useState, useEffect } from 'react';
import { ScrollView, Image, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { YStack, XStack, Text, Theme, Spinner } from 'tamagui';
import { StatusBar } from 'expo-status-bar';
import { useRouter, Stack } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  PlusCircle,
  Map,
  Bell,
  BarChart3,
  MessageCircle,
  User,
  Package,
  Clock
} from '@tamagui/lucide-icons';
import { supabase } from '../lib/supabase';

// --- Constants & Theming ---
const THEME = {
  primary: '#58a375', // Modern green
  primaryDark: '#1a1817', // Dark charcoal
  bannerText: '#ffffff',
  background: '#ffffff',
  iconBg: '#e8f5ed', // Light green for icon backgrounds
  inactiveTab: '#9ca3af', // Gray for inactive tabs
  gradientStart: '#1a1817', // Dark charcoal
  gradientMiddle: '#2d4a3e', // Dark green
  gradientEnd: '#58a375', // Primary green
};

// --- Reusable Component: Dashboard Action Item ---
const ActionItem = ({ icon: Icon, label, onPress }: { icon: any; label: string; onPress: () => void }) => (
  <TouchableOpacity onPress={onPress} style={styles.actionItem}>
    <YStack alignItems="center" gap="$2">
      <YStack
        backgroundColor={THEME.iconBg}
        borderRadius="$6"
        width={64}
        height={64}
        justifyContent="center"
        alignItems="center"
      >
        <Icon size={32} color={THEME.primary} />
      </YStack>
      <Text fontSize="$3" fontWeight="500" textAlign="center" color="$gray12">
        {label}
      </Text>
    </YStack>
  </TouchableOpacity>
);

// --- Reusable Component: Bottom Tab Bar Item ---
const TabItem = ({ icon: Icon, label, isActive, onPress }: { icon: any; label: string; isActive: boolean; onPress: () => void }) => (
  <TouchableOpacity onPress={onPress} style={styles.tabItem}>
    <YStack alignItems="center" gap="$1">
      <Icon size={24} color={isActive ? THEME.primary : '#ffffff'} />
      <Text
        fontSize="$2"
        fontWeight={isActive ? '700' : '500'}
        color={isActive ? THEME.primary : '#ffffff'}
      >
        {label}
      </Text>
    </YStack>
  </TouchableOpacity>
);

export default function SurveyorDashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [userProfile, setUserProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUserProfile();
  }, []);

  const fetchUserProfile = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      setUserProfile(profile);
    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setLoading(false);
    }
  };

  // Get role-specific welcome message
  const getWelcomeMessage = () => {
    if (!userProfile) return { title: 'Welcome', subtitle: 'Ready for your next task?' };

    const firstName = userProfile.full_name?.split(' ')[0] || 'User';
    const roleNames: Record<string, string> = {
      surveyor: 'Surveyor',
      sales: 'Sales Agent',
      delivery: 'Delivery',
      collector: 'Collector',
      admin: 'Admin',
      sub_admin: 'Sub Admin',
    };

    const roleName = roleNames[userProfile.role] || 'User';

    return {
      title: `Welcome, ${firstName}`,
      subtitle: userProfile.role === 'sales'
        ? 'Complete your daily store visits'
        : 'Ready for your next task in the field?',
      role: userProfile.role,
    };
  };

  // Navigation handlers
  const navigate = (screen: string) => {
    console.log('Navigate to:', screen);
    if (screen === 'NewSurvey') {
      router.push('/survey/add');
    } else if (screen === 'Map') {
      router.push('/map');
    } else if (screen === 'Announcement') {
      router.push('/announcement');
    } else if (screen === 'Account') {
      router.push('/account');
    } else if (screen === 'AssignedStores') {
      router.push('/sales');
    } else if (screen === 'Attendance') {
      router.push('/attendance');
    }
    // Add other navigation handlers as needed
  };

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
        <Spinner size="large" color={THEME.primary} />
      </YStack>
    );
  }

  const welcomeMsg = getWelcomeMessage();

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          navigationBarHidden: true,
        }}
      />
      <Theme name="light">
        {/* Main Container */}
        <YStack flex={1} backgroundColor={THEME.background}>
          <StatusBar
            style="light"
            backgroundColor={THEME.gradientStart}
            hidden={false}
          />

        {/* 1. Top Banner with Modern Green Gradient */}
        <LinearGradient
          colors={[THEME.gradientStart, THEME.gradientMiddle, THEME.gradientEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            paddingTop: 60,
            paddingBottom: 24,
            paddingHorizontal: 20,
          }}
        >
          <XStack justifyContent="space-between" alignItems="center">
            <YStack gap="$2" flex={1}>
              <Text color={THEME.bannerText} fontSize="$8" fontWeight="800">
                {welcomeMsg.title}
              </Text>
              <Text color={THEME.bannerText} fontSize="$3" style={{ opacity: 0.9 }}>
                {welcomeMsg.subtitle}
              </Text>
            </YStack>
            {/* Illustration Placeholder */}
            <Image
              source={{
                uri: welcomeMsg.role === 'sales'
                  ? 'https://via.placeholder.com/120x100/58a375/ffffff?text=Sales'
                  : 'https://via.placeholder.com/120x100/58a375/ffffff?text=Surveyor'
              }}
              style={{ width: 120, height: 100 }}
              resizeMode="contain"
            />
          </XStack>
        </LinearGradient>

        {/* 2. Main Content Area (Scrollable) */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexGrow: 1,
            paddingBottom: Platform.OS === 'ios' ? insets.bottom + 80 : 96,
          }}
        >
          <YStack padding="$5" gap="$4">

            {/* Action Grid */}
            <XStack flexWrap="wrap" marginHorizontal="$-2">
              <ActionItem
                icon={Clock}
                label="Attendance"
                onPress={() => navigate('Attendance')}
              />
              <ActionItem
                icon={PlusCircle}
                label="New Survey"
                onPress={() => navigate('NewSurvey')}
              />
              <ActionItem
                icon={Map}
                label="Map"
                onPress={() => navigate('Map')}
              />
              <ActionItem
                icon={Bell}
                label="Announcement"
                onPress={() => navigate('Announcement')}
              />
              {welcomeMsg.role === 'sales' && (
                <ActionItem
                  icon={Package}
                  label="Assigned Stores"
                  onPress={() => navigate('AssignedStores')}
                />
              )}
            </XStack>

            {/* You could add a "Recent Activity" list here later */}
          </YStack>
        </ScrollView>

        {/* 3. Floating Bottom Navigation Bar */}
        <YStack
          position="absolute"
          bottom={Platform.OS === 'ios' ? insets.bottom + 16 : 16}
          left={16}
          right={16}
          backgroundColor="black"
          borderRadius="$8"
          paddingVertical="$3"
          paddingHorizontal="$2"
          shadowColor="black"
          shadowOffset={{ width: 0, height: 4 }}
          shadowOpacity={0.3}
          shadowRadius={8}
          elevation={8}
        >
          <XStack justifyContent="space-around" alignItems="center">
            <TabItem
              icon={BarChart3}
              label="Activity"
              isActive={false}
              onPress={() => navigate('Activity')}
            />
            <TabItem
              icon={MessageCircle}
              label="Messages"
              isActive={false}
              onPress={() => navigate('Messages')}
            />
            <TabItem
              icon={User}
              label="Account"
              isActive={false}
              onPress={() => navigate('Account')}
            />
          </XStack>
        </YStack>

        </YStack>
      </Theme>
    </>
  );
}

const styles = StyleSheet.create({
  actionItem: {
    width: '25%',
    padding: 8,
    alignItems: 'center',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
});
