import { useState, useEffect } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { YStack, XStack, Text, Button, Spinner } from 'tamagui';
import { Truck, Package, Clock, CheckCircle, XCircle, MapPin, Calendar } from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { format } from 'date-fns';

const PRIMARY_GREEN = '#58a375';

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
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [userId, setUserId] = useState<string>('');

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
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'Please log in to view deliveries');
        router.replace('/');
        return;
      }
      setUserId(user.id);

      // Fetch assigned delivery orders
      const { data, error } = await supabase
        .from('delivery_orders')
        .select(`
          *,
          store:stores!store_id (
            store_name,
            address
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
        today: ordersData.filter(o => o.delivery_date === today).length,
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ASSIGNED': return '#f59e0b';
      case 'IN_TRANSIT': return '#8b5cf6';
      case 'DELIVERED': return '#10b981';
      case 'FAILED': return '#ef4444';
      default: return '#6b7280';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'ASSIGNED': return 'Pending';
      case 'IN_TRANSIT': return 'In Transit';
      case 'DELIVERED': return 'Delivered';
      case 'FAILED': return 'Failed';
      default: return status;
    }
  };

  const filteredOrders = orders.filter(order => {
    if (selectedFilter === 'all') return true;
    if (selectedFilter === 'today') {
      const today = new Date().toISOString().split('T')[0];
      return order.delivery_date === today;
    }
    return order.status === selectedFilter;
  });

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor="#f9fafb">
        <Spinner size="large" color={PRIMARY_GREEN} />
        <Text marginTop="$4" color="#6b7280">Loading deliveries...</Text>
      </YStack>
    );
  }

  return (
    <YStack flex={1} backgroundColor="#f9fafb">
      {/* Header */}
      <LinearGradient
        colors={[PRIMARY_GREEN, '#3a9970']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <YStack paddingTop={insets.top + 20} paddingBottom="$5" paddingHorizontal="$4">
          <XStack alignItems="center" gap="$3" marginBottom="$4">
            <Truck size={32} color="white" />
            <YStack>
              <Text fontSize="$8" fontWeight="900" color="white">
                Deliveries
              </Text>
              <Text fontSize="$3" color="rgba(255,255,255,0.9)">
                Manage your delivery orders
              </Text>
            </YStack>
          </XStack>

          {/* Stats Cards */}
          <XStack gap="$3">
            <YStack
              flex={1}
              backgroundColor="rgba(255,255,255,0.2)"
              padding="$3"
              borderRadius="$4"
            >
              <Text fontSize="$2" color="rgba(255,255,255,0.9)" fontWeight="600">
                TODAY
              </Text>
              <Text fontSize="$8" fontWeight="900" color="white">
                {stats.today}
              </Text>
            </YStack>
            <YStack
              flex={1}
              backgroundColor="rgba(255,255,255,0.2)"
              padding="$3"
              borderRadius="$4"
            >
              <Text fontSize="$2" color="rgba(255,255,255,0.9)" fontWeight="600">
                PENDING
              </Text>
              <Text fontSize="$8" fontWeight="900" color="white">
                {stats.pending}
              </Text>
            </YStack>
            <YStack
              flex={1}
              backgroundColor="rgba(255,255,255,0.2)"
              padding="$3"
              borderRadius="$4"
            >
              <Text fontSize="$2" color="rgba(255,255,255,0.9)" fontWeight="600">
                IN TRANSIT
              </Text>
              <Text fontSize="$8" fontWeight="900" color="white">
                {stats.in_transit}
              </Text>
            </YStack>
          </XStack>
        </YStack>
      </LinearGradient>

      {/* Filters */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12 }}
      >
        <XStack gap="$2">
          {[
            { key: 'all', label: 'All' },
            { key: 'today', label: 'Today' },
            { key: 'ASSIGNED', label: 'Pending' },
            { key: 'IN_TRANSIT', label: 'In Transit' },
            { key: 'DELIVERED', label: 'Delivered' },
          ].map((filter) => (
            <TouchableOpacity
              key={filter.key}
              onPress={() => setSelectedFilter(filter.key)}
            >
              <YStack
                paddingHorizontal="$4"
                paddingVertical="$2"
                borderRadius="$10"
                backgroundColor={selectedFilter === filter.key ? PRIMARY_GREEN : 'white'}
                borderWidth={1}
                borderColor={selectedFilter === filter.key ? PRIMARY_GREEN : '#e5e7eb'}
              >
                <Text
                  fontSize="$3"
                  fontWeight="700"
                  color={selectedFilter === filter.key ? 'white' : '#6b7280'}
                >
                  {filter.label}
                </Text>
              </YStack>
            </TouchableOpacity>
          ))}
        </XStack>
      </ScrollView>

      {/* Orders List */}
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY_GREEN} />
        }
      >
        <YStack padding="$3" gap="$3" paddingBottom="$8">
          {filteredOrders.length === 0 ? (
            <YStack
              justifyContent="center"
              alignItems="center"
              paddingVertical="$12"
            >
              <Package size={64} color="#d1d5db" />
              <Text fontSize="$5" color="#9ca3af" marginTop="$4" textAlign="center">
                No deliveries found
              </Text>
              <Text fontSize="$3" color="#9ca3af" marginTop="$2" textAlign="center">
                {selectedFilter !== 'all' ? 'Try changing the filter' : 'You have no assigned deliveries'}
              </Text>
            </YStack>
          ) : (
            filteredOrders.map((order) => (
              <TouchableOpacity
                key={order.id}
                onPress={() => router.push(`/delivery/${order.id}`)}
              >
                <YStack
                  backgroundColor="white"
                  padding="$3"
                  borderRadius="$3"
                  borderWidth={1}
                  borderColor="#e5e7eb"
                  gap="$2.5"
                >
                  {/* Order Number & Status */}
                  <XStack justifyContent="space-between" alignItems="center">
                    <Text fontSize="$5" fontWeight="900" color="#111827">
                      {order.order_number}
                    </Text>
                    <YStack
                      paddingHorizontal="$2.5"
                      paddingVertical="$1"
                      borderRadius="$10"
                      backgroundColor={getStatusColor(order.status) + '20'}
                    >
                      <Text
                        fontSize="$2"
                        fontWeight="700"
                        color={getStatusColor(order.status)}
                      >
                        {getStatusLabel(order.status)}
                      </Text>
                    </YStack>
                  </XStack>

                  {/* Store Info */}
                  <YStack gap="$1.5">
                    <XStack alignItems="flex-start" gap="$2">
                      <MapPin size={16} color="#6b7280" style={{ marginTop: 2 }} />
                      <YStack flex={1} gap="$1">
                        <Text fontSize="$4" fontWeight="700" color="#374151">
                          {order.store.store_name}
                        </Text>
                        <Text fontSize="$3" color="#6b7280" lineHeight={18}>
                          {order.store.address}
                        </Text>
                      </YStack>
                    </XStack>
                  </YStack>

                  {/* Delivery Date & Items */}
                  <XStack justifyContent="space-between" alignItems="center" paddingTop="$1">
                    <XStack alignItems="center" gap="$1.5">
                      <Calendar size={14} color="#6b7280" />
                      <Text fontSize="$2" color="#6b7280" fontWeight="600">
                        {format(new Date(order.delivery_date), 'MMM d, yyyy')}
                      </Text>
                    </XStack>
                    <XStack alignItems="center" gap="$1.5">
                      <Package size={14} color="#6b7280" />
                      <Text fontSize="$2" color="#6b7280" fontWeight="600">
                        {order.total_items} items
                      </Text>
                    </XStack>
                  </XStack>

                  {/* Special Instructions */}
                  {order.special_instructions && (
                    <YStack
                      backgroundColor="#fef3c7"
                      padding="$2.5"
                      borderRadius="$2"
                      borderWidth={1}
                      borderColor="#fde68a"
                      marginTop="$1"
                    >
                      <Text fontSize="$1" fontWeight="700" color="#92400e" marginBottom="$1">
                        SPECIAL INSTRUCTIONS
                      </Text>
                      <Text fontSize="$2" color="#78350f" lineHeight={16}>
                        {order.special_instructions}
                      </Text>
                    </YStack>
                  )}
                </YStack>
              </TouchableOpacity>
            ))
          )}
        </YStack>
      </ScrollView>
    </YStack>
  );
}
