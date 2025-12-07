import { useState, useEffect } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, StyleSheet, View } from 'react-native';
import { YStack, XStack, Text, Spinner } from 'tamagui';
import { ArrowLeft, Bell, AlertCircle, Calendar, Info } from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { formatDistanceToNow, format } from 'date-fns';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PRIMARY_GREEN = '#2b805c';

interface Announcement {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'urgent';
  created_at: string;
  created_by: string | null;
  expires_at: string | null;
  recipient_user_id?: string | null;
}

export default function DeliveryAnnouncementsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    fetchAnnouncements();
    // Mark all as read when opening this screen
    AsyncStorage.setItem('delivery_announcements_last_read', new Date().toISOString());

    // Real-time subscription
    const channel = supabase
      .channel('delivery-announcements')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'announcements' },
        (payload) => {
          const incoming = payload.new as Announcement;
          const nowIso = new Date().toISOString();
          if (incoming.expires_at && incoming.expires_at <= nowIso) return;

          setAnnouncements((prev) => {
            const exists = prev.some((a) => a.id === incoming.id);
            if (exists) return prev;
            return [incoming, ...prev]
              .filter((a) => !a.expires_at || a.expires_at > nowIso)
              .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchAnnouncements = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from('announcements')
        .select('*')
        .or(`recipient_user_id.is.null,recipient_user_id.eq.${user.id}`)
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAnnouncements(data || []);
    } catch (error: any) {
      console.error('Error fetching announcements:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchAnnouncements();
  };

  const getAnnouncementColor = (type: string) => {
    switch (type) {
      case 'urgent':
        return { bg: '#fee2e2', border: '#ef4444', icon: '#dc2626', text: '#991b1b' };
      case 'warning':
        return { bg: '#fef3c7', border: '#f59e0b', icon: '#d97706', text: '#92400e' };
      default:
        return { bg: '#ecfdf5', border: PRIMARY_GREEN, icon: PRIMARY_GREEN, text: '#065f46' };
    }
  };

  const getAnnouncementIcon = (type: string, colors: any) => {
    switch (type) {
      case 'urgent':
        return <AlertCircle size={22} color={colors.icon} strokeWidth={2.5} />;
      case 'warning':
        return <Bell size={22} color={colors.icon} strokeWidth={2.5} />;
      default:
        return <Info size={22} color={colors.icon} strokeWidth={2.5} />;
    }
  };

  const formatDate = (dateString: string) => {
    try {
      return formatDistanceToNow(new Date(dateString), { addSuffix: true });
    } catch {
      return format(new Date(dateString), 'MMM d, yyyy');
    }
  };

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor="#f8fafc">
        <Spinner size="large" color={PRIMARY_GREEN} />
        <Text marginTop="$4" color="#64748b" fontSize={15}>Loading announcements...</Text>
      </YStack>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <YStack flex={1} backgroundColor="#f8fafc">
        {/* Header */}
        <LinearGradient
          colors={['#1e5c44', '#2b805c']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.header, { paddingTop: insets.top + 12 }]}
        >
          <XStack alignItems="center" gap="$3" marginBottom="$3">
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.back();
              }}
              style={styles.backButton}
              activeOpacity={0.7}
            >
              <ArrowLeft size={24} color="white" />
            </TouchableOpacity>
            <YStack flex={1}>
              <Text fontSize={26} fontWeight="900" color="white" letterSpacing={-0.5}>
                Announcements
              </Text>
              <XStack alignItems="center" gap="$2" marginTop="$1">
                <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.6)' }} />
                <Text fontSize={13} color="white" opacity={0.85} fontWeight="600">
                  {announcements.length} {announcements.length === 1 ? 'announcement' : 'announcements'}
                </Text>
              </XStack>
            </YStack>
          </XStack>
        </LinearGradient>

        {/* Announcements List */}
        <ScrollView
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY_GREEN} />
          }
          showsVerticalScrollIndicator={false}
        >
          <YStack padding="$4" gap="$3" paddingBottom="$8">
            {announcements.length === 0 ? (
              <View style={styles.emptyState}>
                <View style={styles.emptyIconContainer}>
                  <Bell size={48} color={PRIMARY_GREEN} />
                </View>
                <Text fontSize={22} fontWeight="800" color="#1e293b" marginTop="$5" letterSpacing={-0.3}>
                  No Announcements
                </Text>
                <Text fontSize={15} color="#64748b" textAlign="center" marginTop="$2.5" lineHeight={22} paddingHorizontal="$6">
                  You're all caught up! Check back later for updates and important notifications.
                </Text>
              </View>
            ) : (
              announcements.map((announcement) => {
                const colors = getAnnouncementColor(announcement.type);
                return (
                  <TouchableOpacity
                    key={announcement.id}
                    activeOpacity={0.7}
                    onPress={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)}
                  >
                    <View
                      style={[
                        styles.announcementCard,
                        {
                          backgroundColor: colors.bg,
                          borderLeftColor: colors.border,
                        },
                      ]}
                    >
                      <XStack gap="$3" alignItems="flex-start">
                        {/* Icon Container */}
                        <View
                          style={[
                            styles.iconContainer,
                            { backgroundColor: colors.border + '15' },
                          ]}
                        >
                          {getAnnouncementIcon(announcement.type, colors)}
                        </View>

                        {/* Content */}
                        <YStack flex={1} gap="$2">
                          {/* Header */}
                          <XStack justifyContent="space-between" alignItems="flex-start" gap="$2">
                            <Text fontSize={17} fontWeight="800" color="#1e293b" letterSpacing={-0.3} flex={1}>
                              {announcement.title}
                            </Text>
                            <View
                              style={[
                                styles.typeBadge,
                                { backgroundColor: colors.border + '20', borderColor: colors.border + '40' },
                              ]}
                            >
                              <Text fontSize={10} fontWeight="800" color={colors.icon} letterSpacing={0.5}>
                                {announcement.type.toUpperCase()}
                              </Text>
                            </View>
                          </XStack>

                          {/* Message */}
                          <Text fontSize={14} color="#475569" lineHeight={20} fontWeight="500">
                            {announcement.message}
                          </Text>

                          {/* Footer */}
                          <XStack gap="$3" marginTop="$1" flexWrap="wrap">
                            <XStack alignItems="center" gap="$1.5">
                              <Calendar size={12} color="#94a3b8" />
                              <Text fontSize={11} color="#64748b" fontWeight="600">
                                {formatDate(announcement.created_at)}
                              </Text>
                            </XStack>
                            {announcement.expires_at && (
                              <>
                                <View style={styles.dotSeparator} />
                                <Text fontSize={11} color="#64748b" fontWeight="600">
                                  Expires {formatDistanceToNow(new Date(announcement.expires_at), { addSuffix: true })}
                                </Text>
                              </>
                            )}
                          </XStack>
                        </YStack>
                      </XStack>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </YStack>
        </ScrollView>
      </YStack>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingBottom: 24,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 8,
  },
  backButton: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 80,
    paddingHorizontal: 32,
  },
  emptyIconContainer: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: PRIMARY_GREEN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  announcementCard: {
    borderRadius: 16,
    padding: 18,
    borderLeftWidth: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  dotSeparator: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#cbd5e1',
    alignSelf: 'center',
  },
});
