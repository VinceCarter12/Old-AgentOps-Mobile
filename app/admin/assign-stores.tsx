import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, Alert } from 'react-native';
import { YStack, XStack, Text, Spinner, Select, TextArea } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Users, Store, Check, ChevronDown } from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';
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

const PRIORITY_OPTIONS = [
  { label: 'Low', value: 'LOW', color: '#10B981' },
  { label: 'Medium', value: 'MEDIUM', color: '#F59E0B' },
  { label: 'High', value: 'HIGH', color: '#EF4444' },
  { label: 'Urgent', value: 'URGENT', color: '#DC2626' },
];

interface Collector {
  id: string;
  full_name: string;
  email: string;
  current_assignments?: number;
}

interface StoreData {
  id: string;
  store_name: string;
  address: string;
  outstanding_balance: number;
  is_assigned: boolean;
  assigned_to?: string;
}

export default function AssignStoresScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [collectors, setCollectors] = useState<Collector[]>([]);
  const [stores, setStores] = useState<StoreData[]>([]);
  const [selectedCollectorId, setSelectedCollectorId] = useState<string>('');
  const [selectedStoreIds, setSelectedStoreIds] = useState<Set<string>>(new Set());
  const [priority, setPriority] = useState<string>('MEDIUM');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [adminId, setAdminId] = useState<string>('');

  useEffect(() => {
    fetchData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedCollectorId) {
      // Reload stores to show which are already assigned to this collector
      fetchStores();
    }
  }, [selectedCollectorId]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Get current admin user
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setAdminId(user.id);
      }

      await Promise.all([fetchCollectors(), fetchStores()]);
    } catch (error) {
      console.error('Error fetching data:', error);
      Alert.alert('Error', 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const fetchCollectors = async () => {
    try {
      // Get all users with collector role
      const { data: collectorProfiles, error } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .eq('role', 'collector')
        .order('full_name');

      if (error) throw error;

      // Get assignment counts for each collector
      const collectorsWithCounts = await Promise.all(
        (collectorProfiles || []).map(async (collector) => {
          const { count } = await supabase
            .from('collector_store_assignments')
            .select('*', { count: 'exact', head: true })
            .eq('collector_id', collector.id)
            .eq('status', 'ACTIVE');

          return {
            ...collector,
            current_assignments: count || 0,
          };
        })
      );

      setCollectors(collectorsWithCounts);
    } catch (error) {
      console.error('Error fetching collectors:', error);
    }
  };

  const fetchStores = async () => {
    try {
      // Get all stores with outstanding balances
      const { data: storesData, error: storesError } = await supabase
        .from('stores')
        .select('*')
        .order('store_name');

      if (storesError) throw storesError;

      if (!storesData) {
        setStores([]);
        return;
      }

      // Calculate outstanding balance and check assignments for each store
      const storesWithInfo = await Promise.all(
        storesData.map(async (store) => {
          // Get transactions
          const { data: transactions } = await supabase
            .from('transactions')
            .select('id, total_amount')
            .eq('store_id', store.id);

          if (!transactions || transactions.length === 0) {
            return null; // Skip stores with no transactions
          }

          // Get collections
          const transactionIds = transactions.map(t => t.id);
          const { data: collections } = await supabase
            .from('collection_records')
            .select('amount_paid')
            .in('transaction_id', transactionIds);

          // Calculate balance
          const totalAmount = transactions.reduce((sum, t) => sum + parseFloat(t.total_amount.toString()), 0);
          const totalPaid = collections?.reduce((sum, c) => sum + parseFloat(c.amount_paid.toString()), 0) || 0;
          const balance = totalAmount - totalPaid;

          if (balance <= 0) return null; // Skip stores with no balance

          // Check if assigned
          const { data: assignment } = await supabase
            .from('collector_store_assignments')
            .select('collector_id, profiles(full_name)')
            .eq('store_id', store.id)
            .eq('status', 'ACTIVE')
            .single();

          return {
            id: store.id,
            store_name: store.store_name,
            address: store.address,
            outstanding_balance: balance,
            is_assigned: !!assignment,
            assigned_to: assignment ? (assignment.profiles as any)?.full_name : undefined,
          };
        })
      );

      const validStores = storesWithInfo.filter((s): s is StoreData => s !== null);
      setStores(validStores);
    } catch (error) {
      console.error('Error fetching stores:', error);
    }
  };

  const toggleStoreSelection = (storeId: string) => {
    const newSelection = new Set(selectedStoreIds);
    if (newSelection.has(storeId)) {
      newSelection.delete(storeId);
    } else {
      newSelection.add(storeId);
    }
    setSelectedStoreIds(newSelection);
  };

  const selectAllUnassigned = () => {
    const unassignedStores = stores.filter(s => !s.is_assigned);
    setSelectedStoreIds(new Set(unassignedStores.map(s => s.id)));
  };

  const clearSelection = () => {
    setSelectedStoreIds(new Set());
  };

  const handleSubmit = async () => {
    if (!selectedCollectorId) {
      Alert.alert('Validation Error', 'Please select a collector');
      return;
    }

    if (selectedStoreIds.size === 0) {
      Alert.alert('Validation Error', 'Please select at least one store');
      return;
    }

    setSubmitting(true);

    try {
      const storeIdsArray = Array.from(selectedStoreIds);

      // Call the bulk assignment function
      const { data, error } = await supabase.rpc('bulk_assign_stores_to_collector', {
        p_collector_id: selectedCollectorId,
        p_store_ids: storeIdsArray,
        p_assigned_by: adminId,
        p_priority: priority,
        p_notes: notes || null,
      });

      if (error) throw error;

      const result = data[0];
      const successCount = result.assigned_count;
      const failedCount = result.failed_count;

      if (failedCount > 0) {
        Alert.alert(
          'Partial Success',
          `${successCount} stores assigned successfully.\n${failedCount} failed.\n\nCheck console for details.`,
          [{ text: 'OK', onPress: () => handleSuccess() }]
        );
        console.log('Assignment errors:', result.errors);
      } else {
        Alert.alert(
          'Success',
          `Successfully assigned ${successCount} store${successCount > 1 ? 's' : ''} to collector!`,
          [{ text: 'OK', onPress: () => handleSuccess() }]
        );
      }
    } catch (error: any) {
      console.error('Error assigning stores:', error);
      Alert.alert('Error', error.message || 'Failed to assign stores');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSuccess = () => {
    // Reset form
    setSelectedStoreIds(new Set());
    setPriority('MEDIUM');
    setNotes('');

    // Reload data
    fetchData();
  };

  const formatCurrency = (amount: number) => {
    return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const getSelectedCollector = () => {
    return collectors.find(c => c.id === selectedCollectorId);
  };

  const filteredStores = selectedCollectorId
    ? stores.filter(s => !s.is_assigned || s.assigned_to === getSelectedCollector()?.full_name)
    : stores.filter(s => !s.is_assigned);

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
        <Spinner size="large" color={THEME.primary} />
        <Text marginTop="$4" color={THEME.textSecondary}>Loading data...</Text>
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
              <Text color="#FFFFFF" fontSize="$8" fontWeight="800">
                Assign Stores
              </Text>
              <Text color="#FFFFFF" fontSize="$3" opacity={0.9}>
                Assign stores to collectors
              </Text>
            </YStack>
          </XStack>

          {/* Summary */}
          <YStack
            backgroundColor="rgba(255, 255, 255, 0.15)"
            borderRadius="$4"
            padding="$4"
            borderWidth={1}
            borderColor="rgba(255, 255, 255, 0.2)"
          >
            <XStack justifyContent="space-between">
              <YStack>
                <Text color="#FFFFFF" fontSize="$2" opacity={0.9}>
                  Available Collectors
                </Text>
                <Text color="#FFFFFF" fontSize="$7" fontWeight="900">
                  {collectors.length}
                </Text>
              </YStack>
              <YStack alignItems="flex-end">
                <Text color="#FFFFFF" fontSize="$2" opacity={0.9}>
                  Stores with Balance
                </Text>
                <Text color="#FFFFFF" fontSize="$7" fontWeight="900">
                  {stores.length}
                </Text>
              </YStack>
            </XStack>
          </YStack>
        </LinearGradient>

        {/* Form */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        >
          {/* Collector Selection */}
          <YStack
            backgroundColor={THEME.cardBg}
            borderRadius="$5"
            padding="$4"
            marginBottom="$4"
            borderWidth={1}
            borderColor="#E2E8F0"
            gap="$3"
          >
            <XStack alignItems="center" gap="$2">
              <Users size={20} color={THEME.primary} />
              <Text fontSize="$5" fontWeight="700" color={THEME.textPrimary}>
                Select Collector
              </Text>
            </XStack>

            <Select
              value={selectedCollectorId}
              onValueChange={setSelectedCollectorId}
            >
              <Select.Trigger
                borderWidth={1}
                borderColor="#E2E8F0"
                borderRadius="$4"
                paddingHorizontal="$4"
                paddingVertical="$3"
                backgroundColor={THEME.background}
              >
                <XStack flex={1} alignItems="center" justifyContent="space-between">
                  <Text color={selectedCollectorId ? THEME.textPrimary : THEME.textSecondary}>
                    {selectedCollectorId
                      ? `${getSelectedCollector()?.full_name} (${getSelectedCollector()?.current_assignments} assigned)`
                      : 'Choose a collector...'}
                  </Text>
                  <ChevronDown size={20} color={THEME.textSecondary} />
                </XStack>
              </Select.Trigger>

              <Select.Content>
                <Select.ScrollUpButton />
                <Select.Viewport>
                  {collectors.map((collector) => (
                    <Select.Item key={collector.id} value={collector.id} index={collectors.indexOf(collector)}>
                      <Select.ItemText>
                        {collector.full_name} ({collector.current_assignments} assigned)
                      </Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.Viewport>
                <Select.ScrollDownButton />
              </Select.Content>
            </Select>
          </YStack>

          {/* Priority Selection */}
          {selectedCollectorId && (
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$5"
              padding="$4"
              marginBottom="$4"
              borderWidth={1}
              borderColor="#E2E8F0"
              gap="$3"
            >
              <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                Priority Level
              </Text>
              <XStack flexWrap="wrap" gap="$2">
                {PRIORITY_OPTIONS.map((option) => (
                  <TouchableOpacity
                    key={option.value}
                    onPress={() => setPriority(option.value)}
                    activeOpacity={0.7}
                  >
                    <YStack
                      backgroundColor={priority === option.value ? option.color : THEME.background}
                      paddingHorizontal="$4"
                      paddingVertical="$3"
                      borderRadius="$4"
                      borderWidth={2}
                      borderColor={priority === option.value ? option.color : '#E2E8F0'}
                    >
                      <Text
                        fontSize="$3"
                        fontWeight="700"
                        color={priority === option.value ? '#FFFFFF' : THEME.textPrimary}
                      >
                        {option.label}
                      </Text>
                    </YStack>
                  </TouchableOpacity>
                ))}
              </XStack>
            </YStack>
          )}

          {/* Store Selection */}
          {selectedCollectorId && (
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$5"
              padding="$4"
              marginBottom="$4"
              borderWidth={1}
              borderColor="#E2E8F0"
              gap="$3"
            >
              <XStack alignItems="center" justifyContent="space-between">
                <XStack alignItems="center" gap="$2">
                  <Store size={20} color={THEME.primary} />
                  <Text fontSize="$5" fontWeight="700" color={THEME.textPrimary}>
                    Select Stores ({selectedStoreIds.size} selected)
                  </Text>
                </XStack>
                <XStack gap="$2">
                  <TouchableOpacity onPress={selectAllUnassigned}>
                    <Text fontSize="$3" fontWeight="600" color={THEME.primary}>
                      All
                    </Text>
                  </TouchableOpacity>
                  <Text color={THEME.textSecondary}>|</Text>
                  <TouchableOpacity onPress={clearSelection}>
                    <Text fontSize="$3" fontWeight="600" color={THEME.danger}>
                      Clear
                    </Text>
                  </TouchableOpacity>
                </XStack>
              </XStack>

              <YStack gap="$2" maxHeight={400}>
                <ScrollView>
                  {filteredStores.map((store) => (
                    <TouchableOpacity
                      key={store.id}
                      onPress={() => toggleStoreSelection(store.id)}
                      activeOpacity={0.7}
                    >
                      <XStack
                        backgroundColor={selectedStoreIds.has(store.id) ? '#e8f5ed' : THEME.background}
                        borderRadius="$3"
                        padding="$3"
                        marginBottom="$2"
                        borderWidth={2}
                        borderColor={selectedStoreIds.has(store.id) ? THEME.primary : '#E2E8F0'}
                        alignItems="center"
                        gap="$3"
                      >
                        <YStack
                          width={24}
                          height={24}
                          borderRadius={12}
                          borderWidth={2}
                          borderColor={selectedStoreIds.has(store.id) ? THEME.primary : '#E2E8F0'}
                          backgroundColor={selectedStoreIds.has(store.id) ? THEME.primary : 'transparent'}
                          justifyContent="center"
                          alignItems="center"
                        >
                          {selectedStoreIds.has(store.id) && <Check size={16} color="#FFFFFF" />}
                        </YStack>

                        <YStack flex={1}>
                          <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                            {store.store_name}
                          </Text>
                          <Text fontSize="$2" color={THEME.textSecondary}>
                            {store.address}
                          </Text>
                        </YStack>

                        <YStack alignItems="flex-end">
                          <Text fontSize="$4" fontWeight="800" color={THEME.primary}>
                            {formatCurrency(store.outstanding_balance)}
                          </Text>
                        </YStack>
                      </XStack>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </YStack>
            </YStack>
          )}

          {/* Notes */}
          {selectedCollectorId && selectedStoreIds.size > 0 && (
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$5"
              padding="$4"
              marginBottom="$4"
              borderWidth={1}
              borderColor="#E2E8F0"
              gap="$3"
            >
              <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                Assignment Notes (Optional)
              </Text>
              <TextArea
                value={notes}
                onChangeText={setNotes}
                placeholder="Add notes about this assignment..."
                backgroundColor={THEME.background}
                borderColor="#E2E8F0"
                borderRadius="$4"
                padding="$3"
                fontSize="$3"
                minHeight={80}
                numberOfLines={3}
              />
            </YStack>
          )}
        </ScrollView>

        {/* Submit Button */}
        {selectedCollectorId && selectedStoreIds.size > 0 && (
          <YStack
            position="absolute"
            bottom={0}
            left={0}
            right={0}
            padding="$4"
            backgroundColor={THEME.cardBg}
            borderTopWidth={1}
            borderTopColor="#E2E8F0"
            paddingBottom={insets.bottom + 16}
          >
            <TouchableOpacity
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.8}
            >
              <YStack
                backgroundColor={submitting ? '#94A3B8' : THEME.primary}
                borderRadius="$5"
                padding="$4"
                alignItems="center"
              >
                <Text fontSize="$5" fontWeight="800" color="#FFFFFF">
                  {submitting ? 'Assigning...' : `Assign ${selectedStoreIds.size} Store${selectedStoreIds.size > 1 ? 's' : ''}`}
                </Text>
              </YStack>
            </TouchableOpacity>
          </YStack>
        )}
      </YStack>
    </>
  );
}
