import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { YStack, XStack, Text, Spinner } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Receipt, Store, Calendar, Camera, FileText, MapPin, PenTool } from '@tamagui/lucide-icons';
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
};

interface CollectionRecord {
  id: string;
  amount_paid: number;
  payment_method: string;
  collected_at: string;
  receipt_photo_url: string | null;
  store_name: string;
  transaction_total: number;
  collection_notes: string | null;
  gps_latitude: number | null;
  gps_longitude: number | null;
  distance_from_store_meters: number | null;
  receiver_signature_url: string | null;
  receiver_name: string | null;
}

export default function CollectionHistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [todayCollections, setTodayCollections] = useState<CollectionRecord[]>([]);
  const [allTimeCollections, setAllTimeCollections] = useState<CollectionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAllTime, setShowAllTime] = useState(false);
  const [collectorId, setCollectorId] = useState<string | null>(null);

  useEffect(() => {
    fetchCollectorId();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchCollectorId = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setCollectorId(user.id);
      fetchCollections(user.id);
    }
  };

  const fetchCollections = async (userId: string) => {
    setLoading(true);
    try {
      // Get the user's integer ID from users table
      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user?.email) {
        throw new Error('User not authenticated');
      }
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id')
        .eq('email', authData.user.email)
        .single();

      if (userError || !userData) {
        throw new Error('User not found in system');
      }

      // Get today's date range
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      // Fetch today's collections
      const { data: todayData, error: todayError } = await supabase
        .from('collections')
        .select(`
          id,
          amount_collected,
          payment_method,
          created_at,
          receipt_image_url,
          notes,
          gps_latitude,
          gps_longitude,
          order:orders!order_id (
            total_amount,
            store_name,
            survey:surveys!survey_id (
              store_name
            )
          )
        `)
        .eq('collector_id', userData.id)
        .gte('created_at', today.toISOString())
        .lt('created_at', tomorrow.toISOString())
        .order('created_at', { ascending: false });

      if (todayError) throw todayError;

      // Fetch all-time collections
      const { data: allTimeData, error: allTimeError } = await supabase
        .from('collections')
        .select(`
          id,
          amount_collected,
          payment_method,
          created_at,
          receipt_image_url,
          notes,
          gps_latitude,
          gps_longitude,
          order:orders!order_id (
            total_amount,
            store_name,
            survey:surveys!survey_id (
              store_name
            )
          )
        `)
        .eq('collector_id', userData.id)
        .order('created_at', { ascending: false })
        .limit(50);

      if (allTimeError) throw allTimeError;

      // Transform data
      const transformData = (data: any[]): CollectionRecord[] => {
        return data.map((record: any) => ({
          id: record.id,
          amount_paid: parseFloat(record.amount_collected.toString()),
          payment_method: record.payment_method,
          collected_at: record.created_at,
          receipt_photo_url: record.receipt_image_url,
          store_name: record.order?.survey?.store_name || record.order?.store_name || 'Unknown Store',
          transaction_total: parseFloat(record.order?.total_amount?.toString() || '0'),
          collection_notes: record.notes,
          gps_latitude: record.gps_latitude,
          gps_longitude: record.gps_longitude,
          distance_from_store_meters: null, // Not in new schema
          receiver_signature_url: null, // Not in new schema
          receiver_name: null, // Not in new schema
        }));
      };

      setTodayCollections(transformData(todayData || []));
      setAllTimeCollections(transformData(allTimeData || []));
    } catch (error: any) {
      console.error('Error fetching collections:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    if (collectorId) {
      setRefreshing(true);
      fetchCollections(collectorId);
    }
  };

  const formatCurrency = (amount: number) => {
    return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getPaymentMethodLabel = (method: string) => {
    const labels: Record<string, string> = {
      cash: 'Cash',
      check: 'Check',
      bank_transfer: 'Bank Transfer',
      gcash: 'GCash',
      paymaya: 'PayMaya',
    };
    return labels[method] || method;
  };

  const getTodayTotal = () => {
    return todayCollections.reduce((sum, record) => sum + record.amount_paid, 0);
  };

  const getTodayCount = () => {
    return todayCollections.length;
  };

  const displayCollections = showAllTime ? allTimeCollections : todayCollections;

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
        <Spinner size="large" color={THEME.primary} />
        <Text marginTop="$4" color={THEME.textSecondary}>Loading collections...</Text>
      </YStack>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <SyncStatusIndicator />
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
                Collections
              </Text>
              <Text color="#FFFFFF" fontSize="$3" opacity={0.9}>
                View your collection history
              </Text>
            </YStack>
          </XStack>

          {/* Summary Cards */}
          <YStack gap="$3">
            <YStack
              backgroundColor="rgba(255, 255, 255, 0.15)"
              borderRadius="$4"
              padding="$4"
              borderWidth={1}
              borderColor="rgba(255, 255, 255, 0.2)"
            >
              <Text color="#FFFFFF" fontSize="$2" opacity={0.9} marginBottom="$1">
                Today&apos;s Total Collections
              </Text>
              <Text color="#FFFFFF" fontSize="$9" fontWeight="900">
                {formatCurrency(getTodayTotal())}
              </Text>
              <Text color="#FFFFFF" fontSize="$3" opacity={0.9} marginTop="$2">
                {getTodayCount()} {getTodayCount() === 1 ? 'payment' : 'payments'} collected
              </Text>
            </YStack>
          </YStack>
        </LinearGradient>

        {/* Toggle Buttons */}
        <XStack padding="$4" gap="$2">
          <TouchableOpacity
            onPress={() => setShowAllTime(false)}
            style={{ flex: 1 }}
            activeOpacity={0.7}
          >
            <YStack
              backgroundColor={!showAllTime ? THEME.primary : THEME.background}
              paddingVertical="$3"
              borderRadius="$4"
              alignItems="center"
              borderWidth={1}
              borderColor={!showAllTime ? THEME.primary : '#E2E8F0'}
            >
              <Text
                fontSize="$4"
                fontWeight="700"
                color={!showAllTime ? '#FFFFFF' : THEME.textPrimary}
              >
                Today
              </Text>
            </YStack>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setShowAllTime(true)}
            style={{ flex: 1 }}
            activeOpacity={0.7}
          >
            <YStack
              backgroundColor={showAllTime ? THEME.primary : THEME.background}
              paddingVertical="$3"
              borderRadius="$4"
              alignItems="center"
              borderWidth={1}
              borderColor={showAllTime ? THEME.primary : '#E2E8F0'}
            >
              <Text
                fontSize="$4"
                fontWeight="700"
                color={showAllTime ? '#FFFFFF' : THEME.textPrimary}
              >
                All Time
              </Text>
            </YStack>
          </TouchableOpacity>
        </XStack>

        {/* Collections List */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 40 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={THEME.primary} />
          }
        >
          {displayCollections.length === 0 ? (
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
                <Receipt size={40} color={THEME.primary} />
              </YStack>
              <Text fontSize="$6" fontWeight="700" color={THEME.textPrimary} textAlign="center">
                No Collections Yet
              </Text>
              <Text fontSize="$3" color={THEME.textSecondary} textAlign="center" maxWidth={280}>
                {showAllTime
                  ? 'You haven\'t recorded any collections yet'
                  : 'You haven\'t collected any payments today'}
              </Text>
            </YStack>
          ) : (
            <YStack gap="$3">
              {displayCollections.map((record) => (
                <TouchableOpacity
                  key={record.id}
                  onPress={() => router.push({
                    pathname: '/collector/collection-details',
                    params: { collectionId: record.id },
                  })}
                  activeOpacity={0.7}
                >
                  <YStack
                    backgroundColor={THEME.cardBg}
                    borderRadius="$5"
                    padding="$4"
                    borderWidth={1}
                    borderColor="#E2E8F0"
                    gap="$3"
                  >
                    {/* Compact Header */}
                    <XStack justifyContent="space-between" alignItems="flex-start" gap="$3">
                      <YStack flex={1} gap="$2">
                        <XStack alignItems="center" gap="$2">
                          <Store size={20} color={THEME.primary} />
                          <Text fontSize="$5" fontWeight="900" color={THEME.textPrimary} numberOfLines={2} flex={1}>
                            {record.store_name}
                          </Text>
                        </XStack>
                        <XStack alignItems="center" gap="$2">
                          <Calendar size={16} color={THEME.textSecondary} />
                          <Text fontSize="$3" color={THEME.textSecondary} fontWeight="600">
                            {showAllTime ? formatDate(record.collected_at) : formatTime(record.collected_at)}
                          </Text>
                        </XStack>
                      </YStack>

                      {/* Amount - Right Side */}
                      <YStack alignItems="flex-end" gap="$1" minWidth={120}>
                        <Text fontSize="$7" fontWeight="900" color={THEME.primary}>
                          {formatCurrency(record.amount_paid)}
                        </Text>
                        <YStack
                          backgroundColor={THEME.success}
                          paddingHorizontal="$3"
                          paddingVertical="$2"
                          borderRadius="$3"
                        >
                          <Text fontSize="$2" fontWeight="700" color="#FFFFFF">
                            {getPaymentMethodLabel(record.payment_method)}
                          </Text>
                        </YStack>
                      </YStack>
                    </XStack>

                    {/* Indicators */}
                    <XStack gap="$2" flexWrap="wrap">
                      {record.receipt_photo_url && (
                        <YStack
                          backgroundColor="#F0F9FF"
                          paddingHorizontal="$3"
                          paddingVertical="$2"
                          borderRadius="$3"
                          borderWidth={1}
                          borderColor="#BAE6FD"
                        >
                          <XStack alignItems="center" gap="$2">
                            <Camera size={14} color="#0284C7" />
                            <Text fontSize="$2" color="#075985" fontWeight="700">
                              Receipt
                            </Text>
                          </XStack>
                        </YStack>
                      )}
                      {record.receiver_signature_url && (
                        <YStack
                          backgroundColor="#F0F9FF"
                          paddingHorizontal="$3"
                          paddingVertical="$2"
                          borderRadius="$3"
                          borderWidth={1}
                          borderColor="#BAE6FD"
                        >
                          <XStack alignItems="center" gap="$2">
                            <PenTool size={14} color="#0284C7" />
                            <Text fontSize="$2" color="#075985" fontWeight="700">
                              Signed
                            </Text>
                          </XStack>
                        </YStack>
                      )}
                      {record.distance_from_store_meters !== null && (
                        <YStack
                          backgroundColor={record.distance_from_store_meters > 500 ? '#FEF3C7' : '#ECFDF5'}
                          paddingHorizontal="$3"
                          paddingVertical="$2"
                          borderRadius="$3"
                          borderWidth={1}
                          borderColor={record.distance_from_store_meters > 500 ? '#FDE68A' : '#A7F3D0'}
                        >
                          <XStack alignItems="center" gap="$2">
                            <MapPin size={14} color={record.distance_from_store_meters > 500 ? '#D97706' : THEME.success} />
                            <Text fontSize="$2" color={record.distance_from_store_meters > 500 ? '#92400E' : '#065F46'} fontWeight="700">
                              {Math.round(record.distance_from_store_meters)}m
                            </Text>
                          </XStack>
                        </YStack>
                      )}
                      {record.collection_notes && (
                        <YStack
                          backgroundColor="#FEF3C7"
                          paddingHorizontal="$3"
                          paddingVertical="$2"
                          borderRadius="$3"
                          borderWidth={1}
                          borderColor="#FDE68A"
                        >
                          <XStack alignItems="center" gap="$2">
                            <FileText size={14} color="#D97706" />
                            <Text fontSize="$2" color="#92400E" fontWeight="700">
                              Notes
                            </Text>
                          </XStack>
                        </YStack>
                      )}
                    </XStack>

                    {/* Tap to view hint */}
                    <Text fontSize="$3" color={THEME.primary} textAlign="center" marginTop="$1" fontWeight="700">
                      Tap to view full details →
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
