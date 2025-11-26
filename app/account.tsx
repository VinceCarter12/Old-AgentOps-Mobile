import { useState, useEffect } from 'react';
import { View, StyleSheet, TouchableOpacity, Alert, ScrollView } from 'react-native';
import { Text, YStack, XStack, Separator } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, User, Mail, MapPin, Briefcase, LogOut } from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';
import { supabase } from '../lib/supabase';
import { Profile } from '../lib/types';

export default function AccountScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState<Profile | null>(null);
  const [email, setEmail] = useState<string>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      setEmail(session.user.email || '');

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (profile) {
        setUser(profile);
      }
    } catch (error: any) {
      console.error('Error fetching user data:', error.message);
    }
  };

  const handleLogout = async () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            const { error } = await supabase.auth.signOut();
            if (error) {
              Alert.alert('Error', error.message);
              setLoading(false);
            } else {
              router.replace('/');
            }
          },
        },
      ]
    );
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'admin':
        return 'Administrator';
      case 'sub_admin':
        return 'Sub Admin';
      case 'surveyor':
        return 'Surveyor';
      case 'sales':
        return 'Sales Agent';
      case 'delivery':
        return 'Delivery Driver';
      case 'collector':
        return 'Collector';
      default:
        return role;
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.container}>
        {/* Header */}
        <LinearGradient colors={['#0F172A', '#1E293B', '#334155']} style={styles.header}>
          {/* Back Button */}
          <TouchableOpacity
            style={[styles.backButton, { top: insets.top + 16 }]}
            onPress={() => router.back()}
            activeOpacity={0.8}
          >
            <ArrowLeft size={24} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={styles.headerContent}>
            <View style={styles.avatarLarge}>
              <User size={48} color="#FFFFFF" />
            </View>
            <Text fontSize={24} fontWeight="bold" style={styles.headerTitle}>
              My Account
            </Text>
            <Text fontSize={14} style={styles.headerSubtitle}>
              {user?.full_name || 'Loading...'}
            </Text>
          </View>
        </LinearGradient>

        {/* Content */}
        <ScrollView style={styles.contentContainer}>
          <View style={styles.content}>
            {/* Profile Information Card */}
            <View style={styles.card}>
              <Text fontSize={16} fontWeight="700" color="#0F172A" marginBottom={16}>
                Profile Information
              </Text>

              <YStack gap="$3">
                {/* Full Name */}
                <XStack gap="$3" alignItems="center">
                  <View style={styles.iconCircle}>
                    <User size={20} color="#38BDF8" />
                  </View>
                  <YStack flex={1}>
                    <Text fontSize={12} color="#64748B" marginBottom={2}>
                      Full Name
                    </Text>
                    <Text fontSize={15} fontWeight="600" color="#0F172A">
                      {user?.full_name || 'N/A'}
                    </Text>
                  </YStack>
                </XStack>

                <Separator borderColor="#E2E8F0" />

                {/* Email */}
                <XStack gap="$3" alignItems="center">
                  <View style={styles.iconCircle}>
                    <Mail size={20} color="#38BDF8" />
                  </View>
                  <YStack flex={1}>
                    <Text fontSize={12} color="#64748B" marginBottom={2}>
                      Email Address
                    </Text>
                    <Text fontSize={15} fontWeight="600" color="#0F172A">
                      {email || 'N/A'}
                    </Text>
                  </YStack>
                </XStack>

                <Separator borderColor="#E2E8F0" />

                {/* Role */}
                <XStack gap="$3" alignItems="center">
                  <View style={styles.iconCircle}>
                    <Briefcase size={20} color="#38BDF8" />
                  </View>
                  <YStack flex={1}>
                    <Text fontSize={12} color="#64748B" marginBottom={2}>
                      Role
                    </Text>
                    <Text fontSize={15} fontWeight="600" color="#0F172A">
                      {user?.role ? getRoleLabel(user.role) : 'N/A'}
                    </Text>
                  </YStack>
                </XStack>

                {user?.assigned_territory && (
                  <>
                    <Separator borderColor="#E2E8F0" />

                    {/* Territory */}
                    <XStack gap="$3" alignItems="center">
                      <View style={styles.iconCircle}>
                        <MapPin size={20} color="#38BDF8" />
                      </View>
                      <YStack flex={1}>
                        <Text fontSize={12} color="#64748B" marginBottom={2}>
                          Assigned Territory
                        </Text>
                        <Text fontSize={15} fontWeight="600" color="#0F172A">
                          {user.assigned_territory}
                        </Text>
                      </YStack>
                    </XStack>
                  </>
                )}
              </YStack>
            </View>

            {/* Logout Button */}
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={handleLogout}
              disabled={loading}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={['#EF4444', '#DC2626']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.logoutGradient}
              >
                <LogOut size={20} color="#FFFFFF" />
                <Text fontSize={16} fontWeight="700" color="#FFFFFF">
                  {loading ? 'Logging out...' : 'Logout'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>

            {/* App Version */}
            <Text fontSize={12} color="#94A3B8" textAlign="center" marginTop={24}>
              AgentOps Mobile v1.0.0
            </Text>
          </View>
        </ScrollView>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    height: '25%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 50,
    paddingBottom: 20,
    position: 'relative',
  },
  backButton: {
    position: 'absolute',
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  headerContent: {
    alignItems: 'center',
  },
  avatarLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#38BDF8',
    marginBottom: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
    marginBottom: 4,
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.8)',
  },
  contentContainer: {
    flex: 1,
    marginTop: -30,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 30,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E6F4FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutButton: {
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 8,
  },
  logoutGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 24,
  },
});
