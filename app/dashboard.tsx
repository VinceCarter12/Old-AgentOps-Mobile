import { useState, useEffect } from 'react';
import { ScrollView, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { YStack, XStack, Text, Theme, Spinner } from 'tamagui';
import { StatusBar } from 'expo-status-bar';
import { useRouter, Stack } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  PlusCircle,
  Map,
  Bell,
  User,
  CalendarClock,
  Building2,
  Receipt,
  Truck,
  PenSquare,
  BarChart3
} from '@tamagui/lucide-icons';
import { supabase } from '../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

// --- Constants & Theming ---
const THEME = {
  primary: '#58a375', // Modern green
  primaryDark: '#1a1817', // Dark charcoal
  bannerText: '#ffffff',
  background: '#ffffff',
  iconBg: '#e8f5ed', // Light green for icon backgrounds
  gradientStart: '#1a1817', // Dark charcoal
  gradientMiddle: '#2d4a3e', // Dark green
  gradientEnd: '#58a375', // Primary green
};

// --- Reusable Component: Dashboard Action Item ---
const ActionItem = ({
  icon: Icon,
  label,
  onPress,
  badge,
}: {
  icon: React.ComponentType<{ size?: number; color?: string }>;
  label: string;
  onPress: () => void;
  badge?: number;
}) => {
  const showBadge = typeof badge === 'number' && badge > 0;

  return (
    <TouchableOpacity onPress={onPress} style={styles.actionItem}>
      <YStack alignItems="center" gap="$2">
        <YStack
          backgroundColor={THEME.iconBg}
          borderRadius={32}
          width={64}
          height={64}
          justifyContent="center"
          alignItems="center"
          position="relative"
        >
          <Icon size={32} color={THEME.primary} />
          {showBadge ? (
            <XStack
              position="absolute"
              top={6}
              right={6}
              backgroundColor="#ef4444"
              borderRadius={10}
              minWidth={20}
              height={20}
              alignItems="center"
              justifyContent="center"
              paddingHorizontal={6}
            >
              <Text color="white" fontSize="$2" fontWeight="700">
                {badge && badge > 9 ? '9+' : badge}
              </Text>
            </XStack>
          ) : null}
        </YStack>
        <Text fontSize="$3" fontWeight="500" textAlign="center" color="$gray12">
          {label}
        </Text>
      </YStack>
    </TouchableOpacity>
  );
};

