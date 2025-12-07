import { useState, useEffect } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, Alert, StyleSheet, View } from 'react-native';
import { YStack, XStack, Text, Spinner } from 'tamagui';
import { Truck, Package, Clock, MapPin, Calendar, TrendingUp, CheckCircle2 } from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Stack } from 'expo-router';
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
  }, []);

  const fetchDeliveries = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'Please log in to view deliveries');
        router.replace('/');
        return;
      }

      const { data, error } = await supabase
        .from('delivery_orders')
        .select(`
          *,
          store:stores!store_id (
            store_name,
            address,
            city
          )
        `)
        .eq('assigned_to', user.id)
        .order('delivery_date', { ascending: true })
        .order('created_at', { ascending: false });

      if (error) throw error;

      const ordersData = (data as any[]) || [];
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
          <XStack justifyContent="space-between" alignItems="flex-start" marginBottom="$5">
            <YStack gap="$1">
              <Text fontSize={28} fontWeight="800" color="white">
                My Deliveries
              </Text>
              <Text fontSize={15} color="white" opacity={0.9}>
                {orders.length} {orders.length === 1 ? 'order' : 'orders'} assigned
              </Text>
            </YStack>
          </XStack>

          {/* Stats Cards */}
          <XStack gap="$2">
            <View style={styles.statCard}>
              <View style={[styles.statIconContainer, { backgroundColor: 'rgba(251, 146, 60, 0.2)' }]}>
                <Calendar size={16} color="white" />
              </View>
              <YStack flex={1}>
                <Text fontSize={20} fontWeight="800" color="white">
                  {stats.today}
                </Text>
                <Text fontSize={10} color="white" opacity={0.9}>
                  Today
                </Text>
              </YStack>
            </View>

            <View style={styles.statCard}>
              <View style={[styles.statIconContainer, { backgroundColor: 'rgba(139, 92, 246, 0.2)' }]}>
                <Truck size={16} color="white" />
              </View>
              <YStack flex={1}>
                <Text fontSize={20} fontWeight="800" color="white">
                  {stats.in_transit}
                </Text>
                <Text fontSize={10} color="white" opacity={0.9}>
                  In Transit
                </Text>
              </YStack>
            </View>

            <View style={styles.statCard}>
              <View style={[styles.statIconContainer, { backgroundColor: 'rgba(16, 185, 129, 0.2)' }]}>
                <CheckCircle2 size={16} color="white" />
              </View>
              <YStack flex={1}>
                <Text fontSize={20} fontWeight="800" color="white">
                  {stats.completed}
                </Text>
                <Text fontSize={10} color="white" opacity={0.9}>
                  Completed
                </Text>
              </YStack>
            </View>
          </XStack>
        </LinearGradient>

        {/* Filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 16 }}
        >
          <XStack gap="$2">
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
                  style={[
                    styles.filterButton,
                    isSelected && styles.filterButtonActive
                  ]}
                  activeOpacity={0.7}
                >
                  <Icon size={14} color={isSelected ? 'white' : '#64748b'} />
                  <Text
                    fontSize={13}
                    fontWeight="700"
                    color={isSelected ? 'white' : '#64748b'}
                  >
                    {filter.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </XStack>
        </ScrollView>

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
                  <Package size={40} color={PRIMARY_GREEN} />
                </View>
                <Text fontSize={20} fontWeight="700" color="#1e293b" marginTop="$4">
                  No Deliveries
                </Text>
                <Text fontSize={15} color="#64748b" textAlign="center" marginTop="$2">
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
                      <View style={[styles.statusBar, { backgroundColor: statusInfo.color }]} />

                      <View style={styles.cardContent}>
                        {/* Header */}
                        <XStack justifyContent="space-between" alignItems="flex-start" marginBottom="$3">
                          <YStack flex={1}>
                            <Text fontSize={17} fontWeight="700" color="#1e293b">
                              {order.order_number}
                            </Text>
                            {isToday && (
                              <View style={styles.todayBadge}>
                                <Calendar size={12} color="#dc2626" />
                                <Text fontSize={11} fontWeight="700" color="#dc2626">
                                  TODAY
                                </Text>
                              </View>
                            )}
                          </YStack>
                          <View style={[styles.statusBadge, { backgroundColor: statusInfo.bgColor }]}>
                            <Text fontSize={11} fontWeight="700" color={statusInfo.color}>
                              {statusInfo.label}
                            </Text>
                          </View>
                        </XStack>

                        {/* Store Info */}
                        <XStack alignItems="flex-start" gap="$2" marginBottom="$3">
                          <MapPin size={16} color="#64748b" style={{ marginTop: 2 }} />
                          <YStack flex={1}>
                            <Text fontSize={15} fontWeight="600" color="#374151">
                              {order.store.store_name}
                            </Text>
                            <Text fontSize={13} color="#64748b" lineHeight={18} marginTop="$1">
                              {order.store.city || order.store.address}
                            </Text>
                          </YStack>
                        </XStack>

                        {/* Footer */}
                        <XStack justifyContent="space-between" alignItems="center" paddingTop="$2" borderTopWidth={1} borderTopColor="#f1f5f9">
                          <XStack alignItems="center" gap="$1.5">
                            <Calendar size={14} color="#94a3b8" />
                            <Text fontSize={13} color="#64748b" fontWeight="500">
                              {format(new Date(order.delivery_date), 'MMM d, yyyy')}
                            </Text>
                          </XStack>
                          <XStack alignItems="center" gap="$1.5">
                            <Package size={14} color="#94a3b8" />
                            <Text fontSize={13} color="#64748b" fontWeight="500">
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
  },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterButtonActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  orderCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  statusBar: {
    width: 4,
  },
  cardContent: {
    flex: 1,
    padding: 16,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  todayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fee2e2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginTop: 6,
  },
  instructionsBadge: {
    backgroundColor: '#fef3c7',
    padding: 10,
    borderRadius: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#f59e0b',
    marginTop: 12,
  },
});
