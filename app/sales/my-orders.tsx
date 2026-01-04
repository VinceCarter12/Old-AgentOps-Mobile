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
  ArrowLeft,
  Filter,
  TrendingUp,
  Plus
} from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const THEME = {
  primary: '#58a375',
  background: '#F8FAFC',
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

export default function MyOrdersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userData, setUserData] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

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
      case 'PENDING': return <Clock size={14} color={getStatusColor(status)} />;
      case 'APPROVED': return <CheckCircle2 size={14} color={getStatusColor(status)} />;
      case 'REJECTED': return <XCircle size={14} color={getStatusColor(status)} />;
      case 'PROCESSING': return <Truck size={14} color={getStatusColor(status)} />;
      case 'DELIVERED': return <Package size={14} color={getStatusColor(status)} />;
      case 'COMPLETED': return <CheckCircle2 size={14} color={getStatusColor(status)} />;
      default: return <ShoppingCart size={14} color={getStatusColor(status)} />;
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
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
      totalValue: orders.reduce((sum, o) => sum + parseFloat(o.total_amount), 0),
    };
  };

  const filteredOrders = statusFilter === 'ALL'
    ? orders
    : orders.filter(o => o.status === statusFilter);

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
        <XStack alignItems="center" gap="$3" marginBottom="$4">
          <TouchableOpacity onPress={() => router.back()}>
            <ArrowLeft size={24} color="white" />
          </TouchableOpacity>
          <YStack gap="$1" flex={1}>
            <Text style={styles.headerTitle}>My Orders</Text>
            <Text style={styles.headerSubtitle}>
              Track and manage your orders
            </Text>
          </YStack>
        </XStack>

        {/* Compact Stats in Header */}
        <View style={styles.statsGrid}>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{stats.total}</Text>
            <Text style={styles.statLabel}>Total</Text>
          </View>
          <View style={[styles.statItem, styles.statDivider]}>
            <Text style={[styles.statNumber, { color: '#FCD34D' }]}>{stats.pending}</Text>
            <Text style={styles.statLabel}>Pending</Text>
          </View>
          <View style={[styles.statItem, styles.statDivider]}>
            <Text style={[styles.statNumber, { color: '#6EE7B7' }]}>{stats.approved}</Text>
            <Text style={styles.statLabel}>Active</Text>
          </View>
          <View style={[styles.statItem, styles.statDivider]}>
            <Text style={[styles.statNumber, { color: '#93C5FD' }]}>{stats.completed}</Text>
            <Text style={styles.statLabel}>Done</Text>
          </View>
        </View>
      </LinearGradient>

      {/* Summary Card */}
      <View style={styles.summaryCard}>
        <XStack alignItems="center" justifyContent="space-between">
          <YStack gap="$1">
            <Text style={styles.summaryLabel}>Total Sales Value</Text>
            <Text style={styles.summaryValue}>
              {formatCurrency(stats.totalValue.toString())}
            </Text>
          </YStack>
          <View style={styles.trendBadge}>
            <TrendingUp size={16} color={THEME.primary} />
            <Text style={styles.trendText}>This Month</Text>
          </View>
        </XStack>
      </View>

      {/* Filter Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterContainer}
        contentContainerStyle={styles.filterContent}
      >
        {['ALL', 'PENDING', 'APPROVED', 'PROCESSING', 'COMPLETED'].map((filter) => (
          <TouchableOpacity
            key={filter}
            style={[
              styles.filterTab,
              statusFilter === filter && styles.filterTabActive
            ]}
            onPress={() => setStatusFilter(filter)}
          >
            <Text
              style={[
                styles.filterTabText,
                statusFilter === filter && styles.filterTabTextActive
              ]}
            >
              {filter}
            </Text>
          </TouchableOpacity>
        ))}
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
        {filteredOrders.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconContainer}>
              <ShoppingCart size={48} color={THEME.textSecondary} />
            </View>
            <Text style={styles.emptyTitle}>
              {statusFilter === 'ALL' ? 'No Orders Yet' : `No ${statusFilter} Orders`}
            </Text>
            <Text style={styles.emptySubtitle}>
              {statusFilter === 'ALL'
                ? 'Your purchase orders will appear here'
                : 'Try selecting a different filter'}
            </Text>
          </View>
        ) : (
          <YStack gap="$3" padding="$4" paddingBottom="$6">
            {filteredOrders.map((order) => (
              <TouchableOpacity
                key={order.id}
                onPress={() => router.push(`/orders/${order.id}`)}
                activeOpacity={0.7}
              >
                <View style={styles.orderCard}>
                  {/* Order Header */}
                  <XStack justifyContent="space-between" alignItems="center" marginBottom="$3">
                    <View>
                      <Text style={styles.orderNumber}>
                        {order.transaction_number}
                      </Text>
                      <Text style={styles.orderDate}>
                        {formatDate(order.created_at)}
                      </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: `${getStatusColor(order.status)}20` }]}>
                      {getStatusIcon(order.status)}
                      <Text style={[styles.statusText, { color: getStatusColor(order.status) }]}>
                        {order.status}
                      </Text>
                    </View>
                  </XStack>

                  <View style={styles.divider} />

                  {/* Store Info */}
                  <YStack gap="$2" marginBottom="$3">
                    <XStack alignItems="center" gap="$2">
                      <Package size={16} color={THEME.textSecondary} />
                      <Text style={styles.storeName} numberOfLines={1}>
                        {order.store_name}
                      </Text>
                    </XStack>
                  </YStack>

                  {/* Order Details */}
                  <XStack justifyContent="space-between" alignItems="center">
                    <YStack gap="$1">
                      <Text style={styles.detailLabel}>Amount</Text>
                      <Text style={styles.amount}>
                        {formatCurrency(order.total_amount)}
                      </Text>
                    </YStack>
                    <YStack gap="$1" alignItems="flex-end">
                      <Text style={styles.detailLabel}>Items</Text>
                      <Text style={styles.itemCount}>
                        {order.total_items || 0}
                      </Text>
                    </YStack>
                    <View style={styles.viewButton}>
                      <Text style={styles.viewButtonText}>View</Text>
                      <ChevronRight size={16} color={THEME.primary} />
                    </View>
                  </XStack>

                  {/* Delivery Badge */}
                  {order.requires_delivery && (
                    <View style={styles.deliveryBadge}>
                      <Truck size={12} color={THEME.processing} />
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
        onPress={() => router.push('/sales/create-order')}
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
    fontSize: 28,
    fontWeight: 'bold',
    color: 'white',
  },
  headerSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 2,
  },
  statsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.2)',
  },
  statNumber: {
    fontSize: 22,
    fontWeight: 'bold',
    color: 'white',
  },
  statLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  summaryCard: {
    backgroundColor: THEME.cardBg,
    marginHorizontal: 16,
    marginTop: -16,
    marginBottom: 16,
    padding: 16,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  summaryLabel: {
    fontSize: 13,
    color: THEME.textSecondary,
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: THEME.primary,
    marginTop: 4,
  },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: `${THEME.primary}15`,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  trendText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.primary,
  },
  filterContainer: {
    maxHeight: 50,
    marginBottom: 8,
  },
  filterContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: THEME.cardBg,
    borderWidth: 1,
    borderColor: THEME.border,
    marginRight: 8,
  },
  filterTabActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  filterTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textSecondary,
  },
  filterTabTextActive: {
    color: 'white',
  },
  content: {
    flex: 1,
  },
  orderCard: {
    backgroundColor: THEME.cardBg,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  orderNumber: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.text,
  },
  orderDate: {
    fontSize: 12,
    color: THEME.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  divider: {
    height: 1,
    backgroundColor: THEME.border,
    marginVertical: 12,
  },
  storeName: {
    fontSize: 15,
    fontWeight: '600',
    color: THEME.text,
    flex: 1,
  },
  detailLabel: {
    fontSize: 11,
    color: THEME.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  amount: {
    fontSize: 18,
    fontWeight: '700',
    color: THEME.primary,
  },
  itemCount: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.text,
  },
  viewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${THEME.primary}10`,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  viewButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.primary,
  },
  deliveryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.border,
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
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: `${THEME.textSecondary}10`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: THEME.text,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: THEME.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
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