export default function SurveyorDashboardScreen() {
  const router = useRouter();
  const [userProfile, setUserProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [announcementCount, setAnnouncementCount] = useState<number>(0);

  useEffect(() => {
    fetchUserProfile();
    subscribeToAnnouncements();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const subscribeToAnnouncements = async () => {
    try {
      await refreshAnnouncementCount();

      // Real-time subscription
      supabase
        .channel('announcements-feed')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'announcements' },
          async (payload) => {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: payload.new.title || 'New Announcement',
                body: payload.new.message || 'Open announcements to view details',
                data: { type: 'announcement', id: payload.new.id },
              },
              trigger: null,
            });
            await refreshAnnouncementCount();
          }
        )
        .subscribe();
    } catch (error) {
      console.error('Announcement subscription error:', error);
    }
  };

  const refreshAnnouncementCount = async () => {
    const lastRead = await AsyncStorage.getItem('announcements_last_read');
    const query = supabase
      .from('announcements')
      .select('id, created_at')
      .order('created_at', { ascending: false });

    if (lastRead) {
      query.gt('created_at', lastRead);
    }

    const { data, error } = await query;
    if (!error && data) setAnnouncementCount(data.length);
  };

  const fetchUserProfile = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Always fetch from users table first — this has the integer id and name
      // needed for offline survey/sales-visit attribution
      const { data: userData } = await supabase
        .from('users')
        .select('*')
        .eq('email', user.email)
        .single();

      if (userData) {
        await AsyncStorage.setItem('cached_user_info', JSON.stringify({ id: userData.id, name: userData.name }));
      }

      // Try profiles table for role info
      let { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      // Prefer users table data (has role + name from our app's users table)
      if (!profile || !profile.role) {
        if (userData) {
          profile = userData;
        }
      }

      // Third fallback: use auth user_metadata (always set by admin panel at creation)
      if (!profile || (!profile.role && !profile.full_name && !profile.name)) {
        const meta = user.user_metadata;
        if (meta?.name || meta?.role) {
          profile = {
            id: user.id,
            email: user.email,
            full_name: meta.name ?? null,
            name: meta.name ?? null,
            role: meta.role ?? null,
          };
        }
      }

      console.log('User profile loaded:', profile);
      console.log('User role:', profile?.role);
      setUserProfile(profile);
    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setLoading(false);
    }
  };

  // Get role-specific welcome message
  const getWelcomeMessage = () => {
    if (!userProfile) return { title: 'Welcome', subtitle: 'Ready for your next task?', role: '' };

    const roleLower = userProfile.role?.toLowerCase() || '';

    const roleNames: Record<string, string> = {
      surveyor: 'Surveyor',
      sales: 'Sales',
      delivery: 'Delivery',
      collector: 'Collector',
      admin: 'Admin',
      sub_admin: 'Sub Admin',
    };

    const roleName = roleNames[roleLower] || 'User';

    const subtitles: Record<string, string> = {
      sales: 'Complete your daily store visits',
      collector: 'Ready to collect payments today?',
      surveyor: 'Ready for your next survey task?',
      delivery: 'Ready for your deliveries today?',
    };

    return {
      title: `Welcome, ${roleName}`,
      subtitle: subtitles[roleLower] || 'Ready for your next task in the field?',
      role: roleLower,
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
      // Use role-specific storage key for delivery users
      const roleLower = userProfile?.role?.toLowerCase() || '';
      const storageKey = roleLower === 'delivery'
        ? 'delivery_announcements_last_read'
        : 'announcements_last_read';
      AsyncStorage.setItem(storageKey, new Date().toISOString());
      setAnnouncementCount(0);
      // Route delivery users to delivery-specific announcements
      if (roleLower === 'delivery') {
        router.push('/delivery/announcements');
      } else {
        router.push('/announcement');
      }
    } else if (screen === 'Account') {
      router.push('/account');
    } else if (screen === 'AssignedStores') {
      router.push('/sales/assigned-stores');
    } else if (screen === 'ShiftHours') {
      router.push('/shift-hours');
    } else if (screen === 'CollectorStores') {
      router.push('/collector');
    } else if (screen === 'CollectPayment') {
      router.push('/collector/collect');
    } else if (screen === 'TodayCollections') {
      router.push('/collector/history');
    } else if (screen === 'Deliveries') {
      router.push('/delivery');
    } else if (screen === 'RecordActivity') {
      router.push('/sales/record-activity');
    } else if (screen === 'ViewActivities') {
      router.push('/sales/activities');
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
              <Text color={THEME.bannerText} fontSize="$6" fontWeight="800" numberOfLines={1}>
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
            paddingBottom: 24,
          }}
        >
          <YStack padding="$5" gap="$4">

            {/* Action Grid */}
            <XStack flexWrap="wrap" marginHorizontal="$-2">
              {/* Shift Hours - All roles */}
              <ActionItem
                icon={CalendarClock}
                label="Shift Hours"
                onPress={() => navigate('ShiftHours')}
              />

              {/* Surveyor modules */}
              {(welcomeMsg.role === 'surveyor' || !welcomeMsg.role) && (
                <>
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
                    badge={announcementCount}
                    onPress={() => navigate('Announcement')}
                  />
                </>
              )}

              {/* Sales modules */}
              {welcomeMsg.role === 'sales' && (
                <>
                  <ActionItem
                    icon={Building2}
                    label="Assigned Stores"
                    onPress={() => navigate('AssignedStores')}
                  />
                  <ActionItem
                    icon={PenSquare}
                    label="Record Activity"
                    onPress={() => navigate('RecordActivity')}
                  />
                  <ActionItem
                    icon={BarChart3}
                    label="View Activities"
                    onPress={() => navigate('ViewActivities')}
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
                    badge={announcementCount}
                    onPress={() => navigate('Announcement')}
                  />
                </>
              )}

              {/* Collector modules */}
              {welcomeMsg.role === 'collector' && (
                <>
                  <ActionItem
                    icon={Building2}
                    label="Assigned Stores"
                    onPress={() => navigate('CollectorStores')}
                  />
                  <ActionItem
                    icon={Receipt}
                    label="Today's Collections"
                    onPress={() => navigate('TodayCollections')}
                  />
                </>
              )}

              {/* Delivery modules */}
              {welcomeMsg.role === 'delivery' && (
                <>
                  <ActionItem
                    icon={Truck}
                    label="My Deliveries"
                    onPress={() => navigate('Deliveries')}
                  />
                  <ActionItem
                    icon={Bell}
                    label="Announcement"
                    badge={announcementCount}
                    onPress={() => navigate('Announcement')}
                  />
                </>
              )}

              {/* Account - All roles */}
              <ActionItem
                icon={User}
                label="Account"
                onPress={() => navigate('Account')}
              />
            </XStack>

            {/* You could add a "Recent Activity" list here later */}
          </YStack>
        </ScrollView>

        </YStack>
      </Theme>
    </>
  );
}

const styles = StyleSheet.create({
  actionItem: {
    width: '33.33%',
    minWidth: 90,
    maxWidth: 120,
    padding: 8,
    alignItems: 'center',
  },
});
