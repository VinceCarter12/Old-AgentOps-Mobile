import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { YStack, XStack, Text, Spinner } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Store, DollarSign, MapPin, Calendar, AlertCircle, Receipt } from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';
import { supabase } from '../../lib/supabase';
import SyncStatusIndicator from '../../components/SyncStatusIndicator';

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

interface StoreWithBalance {
  id: string;
  store_name: string;
  address: string;
  contact_person: string | null;
  total_balance: number;
  last_collection_date: string | null;
  transaction_count: number;
}

export default function CollectorStoresScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [stores, setStores] = useState<StoreWithBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [collectorId, setCollectorId] = useState<string | null>(null);

  useEffect(() => {
    fetchCollectorId();
  }, []);

  const fetchCollectorId = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setCollectorId(user.id);
      fetchAssignedStores(user.id);
    }
  };

  const fetchAssignedStores = async (userId: string) => {
    setLoading(true);
    try {
      console.log('Fetching assignments for user:', userId);

      // Get stores assigned to this collector via collector_store_assignments
      const { data: assignmentsData, error: assignmentsError } = await supabase
        .from('collector_store_assignments')
        .select('store_id, priority')
        .eq('collector_id', userId)
        .eq('status', 'ACTIVE');

      if (assignmentsError) {
        console.error('Assignments error:', assignmentsError);
        console.error('Error message:', assignmentsError.message);
        console.error('Error details:', assignmentsError.details);
        console.error('Error hint:', assignmentsError.hint);
        throw assignmentsError;
      }

      console.log('Assignments found:', assignmentsData?.length || 0);

      if (!assignmentsData || assignmentsData.length === 0) {
        setStores([]);
        setLoading(false);
        return;
      }

      // Get store IDs
      const storeIds = assignmentsData.map(a => a.store_id);

      // Fetch store details for assigned stores only
      console.log('Fetching store details for IDs:', storeIds);
      const { data: storesData, error: storesError } = await supabase
        .from('stores')
        .select('*')
        .in('id', storeIds)
        .order('store_name');

      if (storesError) {
        console.error('Stores error:', storesError);
        console.error('Error message:', storesError.message);
        console.error('Error details:', storesError.details);
        throw storesError;
      }

      console.log('Stores found:', storesData?.length || 0);

      if (!storesData) {
        setStores([]);
        return;
      }

      // For each store, calculate outstanding balance
      const storesWithBalances = await Promise.all(
        storesData.map(async (store) => {
          // Get all transactions for this store
          const { data: transactions } = await supabase
            .from('transactions')
            .select('id, total_amount')
            .eq('store_id', store.id);

          if (!transactions || transactions.length === 0) {
            return null; // Skip stores with no transactions
          }

          // Get all collection records for this store's transactions
          const transactionIds = transactions.map(t => t.id);
          const { data: collections } = await supabase
            .from('collection_records')
            .select('amount_paid')
            .in('transaction_id', transactionIds);

          // Calculate balances
          const totalAmount = transactions.reduce((sum, t) => sum + parseFloat(t.total_amount.toString()), 0);
          const totalPaid = collections?.reduce((sum, c) => sum + parseFloat(c.amount_paid.toString()), 0) || 0;
          const balance = totalAmount - totalPaid;

          // Get last collection date
          const { data: lastCollection } = await supabase
            .from('collection_records')
            .select('collected_at')
            .in('transaction_id', transactionIds)
            .order('collected_at', { ascending: false })
            .limit(1)
            .single();

          return {
            id: store.id,
            store_name: store.store_name,
            address: store.address,
            contact_person: store.contact_person,
            total_balance: balance,
            last_collection_date: lastCollection?.collected_at || null,
            transaction_count: transactions.length,
          };
        })
      );

      // Filter out nulls and sort by balance (highest first)
      const validStores = storesWithBalances
        .filter((s): s is StoreWithBalance => s !== null)
        .sort((a, b) => b.total_balance - a.total_balance);

      setStores(validStores);
    } catch (error: any) {
      console.error('Error fetching stores:', error);
      Alert.alert('Error', 'Failed to load assigned stores');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    if (collectorId) {
      setRefreshing(true);
      fetchAssignedStores(collectorId);
    }
  };

  const handleStorePress = (store: StoreWithBalance) => {
    // Navigate to store details screen
    router.push({
      pathname: '/collector/store-details',
      params: { storeId: store.id },
    });
  };

  const formatCurrency = (amount: number) => {
    return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'Never';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getBalanceColor = (balance: number) => {
    if (balance >= 50000) return THEME.danger;
    if (balance >= 20000) return THEME.warning;
    return THEME.success;
  };

  const getTotalBalance = () => {
    return stores.reduce((sum, store) => sum + store.total_balance, 0);
  };

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
        <Spinner size="large" color={THEME.primary} />
        <Text marginTop="$4" color={THEME.textSecondary}>Loading stores...</Text>
      </YStack>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <SyncStatusIndicator />
      <YStack flex={1} backgroundColor={THEME.background}>
        {/* Header with Gradient */}
        <LinearGradient
          colors={[THEME.primary, THEME.gradientMiddle]}
          style={{
            paddingTop: insets.top,
            paddingHorizontal: 16,
            paddingBottom: 16,
          }}
        >
          <XStack alignItems="center" justifyContent="space-between">
            <TouchableOpacity onPress={() => router.back()}>
              <ArrowLeft size={28} color="#ffffff" />
            </TouchableOpacity>
            <YStack alignItems="center" flex={1}>
              <Text color="rgba(255,255,255,0.9)" fontSize="$3">
                {stores.length} {stores.length === 1 ? 'store' : 'stores'}
              </Text>
              <Text color="#ffffff" fontSize="$7" fontWeight="900">
                {formatCurrency(getTotalBalance())}
              </Text>
            </YStack>
            <YStack width={28} />
          </XStack>
        </LinearGradient>

        {/* Store List */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={THEME.primary} />
          }
        >
          {stores.length === 0 ? (
            <YStack
              flex={1}
              justifyContent="center"
              alignItems="center"
              padding="$8"
              gap="$4"
            >
              <YStack
                width={80}
                height={80}
                borderRadius={40}
                backgroundColor={THEME.primary}
                opacity={0.1}
                justifyContent="center"
                alignItems="center"
              >
                <Store size={40} color={THEME.primary} />
              </YStack>
              <Text fontSize="$6" fontWeight="700" color={THEME.textPrimary} textAlign="center">
                No Stores Assigned
              </Text>
              <Text fontSize="$3" color={THEME.textSecondary} textAlign="center" maxWidth={280}>
                There are no stores with outstanding balances at the moment
              </Text>
            </YStack>
          ) : (
            <YStack gap="$3">
              {stores.map((store, index) => (
                <TouchableOpacity
                  key={store.id}
                  onPress={() => handleStorePress(store)}
                  activeOpacity={0.7}
                >
                  <YStack
                    backgroundColor={THEME.cardBg}
                    borderRadius="$5"
                    padding="$4"
                    borderWidth={2}
                    borderColor={store.total_balance <= 0 ? THEME.success : '#E2E8F0'}
                    gap="$3"
                  >
                    {/* Compact Header */}
                    <XStack justifyContent="space-between" alignItems="flex-start" gap="$3">
                      <YStack flex={1} gap="$2">
                        <XStack alignItems="center" gap="$3">
                          <YStack
                            width={40}
                            height={40}
                            borderRadius={20}
                            backgroundColor={THEME.primary}
                            justifyContent="center"
                            alignItems="center"
                          >
                            <Text fontSize="$5" fontWeight="900" color="#FFFFFF">
                              {index + 1}
                            </Text>
                          </YStack>
                          <YStack flex={1}>
                            <Text fontSize="$6" fontWeight="900" color={THEME.textPrimary} numberOfLines={2}>
                              {store.store_name}
                            </Text>
                            {store.contact_person && (
                              <Text fontSize="$3" color={THEME.textSecondary} marginTop="$1">
                                {store.contact_person}
                              </Text>
                            )}
                          </YStack>
                        </XStack>
                      </YStack>

                      {/* Balance - Right Side */}
                      <YStack alignItems="flex-end" gap="$1" minWidth={120}>
                        {store.total_balance > 0 ? (
                          <>
                            <Text fontSize="$7" fontWeight="900" color={getBalanceColor(store.total_balance)}>
                              {formatCurrency(store.total_balance)}
                            </Text>
                            <Text fontSize="$2" color={THEME.textSecondary} fontWeight="600">
                              Outstanding
                            </Text>
                          </>
                        ) : (
                          <YStack
                            backgroundColor="#ECFDF5"
                            paddingHorizontal="$3"
                            paddingVertical="$2"
                            borderRadius="$4"
                            borderWidth={2}
                            borderColor="#A7F3D0"
                          >
                            <Text fontSize="$4" fontWeight="900" color={THEME.success}>
                              ✓ Fully Paid
                            </Text>
                          </YStack>
                        )}
                      </YStack>
                    </XStack>

                    {/* Indicators */}
                    <YStack gap="$2">
                      <XStack gap="$2">
                        <YStack
                          backgroundColor="#F8FAFC"
                          paddingHorizontal="$3"
                          paddingVertical="$2"
                          borderRadius="$3"
                          borderWidth={1}
                          borderColor="#E2E8F0"
                          flex={1}
                        >
                          <XStack alignItems="center" gap="$2">
                            <Receipt size={16} color={THEME.primary} />
                            <YStack flex={1}>
                              <Text fontSize="$2" color={THEME.textSecondary}>
                                Transactions
                              </Text>
                              <Text fontSize="$4" fontWeight="800" color={THEME.textPrimary}>
                                {store.transaction_count}
                              </Text>
                            </YStack>
                          </XStack>
                        </YStack>

                        <YStack
                          backgroundColor="#F8FAFC"
                          paddingHorizontal="$3"
                          paddingVertical="$2"
                          borderRadius="$3"
                          borderWidth={1}
                          borderColor="#E2E8F0"
                          flex={1}
                        >
                          <XStack alignItems="center" gap="$2">
                            <Calendar size={16} color={THEME.primary} />
                            <YStack flex={1}>
                              <Text fontSize="$2" color={THEME.textSecondary}>
                                Last Collection
                              </Text>
                              <Text fontSize="$3" fontWeight="700" color={THEME.textPrimary} numberOfLines={1}>
                                {formatDate(store.last_collection_date)}
                              </Text>
                            </YStack>
                          </XStack>
                        </YStack>
                      </XStack>

                      {store.address && (
                        <YStack
                          backgroundColor="#F8FAFC"
                          paddingHorizontal="$3"
                          paddingVertical="$2"
                          borderRadius="$3"
                          borderWidth={1}
                          borderColor="#E2E8F0"
                        >
                          <XStack alignItems="center" gap="$2">
                            <MapPin size={16} color={THEME.primary} />
                            <Text fontSize="$3" color={THEME.textPrimary} numberOfLines={2} flex={1}>
                              {store.address}
                            </Text>
                          </XStack>
                        </YStack>
                      )}
                    </YStack>

                    {/* Tap to view hint */}
                    <Text fontSize="$3" color={THEME.primary} textAlign="center" fontWeight="700">
                      Tap to view details →
                    </Text>
                  </YStack>
                </TouchableOpacity>
              ))}
            </YStack>
          )}
        </ScrollView>
      </YStack>
    </>
  );
}
