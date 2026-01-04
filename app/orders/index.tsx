import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { YStack, XStack } from 'tamagui';
import {
  ShoppingCart,
  ChevronRight,
  Package,
  Clock,
  CheckCircle2,
  XCircle,
  Truck,
  Plus
} from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const THEME = {
  primary: '#58a375',
  background: '#FAFAFA',
  cardBg: '#FFFFFF',
  text: '#1F2937',
  textSecondary: '#6B7280',
  border: '#E5E7EB',
  pending: '#F59E0B',
  approved: '#10B981',
  rejected: '#EF4444',
  processing: '#3B82F6',
};

interface Order {
  id: number;
  transaction_number: string;
  store_name: string;
  total_amount: string;
  status: string;
  created_at: string;
  payment_terms: string;
  requires_delivery: boolean;
  total_items: number;
}

export default function OrdersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userData, setUserData] = useState<any>(null);

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      const { data: user } = await supabase
        .from('users')
        .select('*')
        .eq('email', session.user.email)
        .single();

      setUserData(user);
      if (user) {
        fetchOrders(user.id);
      }
    }
  };

  const fetchOrders = async (userId: number) => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('created_by', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setOrders(data || []);
    } catch (error) {
      console.error('Error fetching orders:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    if (userData) {
      fetchOrders(userData.id);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PENDING': return THEME.pending;
      case 'APPROVED': return THEME.approved;
      case 'REJECTED': return THEME.rejected;
      case 'PROCESSING': return THEME.processing;
      case 'DELIVERED': return THEME.approved;
      case 'COMPLETED': return THEME.approved;
      default: return THEME.textSecondary;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'PENDING': return <Clock size={16} color={getStatusColor(status)} />;
      case 'APPROVED': return <CheckCircle2 size={16} color={getStatusColor(status)} />;
      case 'REJECTED': return <XCircle size={16} color={getStatusColor(status)} />;
      case 'PROCESSING': return <Truck size={16} color={getStatusColor(status)} />;
      case 'DELIVERED': return <Package size={16} color={getStatusColor(status)} />;
      case 'COMPLETED': return <CheckCircle2 size={16} color={getStatusColor(status)} />;
      default: return <ShoppingCart size={16} color={getStatusColor(status)} />;
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatCurrency = (amount: string) => {
    return `₱${parseFloat(amount).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
  };

  const getOrderStats = () => {
    return {
      total: orders.length,
      pending: orders.filter(o => o.status === 'PENDING').length,
      approved: orders.filter(o => o.status === 'APPROVED' || o.status === 'PROCESSING').length,
      completed: orders.filter(o => o.status === 'COMPLETED' || o.status === 'DELIVERED').length,
    };
  };

  const stats = getOrderStats();

  if (loading) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <ActivityIndicator size="large" color={THEME.primary} />
        <Text style={styles.loadingText}>Loading orders...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <LinearGradient
        colors={[THEME.primary, '#2b805c']}
        style={[styles.header, { paddingTop: insets.top + 16 }]}
      >
        <YStack gap="$2">
          <XStack alignItems="center" gap="$2">
            <ShoppingCart size={28} color="white" />
            <Text style={styles.headerTitle}>My Orders</Text>
          </XStack>
          <Text style={styles.headerSubtitle}>
            Track your purchase orders
          </Text>
        </YStack>
      </LinearGradient>

      {/* Stats Cards */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.statsContainer}
        contentContainerStyle={styles.statsContent}
      >
        <View style={[styles.statCard, { backgroundColor: THEME.primary }]}>
          <Text style={styles.statValue}>{stats.total}</Text>
          <Text style={styles.statLabel}>Total Orders</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: THEME.pending }]}>
          <Text style={styles.statValue}>{stats.pending}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: THEME.processing }]}>
          <Text style={styles.statValue}>{stats.approved}</Text>
          <Text style={styles.statLabel}>In Progress</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: THEME.approved }]}>
          <Text style={styles.statValue}>{stats.completed}</Text>
          <Text style={styles.statLabel}>Completed</Text>
        </View>
      </ScrollView>

      {/* Orders List */}
      <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={THEME.primary}
          />
        }
      >
        {orders.length === 0 ? (
          <View style={styles.emptyState}>
            <ShoppingCart size={64} color={THEME.textSecondary} />
            <Text style={styles.emptyTitle}>No Orders Yet</Text>
            <Text style={styles.emptySubtitle}>
              Your purchase orders will appear here
            </Text>
          </View>
        ) : (
          <YStack gap="$3" padding="$4">
            {orders.map((order) => (
              <TouchableOpacity
                key={order.id}
                onPress={() => router.push(`/orders/${order.id}`)}
                activeOpacity={0.7}
              >
                <View style={styles.orderCard}>
                  <XStack justifyContent="space-between" alignItems="flex-start">
                    <YStack gap="$2" flex={1}>
                      <Text style={styles.orderNumber}>
                        {order.transaction_number}
                      </Text>
                      <Text style={styles.storeName} numberOfLines={1}>
                        {order.store_name}
                      </Text>
                      <XStack gap="$2" alignItems="center">
                        {getStatusIcon(order.status)}
                        <Text
                          style={[
                            styles.statusText,
                            { color: getStatusColor(order.status) }
                          ]}
                        >
                          {order.status}
                        </Text>
                      </XStack>
                    </YStack>
                    <ChevronRight size={20} color={THEME.textSecondary} />
                  </XStack>

                  <View style={styles.divider} />

                  <XStack justifyContent="space-between" alignItems="center">
                    <YStack gap="$1">
                      <Text style={styles.label}>Amount</Text>
                      <Text style={styles.amount}>
                        {formatCurrency(order.total_amount)}
                      </Text>
                    </YStack>
                    <YStack gap="$1" alignItems="flex-end">
                      <Text style={styles.label}>Items</Text>
                      <Text style={styles.itemCount}>
                        {order.total_items || 0} items
                      </Text>
                    </YStack>
                  </XStack>

                  <Text style={styles.dateText}>
                    {formatDate(order.created_at)}
                  </Text>

                  {order.requires_delivery && (
                    <View style={styles.deliveryBadge}>
                      <Truck size={14} color={THEME.processing} />
                      <Text style={styles.deliveryText}>Delivery Required</Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            ))}
          </YStack>
        )}
      </ScrollView>

      {/* Floating Action Button - Create Order */}
      <TouchableOpacity
        style={[styles.fab, { bottom: insets.bottom + 20 }]}
        onPress={() => router.push('/orders/create')}
        activeOpacity={0.9}
      >
        <LinearGradient
          colors={[THEME.primary, '#2b805c']}
          style={styles.fabGradient}
        >
          <Plus size={28} color="white" />
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.background,
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: THEME.textSecondary,
  },
  header: {
    padding: 20,
    paddingBottom: 24,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: 'white',
  },
  headerSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 4,
  },
  statsContainer: {
    marginTop: -20,
  },
  statsContent: {
    paddingHorizontal: 16,
    gap: 12,
  },
  statCard: {
    padding: 14,
    borderRadius: 12,
    minWidth: 110,
    height: 85,
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
  },
  statLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 2,
  },
  content: {
    flex: 1,
    marginTop: 16,
  },
  orderCard: {
    backgroundColor: THEME.cardBg,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  orderNumber: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.text,
  },
  storeName: {
    fontSize: 14,
    color: THEME.textSecondary,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  divider: {
    height: 1,
    backgroundColor: THEME.border,
    marginVertical: 12,
  },
  label: {
    fontSize: 11,
    color: THEME.textSecondary,
    textTransform: 'uppercase',
  },
  amount: {
    fontSize: 18,
    fontWeight: '700',
    color: THEME.text,
  },
  itemCount: {
    fontSize: 14,
    fontWeight: '600',
    color: THEME.text,
  },
  dateText: {
    fontSize: 11,
    color: THEME.textSecondary,
    marginTop: 8,
  },
  deliveryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: '#EFF6FF',
    padding: 6,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  deliveryText: {
    fontSize: 11,
    color: THEME.processing,
    fontWeight: '600',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: THEME.text,
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 14,
    color: THEME.textSecondary,
    textAlign: 'center',
    marginTop: 8,
  },
  fab: {
    position: 'absolute',
    right: 20,
    width: 64,
    height: 64,
    borderRadius: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  fabGradient: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
