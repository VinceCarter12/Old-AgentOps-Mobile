import { useEffect, useState } from 'react';
import { ScrollView, TouchableOpacity, Image as RNImage } from 'react-native';
import { YStack, XStack, Text, Spinner } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Store, DollarSign, Calendar, Camera, FileText, MapPin, PenTool } from '@tamagui/lucide-icons';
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
};

interface CollectionDetail {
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

export default function CollectionDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const [collection, setCollection] = useState<CollectionDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (params.collectionId) {
      fetchCollectionDetails(params.collectionId as string);
    }
  }, [params.collectionId]);

  const fetchCollectionDetails = async (collectionId: string) => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('collection_records')
        .select(`
          id,
          amount_paid,
          payment_method,
          collected_at,
          receipt_photo_url,
          collection_notes,
          gps_latitude,
          gps_longitude,
          distance_from_store_meters,
          receiver_signature_url,
          receiver_name,
          transactions (
            total_amount,
            stores (
              store_name
            )
          )
        `)
        .eq('id', collectionId)
        .single();

      if (error) throw error;

      if (data) {
        setCollection({
          id: data.id,
          amount_paid: parseFloat(data.amount_paid.toString()),
          payment_method: data.payment_method,
          collected_at: data.collected_at,
          receipt_photo_url: data.receipt_photo_url,
          store_name: (data.transactions as any)?.stores?.store_name || 'Unknown Store',
          transaction_total: parseFloat((data.transactions as any)?.total_amount?.toString() || '0'),
          collection_notes: data.collection_notes,
          gps_latitude: data.gps_latitude,
          gps_longitude: data.gps_longitude,
          distance_from_store_meters: data.distance_from_store_meters,
          receiver_signature_url: data.receiver_signature_url,
          receiver_name: data.receiver_name,
        });
      }
    } catch (error: any) {
      console.error('Error fetching collection details:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    return {
      date: date.toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }),
      time: date.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' }),
    };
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

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
        <Spinner size="large" color={THEME.primary} />
      </YStack>
    );
  }

  if (!collection) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
        <Text fontSize="$5" color={THEME.textSecondary}>Collection not found</Text>
      </YStack>
    );
  }

  const dateTime = formatDateTime(collection.collected_at);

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
          <XStack alignItems="center" gap="$3">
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
                Collection Details
              </Text>
              <Text color="#FFFFFF" fontSize="$3" opacity={0.9}>
                {collection.store_name}
              </Text>
            </YStack>
          </XStack>
        </LinearGradient>

        {/* Content */}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          <YStack gap="$4">
            {/* Amount Card */}
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$5"
              padding="$5"
              borderWidth={1}
              borderColor="#E2E8F0"
              gap="$3"
            >
              <Text fontSize="$3" color={THEME.textSecondary} textAlign="center">
                Amount Collected
              </Text>
              <XStack justifyContent="center" alignItems="center" gap="$2">
                <DollarSign size={32} color={THEME.primary} />
                <Text fontSize="$10" fontWeight="900" color={THEME.primary}>
                  {formatCurrency(collection.amount_paid)}
                </Text>
              </XStack>
              <YStack
                backgroundColor={THEME.success}
                paddingVertical="$2"
                borderRadius="$3"
                alignItems="center"
              >
                <Text fontSize="$3" fontWeight="700" color="#FFFFFF">
                  {getPaymentMethodLabel(collection.payment_method)}
                </Text>
              </YStack>
            </YStack>

            {/* DateTime & Store */}
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$5"
              padding="$4"
              borderWidth={1}
              borderColor="#E2E8F0"
              gap="$3"
            >
              <XStack alignItems="center" gap="$2">
                <Calendar size={20} color={THEME.primary} />
                <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                  Collection Date & Time
                </Text>
              </XStack>
              <YStack backgroundColor="#F8FAFC" borderRadius="$3" padding="$3" gap="$2">
                <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                  {dateTime.date}
                </Text>
                <Text fontSize="$3" color={THEME.textSecondary}>
                  {dateTime.time}
                </Text>
              </YStack>

              <XStack alignItems="center" gap="$2" marginTop="$2">
                <Store size={20} color={THEME.primary} />
                <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                  Store Information
                </Text>
              </XStack>
              <YStack backgroundColor="#F8FAFC" borderRadius="$3" padding="$3">
                <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                  {collection.store_name}
                </Text>
              </YStack>
            </YStack>

            {/* GPS Location */}
            {collection.distance_from_store_meters !== null && (
              <YStack
                backgroundColor={THEME.cardBg}
                borderRadius="$5"
                padding="$4"
                borderWidth={1}
                borderColor="#E2E8F0"
                gap="$3"
              >
                <XStack alignItems="center" gap="$2">
                  <MapPin size={20} color={THEME.primary} />
                  <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                    Location Verified
                  </Text>
                </XStack>
                <YStack backgroundColor="#F8FAFC" borderRadius="$3" padding="$3">
                  <XStack justifyContent="space-between" alignItems="center">
                    <Text fontSize="$3" color={THEME.textSecondary}>
                      Distance from store:
                    </Text>
                    <Text
                      fontSize="$4"
                      fontWeight="700"
                      color={collection.distance_from_store_meters > 500 ? '#F59E0B' : THEME.success}
                    >
                      {Math.round(collection.distance_from_store_meters)}m
                    </Text>
                  </XStack>
                </YStack>
              </YStack>
            )}

            {/* Collection Notes */}
            {collection.collection_notes && (
              <YStack
                backgroundColor="#FEF3C7"
                borderRadius="$5"
                padding="$4"
                gap="$3"
                borderWidth={1}
                borderColor="#FDE68A"
              >
                <XStack alignItems="center" gap="$2">
                  <FileText size={20} color="#D97706" />
                  <Text fontSize="$4" fontWeight="700" color="#92400E">
                    Collection Notes
                  </Text>
                </XStack>
                <Text fontSize="$3" color="#78350F" lineHeight={20}>
                  {collection.collection_notes}
                </Text>
              </YStack>
            )}

            {/* Receiver Info & Signature */}
            {(collection.receiver_name || collection.receiver_signature_url) && (
              <YStack
                backgroundColor="#F0F9FF"
                borderRadius="$5"
                padding="$4"
                gap="$3"
                borderWidth={1}
                borderColor="#BAE6FD"
              >
                <XStack alignItems="center" gap="$2">
                  <PenTool size={20} color="#0284C7" />
                  <Text fontSize="$4" fontWeight="700" color="#075985">
                    Receiver Information
                  </Text>
                </XStack>

                {collection.receiver_name && (
                  <YStack backgroundColor="#FFFFFF" borderRadius="$3" padding="$3">
                    <Text fontSize="$2" color="#0C4A6E" marginBottom="$1">
                      Received by:
                    </Text>
                    <Text fontSize="$4" fontWeight="700" color="#075985">
                      {collection.receiver_name}
                    </Text>
                  </YStack>
                )}

                {collection.receiver_signature_url && (
                  <YStack gap="$2">
                    <Text fontSize="$3" color="#0C4A6E" fontWeight="600">
                      Signature:
                    </Text>
                    <RNImage
                      source={{ uri: collection.receiver_signature_url }}
                      style={{
                        width: '100%',
                        height: 120,
                        borderRadius: 12,
                        backgroundColor: '#FFFFFF',
                      }}
                      resizeMode="contain"
                    />
                  </YStack>
                )}
              </YStack>
            )}

            {/* Receipt Photo */}
            {collection.receipt_photo_url && (
              <YStack
                backgroundColor={THEME.cardBg}
                borderRadius="$5"
                padding="$4"
                borderWidth={1}
                borderColor="#E2E8F0"
                gap="$3"
              >
                <XStack alignItems="center" gap="$2">
                  <Camera size={20} color={THEME.primary} />
                  <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                    Receipt Photo
                  </Text>
                </XStack>
                <RNImage
                  source={{ uri: collection.receipt_photo_url }}
                  style={{
                    width: '100%',
                    height: 200,
                    borderRadius: 12,
                  }}
                  resizeMode="cover"
                />
              </YStack>
            )}
          </YStack>
        </ScrollView>
      </YStack>
    </>
  );
}
