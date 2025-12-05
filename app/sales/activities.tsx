import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, StyleSheet, View, RefreshControl } from 'react-native';
import { Text, YStack, XStack, Spinner } from 'tamagui';
import { useRouter } from 'expo-router';
import {
  ClipboardList,
  Phone,
  Mail,
  FileText,
  UserPlus,
  Share2,
  MessageCircle,
  Calendar,
  Car,
  Package,
  Palette,
  ShoppingCart,
  Users,
  AlertCircle,
  Truck,
  ChevronRight,
  Plus,
} from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { supabase } from '../../lib/supabase';

// Activity types with icons and colors
const ACTIVITY_TYPES = [
  {
    type: 'Cold Calling',
    icon: Phone,
    color: '#3b82f6',
    bgColor: '#dbeafe',
    description: 'Making calls to prospective clients',
  },
  {
    type: 'Cold Email',
    icon: Mail,
    color: '#8b5cf6',
    bgColor: '#ede9fe',
    description: 'Sending emails to potential customers',
  },
  {
    type: 'Preparation of Quotation',
    icon: FileText,
    color: '#10b981',
    bgColor: '#d1fae5',
    description: 'Creating price quotes for clients',
  },
  {
    type: 'Follow up on clients',
    icon: UserPlus,
    color: '#f59e0b',
    bgColor: '#fef3c7',
    description: 'Following up with existing clients',
  },
  {
    type: 'Reviving of dormant clients',
    icon: Users,
    color: '#ef4444',
    bgColor: '#fee2e2',
    description: 'Re-engaging inactive customers',
  },
  {
    type: 'Prospecting of clients via Social Media',
    icon: Share2,
    color: '#06b6d4',
    bgColor: '#cffafe',
    description: 'Finding leads through social platforms',
  },
  {
    type: 'Replying to inquiries on both email and calls',
    icon: MessageCircle,
    color: '#8b5cf6',
    bgColor: '#ede9fe',
    description: 'Responding to customer queries',
  },
  {
    type: 'Preparation of to do list for the following week',
    icon: ClipboardList,
    color: '#6366f1',
    bgColor: '#e0e7ff',
    description: 'Planning next week\'s tasks',
  },
  {
    type: 'Reservation of vehicle/s',
    icon: Car,
    color: '#14b8a6',
    bgColor: '#ccfbf1',
    description: 'Booking vehicles for field work',
  },
  {
    type: 'Requesting for samples and marketing materials',
    icon: Package,
    color: '#f97316',
    bgColor: '#ffedd5',
    description: 'Ordering samples and promo items',
  },
  {
    type: 'Request for design for new PL clients',
    icon: Palette,
    color: '#ec4899',
    bgColor: '#fce7f3',
    description: 'Design requests for private label',
  },
  {
    type: 'Place Internal PO\'s to Sales Support',
    icon: ShoppingCart,
    color: '#10b981',
    bgColor: '#d1fae5',
    description: 'Creating internal purchase orders',
  },
  {
    type: 'Attend monthly Sales Comm',
    icon: Users,
    color: '#3b82f6',
    bgColor: '#dbeafe',
    description: 'Participating in sales meetings',
  },
  {
    type: 'Attend to walk in clients',
    icon: UserPlus,
    color: '#f59e0b',
    bgColor: '#fef3c7',
    description: 'Handling walk-in customers',
  },
  {
    type: 'Attend to issues/concerns of clients',
    icon: AlertCircle,
    color: '#ef4444',
    bgColor: '#fee2e2',
    description: 'Resolving client problems',
  },
  {
    type: 'Follow up on delivery',
    icon: Truck,
    color: '#14b8a6',
    bgColor: '#ccfbf1',
    description: 'Tracking delivery status',
  },
  {
    type: 'Follow up on samples',
    icon: Package,
    color: '#8b5cf6',
    bgColor: '#ede9fe',
    description: 'Checking sample status',
  },
  {
    type: 'Request for pricing on special blend/s',
    icon: FileText,
    color: '#06b6d4',
    bgColor: '#cffafe',
    description: 'Getting quotes for custom blends',
  },
];

interface Activity {
  id: string;
  activity_type: string;
  activity_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  notes: string;
  store_name: string | null;
  proof_photo_url: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  created_at: string;
}

