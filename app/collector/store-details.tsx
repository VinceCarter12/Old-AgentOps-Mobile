import { useEffect, useState } from 'react';
import { ScrollView, TouchableOpacity, Alert } from 'react-native';
import { YStack, XStack, Text, Spinner } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Store, DollarSign, MapPin, Calendar, Receipt, User } from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../lib/supabase';

const THEME = {
  primary: '#58a375',
  gradientStart: '#1a1817',
  gradientMiddle: '#2d4a3e',
  gradientEnd: '#58a375',
  background: '#F8FAFC',
  cardBg: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
};

interface StoreDetail {
  id: string;
  store_name: string;
  address: string;
  contact_person: string | null;
  contact_number: string | null;
  total_balance: number;
  last_collection_date: string | null;
  transaction_count: number;
  total_amount: number;
  total_paid: number;
}

export default function StoreDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const [store, setStore] = useState<StoreDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (params.storeId) {
      fetchStoreDetails(params.storeId as string);
    }
  }, [params.storeId]);

  const fetchStoreDetails = async (storeId: string) => {
    setLoading(true);
    try {
      // Get store details
      const { data: storeData, error: storeError } = await supabase
        .from('stores')
        .select('*')
        .eq('id', storeId)
        .single();

      if (storeError) throw storeError;

      // Get all transactions for this store
      const { data: transactions } = await supabase
        .from('transactions')
        .select('id, total_amount')
        .eq('store_id', storeId);

      if (!transactions || transactions.length === 0) {
        setStore({
          id: storeData.id,
          store_name: storeData.store_name,
          address: storeData.address,
          contact_person: storeData.contact_person,
          contact_number: storeData.contact_number,
          total_balance: 0,
          last_collection_date: null,
          transaction_count: 0,
          total_amount: 0,
          total_paid: 0,
        });
        setLoading(false);
        return;
      }

      // Get all collection records for this store's transactions
      const transactionIds = transactions.map(t => t.id);
      const { data: collections } = await supabase
        .from('collection_records')
        .select('amount_paid, collected_at')
        .in('transaction_id', transactionIds);

      // Calculate balances
      const totalAmount = transactions.reduce((sum, t) => sum + parseFloat(t.total_amount.toString()), 0);
      const totalPaid = collections?.reduce((sum, c) => sum + parseFloat(c.amount_paid.toString()), 0) || 0;
      const balance = totalAmount - totalPaid;

      // Get last collection date
      const lastCollectionDate = collections && collections.length > 0
        ? collections.sort((a, b) => new Date(b.collected_at).getTime() - new Date(a.collected_at).getTime())[0].collected_at
        : null;

      setStore({
        id: storeData.id,
        store_name: storeData.store_name,
        address: storeData.address,
        contact_person: storeData.contact_person,
        contact_number: storeData.contact_number,
        total_balance: balance,
        last_collection_date: lastCollectionDate,
        transaction_count: transactions.length,
        total_amount: totalAmount,
        total_paid: totalPaid,
      });
    } catch (error: any) {
      console.error('Error fetching store details:', error);
      Alert.alert('Error', 'Failed to load store details');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'Never';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' });
  };

  const getBalanceColor = (balance: number) => {
    if (balance >= 50000) return THEME.danger;
    if (balance >= 20000) return THEME.warning;
    return THEME.success;
  };

  const handleCollectPayment = () => {
    if (store) {
      router.push({
        pathname: '/collector/collect',
        params: { storeId: store.id, storeName: store.store_name },
      });
    }
  };

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
        <Spinner size="large" color={THEME.primary} />
      </YStack>
    );
  }

  if (!store) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
        <Text fontSize="$5" color={THEME.textSecondary}>Store not found</Text>
      </YStack>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <YStack flex={1} backgroundColor={THEME.background}>
        {/* Header */}
        <LinearGradient
          colors={[THEME.gradientStart, THEME.gradientMiddle, THEME.gradientEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ paddingTop: insets.top + 16, paddingBottom: 24, paddingHorizontal: 20 }}
        >
          <XStack alignItems="center" gap="$3" marginBottom="$4">
            <TouchableOpacity onPress={() => router.back()}>
              <YStack
                width={44}
                height={44}
                borderRadius={22}
                backgroundColor="rgba(255, 255, 255, 0.15)"
                justifyContent="center"
                alignItems="center"
                borderWidth={1}
                borderColor="rgba(255, 255, 255, 0.2)"
              >
                <ArrowLeft size={24} color="#FFFFFF" />
              </YStack>
            </TouchableOpacity>
            <YStack flex={1}>
              <Text color="#FFFFFF" fontSize="$8" fontWeight="800" numberOfLines={1}>
                {store.store_name}
              </Text>
              <Text color="#FFFFFF" fontSize="$3" opacity={0.9}>
                Store Details
              </Text>
            </YStack>
          </XStack>

          {/* Outstanding Balance Card */}
          <YStack
            backgroundColor="rgba(255, 255, 255, 0.15)"
            borderRadius="$4"
            padding="$4"
            borderWidth={1}
            borderColor="rgba(255, 255, 255, 0.2)"
          >
            <Text color="#FFFFFF" fontSize="$2" opacity={0.9} marginBottom="$2">
              Outstanding Balance
            </Text>
            <XStack alignItems="center" gap="$2">
              <DollarSign size={32} color="#FFFFFF" />
              <Text color="#FFFFFF" fontSize="$10" fontWeight="900">
                {formatCurrency(store.total_balance)}
              </Text>
            </XStack>
          </YStack>
        </LinearGradient>

        {/* Content */}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
          <YStack gap="$4">
            {/* Contact Information */}
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$5"
              padding="$4"
              borderWidth={1}
              borderColor="#E2E8F0"
              gap="$3"
            >
              <XStack alignItems="center" gap="$2">
                <User size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.textPrimary}>
                  Contact Information
                </Text>
              </XStack>

              {store.contact_person && (
                <YStack backgroundColor="#F8FAFC" borderRadius="$3" padding="$3">
                  <Text fontSize="$2" color={THEME.textSecondary} marginBottom="$1">
                    Contact Person
                  </Text>
                  <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                    {store.contact_person}
                  </Text>
                </YStack>
              )}

              {store.contact_number && (
                <YStack backgroundColor="#F8FAFC" borderRadius="$3" padding="$3">
                  <Text fontSize="$2" color={THEME.textSecondary} marginBottom="$1">
                    Phone Number
                  </Text>
                  <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                    {store.contact_number}
                  </Text>
                </YStack>
              )}

              {store.address && (
                <YStack backgroundColor="#F8FAFC" borderRadius="$3" padding="$3" gap="$2">
                  <XStack alignItems="center" gap="$2">
                    <MapPin size={16} color={THEME.textSecondary} />
                    <Text fontSize="$2" color={THEME.textSecondary}>
                      Address
                    </Text>
                  </XStack>
                  <Text fontSize="$3" color={THEME.textPrimary} lineHeight={20}>
                    {store.address}
                  </Text>
                </YStack>
              )}
            </YStack>

            {/* Financial Summary */}
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$5"
              padding="$4"
              borderWidth={1}
              borderColor="#E2E8F0"
              gap="$3"
            >
              <XStack alignItems="center" gap="$2">
                <DollarSign size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.textPrimary}>
                  Financial Summary
                </Text>
              </XStack>

              <YStack gap="$3">
                <YStack backgroundColor="#F8FAFC" borderRadius="$3" padding="$3">
                  <XStack justifyContent="space-between" alignItems="center">
                    <Text fontSize="$3" color={THEME.textSecondary}>
                      Total Amount
                    </Text>
                    <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                      {formatCurrency(store.total_amount)}
                    </Text>
                  </XStack>
                </YStack>

                <YStack backgroundColor="#ECFDF5" borderRadius="$3" padding="$3" borderWidth={1} borderColor="#A7F3D0">
                  <XStack justifyContent="space-between" alignItems="center">
                    <Text fontSize="$3" color="#065F46">
                      Total Paid
                    </Text>
                    <Text fontSize="$4" fontWeight="700" color={THEME.success}>
                      {formatCurrency(store.total_paid)}
                    </Text>
                  </XStack>
                </YStack>

                <YStack
                  backgroundColor={store.total_balance > 0 ? '#FEF3C7' : '#ECFDF5'}
                  borderRadius="$3"
                  padding="$3"
                  borderWidth={1}
                  borderColor={store.total_balance > 0 ? '#FDE68A' : '#A7F3D0'}
                >
                  <XStack justifyContent="space-between" alignItems="center">
                    <Text fontSize="$3" color={store.total_balance > 0 ? '#92400E' : '#065F46'}>
                      Outstanding Balance
                    </Text>
                    <Text fontSize="$5" fontWeight="900" color={getBalanceColor(store.total_balance)}>
                      {formatCurrency(store.total_balance)}
                    </Text>
                  </XStack>
                </YStack>
              </YStack>
            </YStack>

            {/* Transaction History */}
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$5"
              padding="$4"
              borderWidth={1}
              borderColor="#E2E8F0"
              gap="$3"
            >
              <XStack alignItems="center" gap="$2">
                <Receipt size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.textPrimary}>
                  Transaction History
                </Text>
              </XStack>

              <YStack gap="$3">
                <YStack backgroundColor="#F8FAFC" borderRadius="$3" padding="$3">
                  <XStack justifyContent="space-between" alignItems="center">
                    <Text fontSize="$3" color={THEME.textSecondary}>
                      Total Transactions
                    </Text>
                    <Text fontSize="$5" fontWeight="900" color={THEME.primary}>
                      {store.transaction_count}
                    </Text>
                  </XStack>
                </YStack>

                <YStack backgroundColor="#F8FAFC" borderRadius="$3" padding="$3">
                  <XStack justifyContent="space-between" alignItems="center">
                    <XStack alignItems="center" gap="$2">
                      <Calendar size={16} color={THEME.textSecondary} />
                      <Text fontSize="$3" color={THEME.textSecondary}>
                        Last Collection
                      </Text>
                    </XStack>
                    <Text fontSize="$3" fontWeight="700" color={THEME.textPrimary}>
                      {formatDate(store.last_collection_date)}
                    </Text>
                  </XStack>
                </YStack>
              </YStack>
            </YStack>
          </YStack>
        </ScrollView>

        {/* Collect Payment Button - Fixed at Bottom */}
        {store.total_balance > 0 && (
          <YStack
            position="absolute"
            bottom={0}
            left={0}
            right={0}
            padding="$4"
            backgroundColor={THEME.background}
            borderTopWidth={1}
            borderTopColor="#E2E8F0"
            paddingBottom={insets.bottom + 16}
          >
            <TouchableOpacity onPress={handleCollectPayment} activeOpacity={0.8}>
              <YStack
                backgroundColor={THEME.primary}
                borderRadius="$5"
                padding="$4"
                alignItems="center"
              >
                <Text fontSize="$5" fontWeight="800" color="#FFFFFF">
                  Collect Payment
                </Text>
              </YStack>
            </TouchableOpacity>
          </YStack>
        )}
      </YStack>
    </>
  );
}
