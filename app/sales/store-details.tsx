import { useEffect, useState } from 'react';
import { ScrollView, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { YStack, XStack, Text, Spinner } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  MapPin,
  ShoppingCart,
  User,
  Calendar,
  TrendingUp,
  Building2,
  Users,
  CheckCircle2,
  Lock,
  Activity,
  Image as ImageIcon,
} from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../lib/supabase';
import * as Haptics from 'expo-haptics';

const THEME = {
  primary: '#58a375',
  gradientStart: '#1a1817',
  gradientMiddle: '#2d4a3e',
  gradientEnd: '#58a375',
  background: '#F8FAFC',
  cardBg: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  prospect: '#3b82f6',
  new: '#10b981',
  existing: '#8b5cf6',
};

const ACTIVITY_LABELS: Record<string, string> = {
  COLD_CALL: 'Cold Call',
  COLD_EMAIL: 'Cold Email',
  QUOTATION_PREP: 'Quotation Prep',
  CLIENT_FOLLOWUP: 'Client Follow-up',
  REVIVE_DORMANT: 'Revive Dormant',
  SOCIAL_PROSPECTING: 'Social Prospecting',
  EMAIL_INQUIRY_REPLY: 'Email Reply',
  CALL_INQUIRY_REPLY: 'Call Reply',
  STORE_VISIT: 'Store Visit',
  OTHER: 'Other',
};

type CustomerStatus = 'PROSPECT' | 'NEW' | 'EXISTING';

interface StoreDetail {
  store_name: string;
  address: string | null;
  city: string | null;
  contact_person: string | null;
  contact_number: string;
  gps_latitude: number;
  gps_longitude: number;
  customer_status: CustomerStatus;
  first_purchase_date: string | null;
  assigned_at: string;
  notes: string | null;
}

