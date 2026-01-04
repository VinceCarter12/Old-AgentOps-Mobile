import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { YStack, XStack } from 'tamagui';
import {
  ArrowLeft,
  Package,
  Calendar,
  CreditCard,
  Truck,
  MapPin,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  Store,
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

interface OrderItem {
  id: number;
  product_name: string;
  product_code: string;
  quantity: number;
  unit_price: string;
  unit_of_measure: string;
  total_amount: string;
}

interface Order {
  id: number;
  transaction_number: string;
  store_name: string;
  total_amount: string;
  status: string;
  created_at: string;
  payment_terms: string;
  payment_status: string;
  requires_delivery: boolean;
  delivery_date: string | null;
  delivery_instructions: string | null;
  total_items: number;
  balance_remaining: string;
  admin_notes: string | null;
  reviewed_at: string | null;
  approval_date: string | null;
}

export default function OrderDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const orderId = params.id;

  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchOrderDetails();
  }, [orderId]);

  const fetchOrderDetails = async () => {
    try {
      setLoading(true);

      // Fetch order
      const { data: orderData, error: orderError } = await supabase
        .from('transactions')
        .select('*')
        .eq('id', orderId)
        .single();

      if (orderError) throw orderError;
      setOrder(orderData);

      // Fetch order items
      const { data: itemsData, error: itemsError } = await supabase
        .from('transaction_items')
        .select('*')
        .eq('transaction_id', orderId)
        .order('id', { ascending: true });

      if (itemsError) throw itemsError;
      setItems(itemsData || []);
    } catch (error) {
      console.error('Error fetching order details:', error);
      Alert.alert('Error', 'Failed to load order details');
    } finally {
      setLoading(false);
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
      case 'PENDING': return <Clock size={20} color="white" />;
      case 'APPROVED': return <CheckCircle2 size={20} color="white" />;
      case 'REJECTED': return <XCircle size={20} color="white" />;
      case 'PROCESSING': return <Truck size={20} color="white" />;
      default: return <Package size={20} color="white" />;
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatDateTime = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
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

  if (loading) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <ActivityIndicator size="large" color={THEME.primary} />
        <Text style={styles.loadingText}>Loading order details...</Text>
      </View>
    );
  }

  if (!order) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <Text style={styles.errorText}>Order not found</Text>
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
        <XStack alignItems="center" gap="$3">
          <TouchableOpacity onPress={() => router.back()}>
            <ArrowLeft size={24} color="white" />
          </TouchableOpacity>
          <YStack gap="$1" flex={1}>
            <Text style={styles.headerTitle}>{order.transaction_number}</Text>
            <Text style={styles.headerSubtitle}>Order Details</Text>
          </YStack>
        </XStack>
      </LinearGradient>

      {/* Status Badge */}
      <View style={[styles.statusBadge, { backgroundColor: getStatusColor(order.status) }]}>
        <XStack gap="$2" alignItems="center">
          {getStatusIcon(order.status)}
          <Text style={styles.statusText}>{order.status}</Text>
        </XStack>
      </View>

      <ScrollView style={styles.content}>
        {/* Store Info */}
        <View style={styles.card}>
          <XStack gap="$3" alignItems="flex-start">
            <View style={styles.iconContainer}>
              <Store size={20} color={THEME.primary} />
            </View>
            <YStack gap="$1" flex={1}>
              <Text style={styles.label}>Store</Text>
              <Text style={styles.value}>{order.store_name}</Text>
            </YStack>
          </XStack>
        </View>

        {/* Order Info */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Order Information</Text>
          <View style={styles.divider} />

          <YStack gap="$3">
            <XStack gap="$3">
              <View style={styles.iconContainer}>
                <Calendar size={18} color={THEME.primary} />
              </View>
              <YStack gap="$1" flex={1}>
                <Text style={styles.label}>Order Date</Text>
                <Text style={styles.value}>{formatDateTime(order.created_at)}</Text>
              </YStack>
            </XStack>

            <XStack gap="$3">
              <View style={styles.iconContainer}>
                <CreditCard size={18} color={THEME.primary} />
              </View>
              <YStack gap="$1" flex={1}>
                <Text style={styles.label}>Payment Terms</Text>
                <Text style={styles.value}>{order.payment_terms}</Text>
              </YStack>
            </XStack>

            <XStack gap="$3">
              <View style={styles.iconContainer}>
                <Package size={18} color={THEME.primary} />
              </View>
              <YStack gap="$1" flex={1}>
                <Text style={styles.label}>Payment Status</Text>
                <Text style={styles.value}>{order.payment_status}</Text>
              </YStack>
            </XStack>

            {order.requires_delivery && (
              <XStack gap="$3">
                <View style={styles.iconContainer}>
                  <Truck size={18} color={THEME.primary} />
                </View>
                <YStack gap="$1" flex={1}>
                  <Text style={styles.label}>Delivery Date</Text>
                  <Text style={styles.value}>{formatDate(order.delivery_date)}</Text>
                </YStack>
              </XStack>
            )}
          </YStack>
        </View>

        {/* Order Items */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Order Items ({items.length})</Text>
          <View style={styles.divider} />

          <YStack gap="$3">
            {items.map((item, index) => (
              <View key={item.id}>
                <XStack justifyContent="space-between" alignItems="flex-start">
                  <YStack gap="$1" flex={1}>
                    <Text style={styles.productName}>{item.product_name}</Text>
                    <Text style={styles.productCode}>{item.product_code}</Text>
                    <Text style={styles.productDetails}>
                      {item.quantity} {item.unit_of_measure} × {formatCurrency(item.unit_price)}
                    </Text>
                  </YStack>
                  <Text style={styles.itemTotal}>
                    {formatCurrency(item.total_amount)}
                  </Text>
                </XStack>
                {index < items.length - 1 && <View style={styles.itemDivider} />}
              </View>
            ))}
          </YStack>
        </View>

        {/* Order Summary */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Order Summary</Text>
          <View style={styles.divider} />

          <YStack gap="$2">
            <XStack justifyContent="space-between">
              <Text style={styles.summaryLabel}>Total Items</Text>
              <Text style={styles.summaryValue}>{order.total_items || items.length}</Text>
            </XStack>
            <XStack justifyContent="space-between">
              <Text style={styles.summaryLabel}>Total Amount</Text>
              <Text style={styles.summaryValue}>{formatCurrency(order.total_amount)}</Text>
            </XStack>
            <XStack justifyContent="space-between">
              <Text style={styles.summaryLabel}>Balance Remaining</Text>
              <Text style={[styles.summaryValue, { color: THEME.pending }]}>
                {formatCurrency(order.balance_remaining)}
              </Text>
            </XStack>
          </YStack>

          <View style={styles.totalContainer}>
            <Text style={styles.totalLabel}>Grand Total</Text>
            <Text style={styles.totalValue}>{formatCurrency(order.total_amount)}</Text>
          </View>
        </View>

        {/* Delivery Instructions */}
        {order.delivery_instructions && (
          <View style={styles.card}>
            <XStack gap="$2" alignItems="center">
              <MapPin size={18} color={THEME.primary} />
              <Text style={styles.sectionTitle}>Delivery Instructions</Text>
            </XStack>
            <View style={styles.divider} />
            <Text style={styles.instructions}>{order.delivery_instructions}</Text>
          </View>
        )}

        {/* Admin Notes */}
        {order.admin_notes && (
          <View style={styles.card}>
            <XStack gap="$2" alignItems="center">
              <User size={18} color={THEME.primary} />
              <Text style={styles.sectionTitle}>Admin Notes</Text>
            </XStack>
            <View style={styles.divider} />
            <Text style={styles.instructions}>{order.admin_notes}</Text>
            {order.reviewed_at && (
              <Text style={styles.reviewDate}>
                Reviewed on {formatDateTime(order.reviewed_at)}
              </Text>
            )}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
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
  errorText: {
    fontSize: 16,
    color: THEME.rejected,
  },
  header: {
    padding: 20,
    paddingBottom: 24,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'white',
  },
  headerSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
  },
  statusBadge: {
    marginHorizontal: 16,
    marginTop: -16,
    padding: 12,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  statusText: {
    fontSize: 16,
    fontWeight: '700',
    color: 'white',
    textTransform: 'uppercase',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  card: {
    backgroundColor: THEME.cardBg,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.text,
  },
  divider: {
    height: 1,
    backgroundColor: THEME.border,
    marginVertical: 12,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#F0F9FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    color: THEME.textSecondary,
    textTransform: 'uppercase',
  },
  value: {
    fontSize: 15,
    fontWeight: '600',
    color: THEME.text,
  },
  productName: {
    fontSize: 15,
    fontWeight: '600',
    color: THEME.text,
  },
  productCode: {
    fontSize: 12,
    color: THEME.textSecondary,
  },
  productDetails: {
    fontSize: 13,
    color: THEME.textSecondary,
    marginTop: 2,
  },
  itemTotal: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.text,
  },
  itemDivider: {
    height: 1,
    backgroundColor: THEME.border,
    marginVertical: 12,
  },
  summaryLabel: {
    fontSize: 14,
    color: THEME.textSecondary,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '600',
    color: THEME.text,
  },
  totalContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 2,
    borderTopColor: THEME.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.text,
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '800',
    color: THEME.primary,
  },
  instructions: {
    fontSize: 14,
    color: THEME.text,
    lineHeight: 20,
  },
  reviewDate: {
    fontSize: 11,
    color: THEME.textSecondary,
    marginTop: 8,
    fontStyle: 'italic',
  },
});
