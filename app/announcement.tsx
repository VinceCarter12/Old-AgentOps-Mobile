import { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, TouchableOpacity, Animated } from 'react-native';
import { Text, YStack, XStack } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { Bell, Calendar, AlertCircle, ArrowLeft, Clock, User, CheckCircle2, Info } from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';
import { supabase } from '../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

interface Announcement {
  id: string;
  title: string;
  content: string;
  message?: string; // Keep for backward compatibility
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  type?: 'info' | 'warning' | 'urgent';
  created_at: string;
  created_by: number;
  expires_at: string | null;
  target: string;
  timestamp: string;
  requires_acknowledgment: boolean;
  user_acknowledged?: boolean;
  user?: {
    name: string;
    email: string;
  };
}

const THEME = {
  primary: '#58a375',
  primaryDark: '#2f6b4b',
  background: '#F8FAFC',
  cardBg: '#FFFFFF',
  text: {
    primary: '#0F172A',
    secondary: '#64748B',
    tertiary: '#94A3B8',
  },
  urgent: {
    bg: '#FEF2F2',
    border: '#DC2626',
    text: '#991B1B',
    badge: '#FEE2E2',
  },
  high: {
    bg: '#FFFBEB',
    border: '#F59E0B',
    text: '#92400E',
    badge: '#FEF3C7',
  },
  medium: {
    bg: '#EFF6FF',
    border: '#3B82F6',
    text: '#1E40AF',
    badge: '#DBEAFE',
  },
  low: {
    bg: '#F0FDF4',
    border: '#10B981',
    text: '#065F46',
    badge: '#D1FAE5',
  },
};