export default function StoreDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const [store, setStore] = useState<StoreDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [visitedToday, setVisitedToday] = useState(false);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);

  useEffect(() => {
    if (params.surveyId && params.assignmentId) {
      fetchStoreDetails();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.surveyId, params.assignmentId]);

  const fetchStoreDetails = async () => {
    setLoading(true);
    try {
      // Get survey details directly
      const { data: survey, error } = await supabase
        .from('surveys')
        .select(`
          store_name,
          address,
          city,
          gps_latitude,
          gps_longitude,
          customer_status,
          first_purchase_date,
          contact_number,
          contact_person,
          assigned_at,
          assigned_to_name
        `)
        .eq('id', params.surveyId as string)
        .single();

      if (error) throw error;

      if (survey) {
        setStore({
          ...survey,
          notes: null,
        });

        // Check if store was visited today (check visit_logs table)
        const today = new Date().toISOString().split('T')[0];
        const { data: visitData } = await supabase
          .from('visit_logs')
          .select('id')
          .eq('store_id', params.surveyId as string)
          .gte('timestamp', `${today}T00:00:00`)
          .lte('timestamp', `${today}T23:59:59`)
          .limit(1);

        setVisitedToday(!!(visitData && visitData.length > 0));

        // Fetch recent activities for this store
        await fetchActivities();
      }
    } catch (error: any) {
      console.error('Error fetching store details:', error);
      Alert.alert('Error', 'Failed to load store details');
    } finally {
      setLoading(false);
    }
  };

  const fetchActivities = async () => {
    try {
      const { data, error } = await supabase
        .from('sales_activities')
        .select('*')
        .eq('survey_id', params.surveyId as string)
        .order('activity_date', { ascending: false })
        .limit(5);

      if (error) throw error;

      setRecentActivities(data || []);
    } catch (error: any) {
      console.error('Error fetching activities:', error);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getStatusInfo = (status: CustomerStatus) => {
    switch (status) {
      case 'PROSPECT':
        return { label: 'Prospect', color: THEME.prospect, icon: Users, bg: '#dbeafe' };
      case 'NEW':
        return { label: 'New Customer', color: THEME.new, icon: TrendingUp, bg: '#d1fae5' };
      case 'EXISTING':
        return { label: 'Existing Customer', color: THEME.existing, icon: Building2, bg: '#ede9fe' };
    }
  };

  const handleRecordVisit = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: '/sales/record-visit',
      params: {
        assignmentId: params.assignmentId,
        surveyId: params.surveyId,
        storeName: store?.store_name || '',
      },
    });
  };

  const handleRecordPurchase = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: '/sales/record-purchase',
      params: {
        surveyId: params.surveyId,
        storeName: store?.store_name || '',
        contactNumber: store?.contact_number || '',
        address: store?.address || '',
      },
    });
  };


  if (loading) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
          <Spinner size="large" color={THEME.primary} />
        </YStack>
      </>
    );
  }

  if (!store) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
          <Text fontSize="$5" color={THEME.textSecondary}>Store not found</Text>
        </YStack>
      </>
    );
  }

  const statusInfo = getStatusInfo(store.customer_status);
  const StatusIcon = statusInfo.icon;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <YStack flex={1} backgroundColor={THEME.background}>
        {/* Header */}
        <LinearGradient
          colors={[THEME.gradientStart, THEME.gradientMiddle, THEME.gradientEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.header, { paddingTop: insets.top + 16 }]}
        >
          <XStack alignItems="center" gap="$3" marginBottom="$4">
            <TouchableOpacity onPress={() => router.back()} activeOpacity={0.8}>
              <YStack style={styles.backButton}>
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

          {/* Status Badge + Record Purchase */}
          <XStack gap="$3" alignItems="stretch">
            <XStack
              flex={1}
              backgroundColor="rgba(255, 255, 255, 0.15)"
              borderRadius="$4"
              padding="$3"
              borderWidth={1}
              borderColor="rgba(255, 255, 255, 0.2)"
              alignItems="center"
              gap="$3"
            >
              <YStack
                backgroundColor={statusInfo.color}
                width={48}
                height={48}
                borderRadius={24}
                justifyContent="center"
                alignItems="center"
              >
                <StatusIcon size={24} color="white" />
              </YStack>
              <YStack flex={1}>
                <Text color="#FFFFFF" fontSize="$2" opacity={0.9}>
                  Customer Status
                </Text>
                <Text color="#FFFFFF" fontSize="$6" fontWeight="800">
                  {statusInfo.label}
                </Text>
              </YStack>
            </XStack>

            <TouchableOpacity
              onPress={handleRecordPurchase}
              activeOpacity={0.85}
              style={{ alignSelf: 'stretch' }}
            >
              <YStack
                flex={1}
                backgroundColor="rgba(255,255,255,0.18)"
                borderRadius="$4"
                borderWidth={1}
                borderColor="rgba(255,255,255,0.3)"
                paddingHorizontal="$3"
                alignItems="center"
                justifyContent="center"
                gap="$1"
                minWidth={72}
              >
                <ShoppingCart size={22} color="#FFFFFF" />
                <Text color="#FFFFFF" fontSize="$1" fontWeight="700" textAlign="center">
                  Record{'\n'}Purchase
                </Text>
              </YStack>
            </TouchableOpacity>
          </XStack>
        </LinearGradient>

        {/* Content */}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollContent}>
          <YStack gap="$4">
            {/* Contact Information */}
            <YStack style={styles.card}>
              <XStack alignItems="center" gap="$2" marginBottom="$3">
                <User size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.textPrimary}>
                  Contact Information
                </Text>
              </XStack>

              {store.contact_person && (
                <YStack style={styles.infoRow}>
                  <Text fontSize="$2" color={THEME.textSecondary} marginBottom="$1">
                    Contact Person
                  </Text>
                  <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                    {store.contact_person}
                  </Text>
                </YStack>
              )}

              <YStack style={styles.infoRow}>
                <Text fontSize="$2" color={THEME.textSecondary} marginBottom="$1">
                  Phone Number
                </Text>
                <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                  {store.contact_number}
                </Text>
              </YStack>

              {store.address && (
                <YStack style={styles.infoRow} gap="$2">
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

              {store.city && (
                <YStack style={styles.infoRow}>
                  <Text fontSize="$2" color={THEME.textSecondary} marginBottom="$1">
                    City
                  </Text>
                  <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                    {store.city}
                  </Text>
                </YStack>
              )}
            </YStack>

            {/* Visit Status (if visited today) */}
            {visitedToday && (
              <YStack
                backgroundColor="#d1fae5"
                borderRadius="$4"
                padding="$4"
                borderWidth={2}
                borderColor="#10b981"
              >
                <XStack alignItems="center" gap="$3" marginBottom="$2">
                  <YStack
                    backgroundColor="#10b981"
                    width={48}
                    height={48}
                    borderRadius={24}
                    justifyContent="center"
                    alignItems="center"
                  >
                    <CheckCircle2 size={24} color="white" />
                  </YStack>
                  <YStack flex={1}>
                    <Text fontSize="$5" fontWeight="800" color="#065f46">
                      Visited Today
                    </Text>
                    <Text fontSize="$3" color="#047857">
                      This store has been visited today
                    </Text>
                  </YStack>
                </XStack>
              </YStack>
            )}

            {/* Assignment Details */}
            <YStack style={styles.card}>
              <XStack alignItems="center" gap="$2" marginBottom="$3">
                <Calendar size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.textPrimary}>
                  Assignment Details
                </Text>
              </XStack>

              <YStack gap="$3">
                <YStack style={styles.infoRow}>
                  <Text fontSize="$2" color={THEME.textSecondary} marginBottom="$1">
                    Assigned Date
                  </Text>
                  <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                    {formatDate(store.assigned_at)}
                  </Text>
                </YStack>

                {store.first_purchase_date && (
                  <YStack style={styles.infoRow}>
                    <Text fontSize="$2" color={THEME.textSecondary} marginBottom="$1">
                      First Purchase Date
                    </Text>
                    <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                      {formatDate(store.first_purchase_date)}
                    </Text>
                  </YStack>
                )}

                {store.notes && (
                  <YStack
                    backgroundColor="#fef3c7"
                    borderRadius="$3"
                    padding="$3"
                    borderLeftWidth={3}
                    borderLeftColor="#f59e0b"
                  >
                    <Text fontSize="$2" color="#92400e" marginBottom="$1" fontWeight="600">
                      Notes
                    </Text>
                    <Text fontSize="$3" color="#78350f" lineHeight={20}>
                      {store.notes}
                    </Text>
                  </YStack>
                )}
              </YStack>
            </YStack>

            {/* Recent Activities */}
            {recentActivities.length > 0 && (
              <YStack style={styles.card}>
                <XStack alignItems="center" gap="$2" marginBottom="$3">
                  <Activity size={20} color={THEME.primary} />
                  <Text fontSize="$5" fontWeight="800" color={THEME.textPrimary}>
                    Recent Activities
                  </Text>
                </XStack>

                <YStack gap="$2">
                  {recentActivities.map((activity) => (
                    <YStack
                      key={activity.id}
                      backgroundColor="#F8FAFC"
                      borderRadius={12}
                      padding={12}
                      borderLeftWidth={3}
                      borderLeftColor={THEME.primary}
                    >
                      <XStack justifyContent="space-between" alignItems="flex-start" marginBottom="$1">
                        <Text fontSize="$3" fontWeight="600" color={THEME.textPrimary} flex={1}>
                          {ACTIVITY_LABELS[activity.activity_type] || activity.activity_type}
                        </Text>
                        <ImageIcon size={14} color={THEME.textSecondary} />
                      </XStack>
                      <XStack alignItems="center" gap="$1">
                        <Calendar size={12} color={THEME.textSecondary} />
                        <Text fontSize="$2" color={THEME.textSecondary}>
                          {new Date(activity.activity_date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true,
                          })}
                        </Text>
                      </XStack>
                      {activity.notes && (
                        <Text fontSize="$2" color={THEME.textSecondary} marginTop="$1" numberOfLines={2}>
                          {activity.notes}
                        </Text>
                      )}
                    </YStack>
                  ))}
                </YStack>

                <TouchableOpacity
                  onPress={() => router.push('/sales/activities')}
                  style={{ marginTop: 12 }}
                  activeOpacity={0.8}
                >
                  <Text fontSize="$3" fontWeight="600" color={THEME.primary} textAlign="center">
                    View All Activities →
                  </Text>
                </TouchableOpacity>
              </YStack>
            )}

            {/* Record Visit Button */}
            <TouchableOpacity
              onPress={visitedToday ? undefined : handleRecordVisit}
              disabled={visitedToday}
              activeOpacity={1}
            >
              <LinearGradient
                colors={visitedToday ? ['#94a3b8', '#64748b'] : [THEME.gradientMiddle, THEME.primary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.recordVisitButton}
              >
                {visitedToday ? (
                  <>
                    <Lock size={24} color="white" />
                    <Text color="white" fontSize="$5" fontWeight="800">
                      Already Visited Today
                    </Text>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={24} color="white" />
                    <Text color="white" fontSize="$5" fontWeight="800">
                      Record Visit
                    </Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </YStack>
        </ScrollView>
      </YStack>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  infoRow: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
  },
  recordVisitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 18,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
});
