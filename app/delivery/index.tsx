import { useState, useEffect } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, Alert, StyleSheet, View } from 'react-native';
import { YStack, XStack, Text, Spinner } from 'tamagui';
import { Truck, Package, Clock, MapPin, Calendar, TrendingUp, CheckCircle2, ArrowLeft } from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { format } from 'date-fns';
import * as Haptics from 'expo-haptics';

const PRIMARY_GREEN = '#2b805c';

interface DeliveryOrder {
  id: string;
  order_number: string;
  status: string;
  delivery_date: string;
  total_items: number;
  items_description: string;
  store: {
    store_name: string;
    address: string;
    city: string | null;
  };
  special_instructions: string | null;
  created_at: string;
}

export default function DeliveryDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string>('today');

  // Stats
  const [stats, setStats] = useState({
    today: 0,
    pending: 0,
    in_transit: 0,
    completed: 0,
  });

  useEffect(() => {
    fetchDeliveries();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchDeliveries = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'Please log in to view deliveries');
        router.replace('/');
        return;
      }

      // Get the user's integer ID from the users table
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id')
        .eq('email', user.email)
        .single();

      if (userError || !userData) {
        throw new Error('User not found in system');
      }

      const { data, error } = await supabase
        .from('delivery_orders')
        .select(`
          *,
          store:surveys!survey_id (
            store_name,
            address,
            city
          )
        `)
        .eq('assigned_to', userData.id)
        .order('delivery_date', { ascending: true })
        .order('created_at', { ascending: false });

      if (error) throw error;

      const ordersData = ((data as any[]) || []).filter((o: any) => o.store !== null && o.store !== undefined);
      setOrders(ordersData);

      // Calculate stats
      const today = new Date().toISOString().split('T')[0];
      const statsData = {
        today: ordersData.filter(o => o.delivery_date === today && o.status !== 'DELIVERED').length,
        pending: ordersData.filter(o => o.status === 'ASSIGNED').length,
        in_transit: ordersData.filter(o => o.status === 'IN_TRANSIT').length,
        completed: ordersData.filter(o => o.status === 'DELIVERED').length,
      };
      setStats(statsData);
    } catch (error: any) {
      console.error('Error fetching deliveries:', error);
      Alert.alert('Error', error.message || 'Failed to load deliveries');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchDeliveries();
  };

  const getStatusInfo = (status: string) => {
    switch (status) {
      case 'ASSIGNED':
        return { label: 'Pending', color: '#f59e0b', bgColor: '#fef3c7' };
      case 'IN_TRANSIT':
        return { label: 'In Transit', color: '#8b5cf6', bgColor: '#ede9fe' };
      case 'DELIVERED':
        return { label: 'Delivered', color: '#10b981', bgColor: '#d1fae5' };
      case 'FAILED':
        return { label: 'Failed', color: '#ef4444', bgColor: '#fee2e2' };
      default:
        return { label: status, color: '#6b7280', bgColor: '#f3f4f6' };
    }
  };

  const filteredOrders = orders.filter(order => {
    const today = new Date().toISOString().split('T')[0];

    if (selectedFilter === 'today') {
      return order.delivery_date === today && order.status !== 'DELIVERED';
    }
    if (selectedFilter === 'all') return order.status !== 'DELIVERED';
    return order.status === selectedFilter;
  });

  const filters = [
    { key: 'today', label: 'Today', icon: Calendar },
    { key: 'all', label: 'Active', icon: TrendingUp },
    { key: 'ASSIGNED', label: 'Pending', icon: Clock },
    { key: 'IN_TRANSIT', label: 'In Transit', icon: Truck },
    { key: 'DELIVERED', label: 'Completed', icon: CheckCircle2 },
  ];

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor="#f8fafc">
        <Spinner size="large" color={PRIMARY_GREEN} />
        <Text marginTop="$4" color="#64748b" fontSize={15}>Loading deliveries...</Text>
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
          style={[styles.header, { paddingTop: insets.top + 20 }]}
        >
          {/* Back Button */}
          <TouchableOpacity
            style={[styles.backButton, { top: insets.top + 16 }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
            activeOpacity={0.8}
          >
            <ArrowLeft size={24} color="white" />
          </TouchableOpacity>

          <YStack gap="$2" marginBottom="$6">
            <Text fontSize={34} fontWeight="900" color="white" letterSpacing={-1}>
              My Deliveries
            </Text>
            <XStack alignItems="center" gap="$2">
              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.6)' }} />
              <Text fontSize={15} color="white" opacity={0.85} fontWeight="600">
                {orders.length} {orders.length === 1 ? 'order' : 'orders'} assigned
              </Text>
            </XStack>
          </YStack>

          {/* Stats Cards */}
          <XStack gap="$3">
            <View style={styles.statCard}>
              <YStack gap="$2">
                <XStack alignItems="center" gap="$2">
                  <View style={styles.statDot} />
                  <Text fontSize={11} color="white" opacity={0.85} fontWeight="600" letterSpacing={0.5}>
                    TODAY
                  </Text>
                </XStack>
                <Text fontSize={32} fontWeight="900" color="white" letterSpacing={-1}>
                  {stats.today}
                </Text>
              </YStack>
            </View>

            <View style={styles.statCard}>
              <YStack gap="$2">
                <XStack alignItems="center" gap="$2">
                  <View style={[styles.statDot, { backgroundColor: '#a78bfa' }]} />
                  <Text fontSize={11} color="white" opacity={0.85} fontWeight="600" letterSpacing={0.5}>
                    IN TRANSIT
                  </Text>
                </XStack>
                <Text fontSize={32} fontWeight="900" color="white" letterSpacing={-1}>
                  {stats.in_transit}
                </Text>
              </YStack>
            </View>

            <View style={styles.statCard}>
              <YStack gap="$2">
                <XStack alignItems="center" gap="$2">
                  <View style={[styles.statDot, { backgroundColor: '#34d399' }]} />
                  <Text fontSize={11} color="white" opacity={0.85} fontWeight="600" letterSpacing={0.5}>
                    DONE
                  </Text>
                </XStack>
                <Text fontSize={32} fontWeight="900" color="white" letterSpacing={-1}>
                  {stats.completed}
                </Text>
              </YStack>
            </View>
          </XStack>
        </LinearGradient>

        {/* Filters */}
        <View style={styles.filtersContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16 }}
          >
            <XStack gap="$3">
              {filters.map((filter) => {
                const Icon = filter.icon;
                const isSelected = selectedFilter === filter.key;
                return (
                  <TouchableOpacity
                    key={filter.key}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedFilter(filter.key);
                    }}
                    style={styles.filterChip}
                    activeOpacity={0.7}
                  >
                    <View style={[
                      styles.filterChipInner,
                      isSelected && styles.filterChipActive
                    ]}>
                      <Icon size={18} color={isSelected ? PRIMARY_GREEN : '#64748b'} />
                      <Text
                        fontSize={13}
                        fontWeight={isSelected ? '800' : '600'}
                        color={isSelected ? PRIMARY_GREEN : '#64748b'}
                      >
                        {filter.label}
                      </Text>
                    </View>
                    {isSelected && <View style={styles.filterChipActiveBar} />}
                  </TouchableOpacity>
                );
              })}
            </XStack>
          </ScrollView>
        </View>

        {/* Orders List */}
        <ScrollView
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY_GREEN} />
          }
          showsVerticalScrollIndicator={false}
        >
          <YStack padding="$4" gap="$3" paddingBottom="$8">
            {filteredOrders.length === 0 ? (
              <View style={styles.emptyState}>
                <View style={styles.emptyIconContainer}>
                  <Package size={48} color={PRIMARY_GREEN} />
                </View>
                <Text fontSize={22} fontWeight="800" color="#1e293b" marginTop="$5" letterSpacing={-0.3}>
                  No Deliveries
                </Text>
                <Text fontSize={15} color="#64748b" textAlign="center" marginTop="$2.5" lineHeight={22} paddingHorizontal="$6">
                  {selectedFilter === 'today'
                    ? "You don't have any deliveries scheduled for today"
                    : selectedFilter === 'all'
                    ? 'All your active deliveries will appear here'
                    : `No ${filters.find(f => f.key === selectedFilter)?.label.toLowerCase()} deliveries`}
                </Text>
              </View>
            ) : (
              filteredOrders.map((order) => {
                const statusInfo = getStatusInfo(order.status);
                const isToday = order.delivery_date === new Date().toISOString().split('T')[0];

                return (
                  <TouchableOpacity
                    key={order.id}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push(`/delivery/${order.id}`);
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={styles.orderCard}>
                      {/* Header */}
                      <XStack justifyContent="space-between" alignItems="center" marginBottom="$3">
                        <Text fontSize={18} fontWeight="800" color="#1e293b" letterSpacing={-0.3}>
                          {order.order_number}
                        </Text>
                        <View style={[
                          styles.statusBadge,
                          {
                            backgroundColor: statusInfo.bgColor,
                            borderWidth: 1,
                            borderColor: statusInfo.color + '30'
                          }
                        ]}>
                          <Text fontSize={11} fontWeight="800" color={statusInfo.color} letterSpacing={0.3}>
                            {statusInfo.label.toUpperCase()}
                          </Text>
                        </View>
                      </XStack>

                      {/* Store Info */}
                      <View style={styles.storeInfoContainer}>
                        <MapPin size={18} color={PRIMARY_GREEN} />
                        <YStack flex={1}>
                          <Text fontSize={16} fontWeight="700" color="#1e293b">
                            {order.store.store_name}
                          </Text>
                          <Text fontSize={13} color="#64748b" lineHeight={18} marginTop="$0.5">
                            {order.store.city || order.store.address}
                          </Text>
                        </YStack>
                      </View>

                      {/* Footer Info */}
                      <XStack gap="$4" marginTop="$3" paddingTop="$3" borderTopWidth={1} borderTopColor="#f1f5f9">
                        {isToday && (
                          <View style={styles.todayBadgeNew}>
                            <Calendar size={13} color="#dc2626" />
                            <Text fontSize={11} fontWeight="800" color="#dc2626" letterSpacing={0.3}>
                              TODAY
                            </Text>
                          </View>
                        )}
                        <XStack alignItems="center" gap="$1.5">
                          <Calendar size={14} color="#94a3b8" />
                          <Text fontSize={12} color="#64748b" fontWeight="600">
                            {format(new Date(order.delivery_date), 'MMM d')}
                          </Text>
                        </XStack>
                        <XStack alignItems="center" gap="$1.5">
                          <Package size={14} color="#94a3b8" />
                          <Text fontSize={12} color="#64748b" fontWeight="600">
                            {order.total_items} items
                          </Text>
                        </XStack>
                      </XStack>

                      {/* Special Instructions */}
                      {order.special_instructions && (
                        <View style={styles.instructionsBadge}>
                          <Text fontSize={11} fontWeight="700" color="#92400e">
                            ⚠️ {order.special_instructions}
                          </Text>
                        </View>
                      )}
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
    paddingBottom: 28,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 8,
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
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 16,
    padding: 16,
    minHeight: 85,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  statDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#fb923c',
  },
  filtersContainer: {
    backgroundColor: '#ffffff',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  filterChip: {
    alignItems: 'center',
  },
  filterChipInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  filterChipActive: {
    backgroundColor: 'rgba(43, 128, 92, 0.08)',
    borderRadius: 10,
  },
  filterChipActiveBar: {
    height: 3,
    backgroundColor: PRIMARY_GREEN,
    borderRadius: 2,
    marginTop: 4,
    width: '100%',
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
  orderCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  storeInfoContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 12,
  },
  todayBadgeNew: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fee2e2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  instructionsBadge: {
    backgroundColor: '#fef3c7',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fde68a',
    marginTop: 12,
  },
});