export default function AnnouncementScreen() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [readAnnouncements, setReadAnnouncements] = useState<Set<string>>(new Set());
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isOnline = useNetworkStatus();

  useEffect(() => {
    fetchAnnouncements();
    loadReadAnnouncements();
    // Mark all as read when opening this screen
    AsyncStorage.setItem('announcements_last_read', new Date().toISOString());

    // Only subscribe to real-time updates when online
    if (isOnline) {
      const channel = supabase
        .channel('announcements-mobile')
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
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const loadReadAnnouncements = async () => {
    try {
      const stored = await AsyncStorage.getItem('read_announcements');
      if (stored) {
        setReadAnnouncements(new Set(JSON.parse(stored)));
      }
    } catch (error) {
      console.error('Error loading read announcements:', error);
    }
  };

  const markAsRead = async (id: string) => {
    const updated = new Set(readAnnouncements);
    updated.add(id);
    setReadAnnouncements(updated);
    try {
      await AsyncStorage.setItem('read_announcements', JSON.stringify(Array.from(updated)));
    } catch (error) {
      console.error('Error saving read status:', error);
    }
  };

  const fetchAnnouncements = async () => {
    // Check network status FIRST before any Supabase calls
    if (!isOnline) {
      // Load from cache when offline (no error logging - this is expected)
      try {
        const cachedAnnouncements = await AsyncStorage.getItem('cached_announcements');
        if (cachedAnnouncements) {
          const parsedAnnouncements = JSON.parse(cachedAnnouncements);
          setAnnouncements(parsedAnnouncements);
        } else {
          setAnnouncements([]);
        }
      } catch {
        // Silent failure - expected when offline
        setAnnouncements([]);
      }
      setLoading(false);
      setRefreshing(false);
      return;
    }

    // Only proceed with network calls if online
    try {
      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from('announcements')
        .select(`
          *,
          user:users!created_by (
            name,
            email
          )
        `)
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAnnouncements(data || []);
      // Cache announcements data
      try {
        await AsyncStorage.setItem('cached_announcements', JSON.stringify(data || []));
      } catch {
        // Silent - caching is optional
      }
    } catch {
      // Load from cache on error
      try {
        const cachedAnnouncements = await AsyncStorage.getItem('cached_announcements');
        if (cachedAnnouncements) {
          const parsedAnnouncements = JSON.parse(cachedAnnouncements);
          setAnnouncements(parsedAnnouncements);
        } else {
          setAnnouncements([]);
        }
      } catch {
        // Silent - cache may not exist yet
        setAnnouncements([]);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    if (!isOnline) {
      setRefreshing(false);
      return;
    }
    setRefreshing(true);
    fetchAnnouncements();
  };

  // Map priority to theme
  const getPriorityTheme = (priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT') => {
    switch (priority) {
      case 'URGENT':
        return THEME.urgent;
      case 'HIGH':
        return THEME.high;
      case 'MEDIUM':
        return THEME.medium;
      case 'LOW':
      default:
        return THEME.low;
    }
  };

  const getPriorityIcon = (priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT') => {
    const theme = getPriorityTheme(priority);
    switch (priority) {
      case 'URGENT':
        return <AlertCircle size={20} color={theme.border} strokeWidth={2.5} />;
      case 'HIGH':
        return <AlertCircle size={20} color={theme.border} strokeWidth={2} />;
      case 'MEDIUM':
        return <Info size={20} color={theme.border} />;
      case 'LOW':
      default:
        return <CheckCircle2 size={20} color={theme.border} />;
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMinutes < 1) return 'Just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
  };

  const formatFullDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const AnimatedCard = ({ item, index }: { item: Announcement; index: number }) => {
    const [scaleAnim] = useState(new Animated.Value(0));
    const [fadeAnim] = useState(new Animated.Value(0));

    useEffect(() => {
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          delay: index * 50,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          delay: index * 50,
          duration: 400,
          useNativeDriver: true,
        }),
      ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const theme = getPriorityTheme(item.priority);
    const messageBody = item.content || item.message || '';
    const creatorName = item.user?.name || 'Admin';
    const isRead = readAnnouncements.has(item.id);

    return (
      <Animated.View
        style={[
          {
            transform: [{ scale: scaleAnim }],
            opacity: fadeAnim,
          },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => markAsRead(item.id)}
        >
          <View
            style={[
              styles.announcementCard,
              {
                backgroundColor: THEME.cardBg,
                borderLeftColor: theme.border,
                borderLeftWidth: 4,
                opacity: isRead ? 0.85 : 1,
              },
            ]}
          >
            {/* Priority Badge - Top Right */}
            <View style={[styles.priorityBadge, { backgroundColor: theme.badge }]}>
              <XStack gap={4} alignItems="center">
                {getPriorityIcon(item.priority)}
                <Text fontSize={11} fontWeight="700" color={theme.text} letterSpacing={0.5}>
                  {item.priority}
                </Text>
              </XStack>
            </View>

            {/* Unread Indicator */}
            {!isRead && (
              <View style={[styles.unreadDot, { backgroundColor: theme.border }]} />
            )}

            <YStack gap={12}>
              {/* Title */}
              <Text
                fontSize={17}
                fontWeight="700"
                color={THEME.text.primary}
                lineHeight={24}
                numberOfLines={2}
              >
                {item.title}
              </Text>

              {/* Content */}
              <Text
                fontSize={15}
                color={THEME.text.secondary}
                lineHeight={22}
                numberOfLines={3}
              >
                {messageBody}
              </Text>

              {/* Metadata Footer */}
              <View style={styles.divider} />

              <XStack justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={8}>
                {/* Left: Author & Date */}
                <YStack gap={4}>
                  <XStack gap={6} alignItems="center">
                    <User size={14} color={THEME.text.tertiary} />
                    <Text fontSize={13} color={THEME.text.tertiary} fontWeight="500">
                      {creatorName}
                    </Text>
                  </XStack>
                  <XStack gap={6} alignItems="center">
                    <Clock size={14} color={THEME.text.tertiary} />
                    <Text fontSize={13} color={THEME.text.tertiary}>
                      {formatFullDate(item.created_at)}
                    </Text>
                  </XStack>
                </YStack>

                {/* Right: Target & Expiry */}
                <YStack gap={4} alignItems="flex-end">
                  {item.target && item.target !== 'All' && (
                    <View style={[styles.targetBadge, { borderColor: theme.border }]}>
                      <Text fontSize={11} color={theme.text} fontWeight="600">
                        {item.target}
                      </Text>
                    </View>
                  )}
                  {item.expires_at && (
                    <XStack gap={4} alignItems="center">
                      <Calendar size={12} color="#EF4444" />
                      <Text fontSize={11} color="#EF4444" fontWeight="600">
                        Expires {formatDate(item.expires_at)}
                      </Text>
                    </XStack>
                  )}
                </YStack>
              </XStack>
            </YStack>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  if (loading) {
    return (
      <YStack
        flex={1}
        justifyContent="center"
        alignItems="center"
        backgroundColor={THEME.background}
      >
        <ActivityIndicator size="large" color={THEME.primary} />
        <Text
          marginTop="$4"
          color={THEME.text.secondary}
          fontSize="$5"
          fontWeight="600"
        >
          Loading Announcements...
        </Text>
      </YStack>
    );
  }

  const unreadCount = announcements.filter((a) => !readAnnouncements.has(a.id)).length;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.container}>
        {/* Modern Header with Gradient */}
        <LinearGradient
          colors={['#1a1817', '#2d4a3e', '#58a375']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}
        >
          {/* Back Button */}
          <TouchableOpacity
            style={[styles.backButton, { top: insets.top + 16 }]}
            onPress={() => router.back()}
            activeOpacity={0.8}
          >
            <ArrowLeft size={22} color="#FFFFFF" strokeWidth={2.5} />
          </TouchableOpacity>

          <View style={styles.headerContent}>
            {/* Icon with Badge */}
            <View style={styles.headerIconContainer}>
              <View style={styles.headerIcon}>
                <Bell size={32} color="#FFFFFF" strokeWidth={2} />
              </View>
              {unreadCount > 0 && (
                <View style={styles.headerBadge}>
                  <Text fontSize={11} fontWeight="800" color="#FFFFFF">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Text>
                </View>
              )}
            </View>

            <Text fontSize={28} fontWeight="800" style={styles.headerTitle}>
              Announcements
            </Text>
            <Text fontSize={15} style={styles.headerSubtitle}>
              {unreadCount > 0
                ? `${unreadCount} new announcement${unreadCount > 1 ? 's' : ''}`
                : 'You\'re all caught up!'}
            </Text>
          </View>
        </LinearGradient>

        {/* Content Area */}
        <View style={styles.listContainer}>
          {announcements.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconContainer}>
                <Bell size={56} color={THEME.primaryDark} strokeWidth={1.5} />
              </View>
              <Text fontSize={24} fontWeight="800" style={styles.emptyTitle}>
                No Announcements
              </Text>
              <Text fontSize={16} style={styles.emptySubtitle}>
                You&apos;re all caught up! Check back later for updates.
              </Text>
            </View>
          ) : (
            <FlatList
              data={announcements}
              renderItem={({ item, index }) => <AnimatedCard item={item} index={index} />}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  colors={[THEME.primary]}
                  tintColor={THEME.primary}
                  progressBackgroundColor="#FFFFFF"
                />
              }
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
    backgroundColor: THEME.background,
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
    paddingTop: 60,
    paddingBottom: 40,
    position: 'relative',
  },
  backButton: {
    position: 'absolute',
    left: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    backdropFilter: 'blur(10px)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  headerContent: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  headerIconContainer: {
    position: 'relative',
    marginBottom: 16,
  },
  headerIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(88, 163, 117, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  headerBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
    borderWidth: 3,
    borderColor: '#2d4a3e',
  },
  headerTitle: {
    color: '#FFFFFF',
    marginBottom: 6,
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.75)',
    fontWeight: '500',
  },
  listContainer: {
    flex: 1,
    backgroundColor: THEME.background,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: -32,
    paddingTop: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 12,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  announcementCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    position: 'relative',
  },
  priorityBadge: {
    position: 'absolute',
    top: 16,
    right: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    zIndex: 1,
  },
  unreadDot: {
    position: 'absolute',
    top: 20,
    left: 8,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 4,
  },
  targetBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 48,
    paddingTop: 80,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#F1F5F9',
    marginBottom: 24,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  emptyTitle: {
    color: THEME.text.primary,
    marginBottom: 12,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  emptySubtitle: {
    color: THEME.text.secondary,
    textAlign: 'center',
    lineHeight: 24,
  },
});
