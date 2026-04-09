import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, RefreshControl, Alert, View, StyleSheet } from 'react-native';
import { YStack, XStack, Text, Spinner } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Store, MapPin, Calendar, Receipt, Plus } from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';
import { supabase } from '../../lib/supabase';
import SyncStatusIndicator from '../../components/SyncStatusIndicator';

const THEME = {
  primary: '#58a375',
  gradientMiddle: '#2d4a3e',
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchCollectorId = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setCollectorId(user.id);
      fetchAssignedStores();
    }
  };

  const fetchAssignedStores = async () => {
    setLoading(true);
    try {
      // Get the user's integer ID from users table
      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user?.email) throw new Error('User not authenticated');
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id')
        .eq('email', authData.user.email)
        .single();

      if (userError || !userData) {
        throw new Error('User not found in system');
      }

      console.log('User integer ID:', userData.id);

      // Get orders assigned to this collector with outstanding balance
      const { data: ordersData, error: ordersError } = await supabase
        .from('orders')
        .select(`
          id,
          order_number,
          store_name,
          total_amount,
          amount_paid,
          balance,
          status,
          survey_id,
          collector_assigned_at,
          survey:surveys!survey_id (
            id,
            store_name,
            address,
            contact_person,
            contact_number,
            city
          )
        `)
        .eq('collector_assigned_to', userData.id)
        .gt('balance', 0)
        .order('collector_assigned_at', { ascending: false });

      if (ordersError) {
        console.error('Orders error:', ordersError);
        throw ordersError;
      }

      console.log('Collection orders found:', ordersData?.length || 0);

      if (!ordersData || ordersData.length === 0) {
        setStores([]);
        setLoading(false);
        return;
      }

      // Group orders by store and calculate totals
      const storeMap = new Map<string, any>();

      ordersData.forEach(order => {
        const survey = Array.isArray(order.survey) ? order.survey[0] : order.survey;
        const storeKey = order.survey_id?.toString() || order.store_name;
        if (!storeMap.has(storeKey)) {
          storeMap.set(storeKey, {
            id: order.survey_id || order.id,
            store_name: survey?.store_name || order.store_name,
            address: survey?.address || 'N/A',
            contact_person: survey?.contact_person || null,
            total_balance: 0,
            last_collection_date: order.collector_assigned_at,
            transaction_count: 0,
            orders: []
          });
        }

        const store = storeMap.get(storeKey);
        store.total_balance += parseFloat(order.balance.toString());
        store.transaction_count += 1;
        store.orders.push(order);
      });

      const storesData = Array.from(storeMap.values());

      console.log('Stores with balances:', storesData.length);

      // Sort by balance (highest first)
      const validStores = storesData
        .filter(store => store.total_balance > 0)
        .sort((a, b) => b.total_balance - a.total_balance);

      console.log('Valid stores with balances:', validStores.length);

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
      fetchAssignedStores();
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

        {/* Floating Action Button for Quick Collection */}
        <View style={[styles.fabContainer, { bottom: insets.bottom + 20 }]}>
          <TouchableOpacity
            onPress={() => router.push('/collector/collect-simple')}
            style={styles.fab}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={[THEME.primary, THEME.gradientMiddle]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.fabGradient}
            >
              <Plus size={24} color="white" />
              <Text fontSize="$4" fontWeight="800" color="white">
                Quick Collection
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </YStack>
    </>
  );
}

const styles = StyleSheet.create({
  fabContainer: {
    position: 'absolute',
    right: 20,
    zIndex: 1000,
  },
  fab: {
    borderRadius: 50,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  fabGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 24,
  },
});
