import { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, TouchableOpacity } from 'react-native';
import { Text, YStack, XStack } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { Bell, Calendar, AlertCircle, ArrowLeft } from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';

// Mock announcement data - replace with actual API call later
interface Announcement {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'urgent';
  created_at: string;
  created_by: string;
}

export default function AnnouncementScreen() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  const fetchAnnouncements = async () => {
    try {
      // TODO: Replace with actual Supabase query
      // Mock data for now
      const mockData: Announcement[] = [
        {
          id: '1',
          title: 'Welcome to AgentOps',
          message: 'Thank you for using AgentOps mobile app. Start surveying stores to help grow our business!',
          type: 'info',
          created_at: new Date().toISOString(),
          created_by: 'Admin',
        },
        {
          id: '2',
          title: 'Weekly Target Reminder',
          message: 'Please ensure you complete at least 20 store surveys this week. Keep up the good work!',
          type: 'warning',
          created_at: new Date(Date.now() - 86400000).toISOString(), // 1 day ago
          created_by: 'Admin',
        },
      ];

      setAnnouncements(mockData);
    } catch (error: any) {
      console.error('Error fetching announcements:', error.message);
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
        return {
          bg: '#FEE2E2',
          border: '#EF4444',
          icon: '#DC2626',
        };
      case 'warning':
        return {
          bg: '#FEF3C7',
          border: '#F59E0B',
          icon: '#D97706',
        };
      default:
        return {
          bg: '#DBEAFE',
          border: '#3B82F6',
          icon: '#2563EB',
        };
    }
  };

  const getAnnouncementIcon = (type: string) => {
    const colors = getAnnouncementColor(type);
    switch (type) {
      case 'urgent':
        return <AlertCircle size={24} color={colors.icon} />;
      case 'warning':
        return <Bell size={24} color={colors.icon} />;
      default:
        return <Bell size={24} color={colors.icon} />;
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffHours < 1) return 'Just now';
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const renderAnnouncement = ({ item }: { item: Announcement }) => {
    const colors = getAnnouncementColor(item.type);
    return (
      <TouchableOpacity activeOpacity={0.7}>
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
            <View style={styles.iconContainer}>{getAnnouncementIcon(item.type)}</View>

            <YStack flex={1} gap="$2">
              <Text fontSize="$5" fontWeight="700" color="$gray12">
                {item.title}
              </Text>
              <Text fontSize="$3" color="$gray11" lineHeight={20}>
                {item.message}
              </Text>
              <XStack gap="$3" alignItems="center" marginTop="$2">
                <XStack gap="$1" alignItems="center">
                  <Calendar size={14} color="#64748B" />
                  <Text fontSize="$2" color="$gray9">
                    {formatDate(item.created_at)}
                  </Text>
                </XStack>
                <Text fontSize="$2" color="$gray9">
                  • By {item.created_by}
                </Text>
              </XStack>
            </YStack>
          </XStack>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <LinearGradient colors={['#0F172A', '#1E293B', '#334155']} style={styles.gradient}>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#38BDF8" />
            <Text fontSize="$4" color="white" marginTop="$4">
              Loading announcements...
            </Text>
          </View>
        </LinearGradient>
      </View>
    );
  }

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
          <View style={styles.headerIcon}>
            <Bell size={28} color="#FFFFFF" />
          </View>
          <Text fontSize={24} fontWeight="bold" style={styles.headerTitle}>
            Announcements
          </Text>
          <Text fontSize={14} style={styles.headerSubtitle}>
            Stay updated with the latest news
          </Text>
        </View>
      </LinearGradient>

      {/* Announcements List */}
      <View style={styles.listContainer}>
        {announcements.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Bell size={48} color="#64748B" />
            </View>
            <Text fontSize={20} fontWeight="bold" style={styles.emptyTitle}>
              No Announcements
            </Text>
            <Text fontSize={16} style={styles.emptySubtitle}>
              You're all caught up! Check back later for updates.
            </Text>
          </View>
        ) : (
          <FlatList
            data={announcements}
            renderItem={renderAnnouncement}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#0F172A']} />}
          />
        )}
      </View>
    </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  gradient: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    height: '20%',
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
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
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
  listContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    marginTop: -30,
    paddingTop: 20,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  announcementCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  iconContainer: {
    marginTop: 2,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingTop: 60,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#F1F5F9',
    marginBottom: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#0F172A',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    color: '#64748B',
    textAlign: 'center',
  },
});