export default function ActivitiesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchActivities();
  }, []);

  const fetchActivities = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('sales_activities')
        .select('*')
        .eq('sales_agent_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;

      setActivities(data || []);
    } catch (error: any) {
      console.error('Error fetching activities:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchActivities();
  };

  const handleActivityPress = (activityType: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: '/sales/add-activity',
      params: { activityType },
    });
  };

  const getActivityInfo = (type: string) => {
    return ACTIVITY_TYPES.find((a) => a.type === type) || ACTIVITY_TYPES[0];
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return { color: '#10b981', bgColor: '#d1fae5', text: 'Approved' };
      case 'REJECTED':
        return { color: '#ef4444', bgColor: '#fee2e2', text: 'Rejected' };
      default:
        return { color: '#f59e0b', bgColor: '#fef3c7', text: 'Pending' };
    }
  };

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor="#f8fafc">
        <Spinner size="large" color="#2b805c" />
        <Text marginTop="$4" color="#64748b" fontSize={15}>
          Loading activities...
        </Text>
      </YStack>
    );
  }

  return (
    <YStack flex={1} backgroundColor="#f8fafc">
      {/* Header */}
      <LinearGradient
        colors={['#1e5c44', '#2b805c']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, { paddingTop: insets.top + 20 }]}
      >
        <YStack gap="$1">
          <Text fontSize={28} fontWeight="800" color="white">
            Daily Activities
          </Text>
          <Text fontSize={15} color="white" opacity={0.9}>
            Log your daily sales activities
          </Text>
        </YStack>

        {/* Stats */}
        <XStack gap="$3" marginTop="$4">
          <View style={styles.statCard}>
            <Text fontSize={24} fontWeight="800" color="white">
              {activities.filter((a) => a.status === 'APPROVED').length}
            </Text>
            <Text fontSize={12} color="white" opacity={0.8}>
              Approved
            </Text>
          </View>
          <View style={styles.statCard}>
            <Text fontSize={24} fontWeight="800" color="white">
              {activities.filter((a) => a.status === 'PENDING').length}
            </Text>
            <Text fontSize={12} color="white" opacity={0.8}>
              Pending
            </Text>
          </View>
          <View style={styles.statCard}>
            <Text fontSize={24} fontWeight="800" color="white">
              {activities.length}
            </Text>
            <Text fontSize={12} color="white" opacity={0.8}>
              Total
            </Text>
          </View>
        </XStack>
      </LinearGradient>

      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2b805c" />
        }
        showsVerticalScrollIndicator={false}
      >
        <YStack padding="$4" gap="$4">
          {/* Activity Types Grid */}
          <YStack gap="$3">
            <Text fontSize={18} fontWeight="700" color="#1e293b">
              Select Activity Type
            </Text>

            {ACTIVITY_TYPES.map((activity) => {
              const Icon = activity.icon;
              return (
                <TouchableOpacity
                  key={activity.type}
                  onPress={() => handleActivityPress(activity.type)}
                  activeOpacity={0.7}
                  style={styles.activityCard}
                >
                  <XStack alignItems="center" gap="$3" flex={1}>
                    <View
                      style={[
                        styles.activityIcon,
                        { backgroundColor: activity.bgColor },
                      ]}
                    >
                      <Icon size={24} color={activity.color} />
                    </View>
                    <YStack flex={1}>
                      <Text fontSize={15} fontWeight="600" color="#1e293b">
                        {activity.type}
                      </Text>
                      <Text fontSize={13} color="#64748b" marginTop="$1">
                        {activity.description}
                      </Text>
                    </YStack>
                    <ChevronRight size={20} color="#94a3b8" />
                  </XStack>
                </TouchableOpacity>
              );
            })}
          </YStack>

          {/* Recent Activities */}
          {activities.length > 0 && (
            <YStack gap="$3" marginTop="$4">
              <Text fontSize={18} fontWeight="700" color="#1e293b">
                Recent Activities
              </Text>

              {activities.map((activity) => {
                const info = getActivityInfo(activity.activity_type);
                const Icon = info.icon;
                const statusInfo = getStatusColor(activity.status);

                return (
                  <View key={activity.id} style={styles.recentCard}>
                    <XStack alignItems="flex-start" gap="$3">
                      <View
                        style={[
                          styles.recentIcon,
                          { backgroundColor: info.bgColor },
                        ]}
                      >
                        <Icon size={20} color={info.color} />
                      </View>
                      <YStack flex={1}>
                        <Text fontSize={14} fontWeight="600" color="#1e293b">
                          {activity.activity_type}
                        </Text>
                        <Text fontSize={12} color="#64748b" marginTop="$1">
                          {new Date(activity.activity_date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                          {' • '}
                          {activity.start_time.slice(0, 5)} - {activity.end_time.slice(0, 5)}
                        </Text>
                        {activity.store_name && (
                          <Text fontSize={12} color="#64748b" marginTop="$1">
                            📍 {activity.store_name}
                          </Text>
                        )}
                      </YStack>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: statusInfo.bgColor },
                        ]}
                      >
                        <Text
                          fontSize={11}
                          fontWeight="700"
                          color={statusInfo.color}
                        >
                          {statusInfo.text}
                        </Text>
                      </View>
                    </XStack>
                  </View>
                );
              })}
            </YStack>
          )}

          {/* Bottom spacing */}
          <YStack height={20} />
        </YStack>
      </ScrollView>
    </YStack>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingBottom: 24,
    paddingHorizontal: 20,
  },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
  },
  activityCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  activityIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recentCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  recentIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
});
