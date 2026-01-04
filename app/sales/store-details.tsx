import { useEffect, useState } from 'react';
import { ScrollView, TouchableOpacity, Alert, Linking, StyleSheet } from 'react-native';
import { YStack, XStack, Text, Spinner } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Store,
  MapPin,
  Phone,
  User,
  Calendar,
  Navigation,
  MessageCircle,
  ClipboardList,
  TrendingUp,
  Building2,
  Users,
  CheckCircle2,
  Lock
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

  useEffect(() => {
    if (params.surveyId && params.assignmentId) {
      fetchStoreDetails();
    }
  }, [params.surveyId, params.assignmentId]);

  const fetchStoreDetails = async () => {
    setLoading(true);
    try {
      // Get survey and assignment details
      const { data: assignment, error } = await supabase
        .from('survey_assignments')
        .select(`
          assigned_at,
          notes,
          survey:surveys (
            store_name,
            address,
            city,
            gps_latitude,
            gps_longitude,
            customer_status,
            first_purchase_date,
            contact_number,
            contact_person
          )
        `)
        .eq('id', params.assignmentId as string)
        .single();

      if (error) throw error;

      if (assignment && assignment.survey) {
        setStore({
          ...assignment.survey,
          assigned_at: assignment.assigned_at,
          notes: assignment.notes,
        });

        // Check if store was visited today
        const today = new Date().toISOString().split('T')[0];
        const { data: visitData } = await supabase
          .from('store_visits')
          .select('id')
          .eq('assignment_id', params.assignmentId as string)
          .gte('visit_date', `${today}T00:00:00`)
          .lte('visit_date', `${today}T23:59:59`)
          .limit(1);

        setVisitedToday(visitData && visitData.length > 0);
      }
    } catch (error: any) {
      console.error('Error fetching store details:', error);
      Alert.alert('Error', 'Failed to load store details');
    } finally {
      setLoading(false);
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

  const handleCall = () => {
    if (store?.contact_number) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      Linking.openURL(`tel:${store.contact_number}`);
    }
  };

  const handleSMS = () => {
    if (store?.contact_number) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      Linking.openURL(`sms:${store.contact_number}`);
    }
  };

  const handleNavigate = () => {
    if (store?.gps_latitude && store?.gps_longitude) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const url = `https://www.google.com/maps/dir/?api=1&destination=${store.gps_latitude},${store.gps_longitude}`;
      Linking.openURL(url);
    }
  };

  const handleAddActivity = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: '/sales/add-activity',
      params: {
        assignmentId: params.assignmentId,
        surveyId: params.surveyId,
        storeName: store?.store_name || '',
      },
    });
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
            <TouchableOpacity onPress={() => router.back()}>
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

          {/* Status Badge */}
          <XStack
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
        </LinearGradient>

        {/* Quick Actions */}
        <YStack style={styles.quickActions}>
          <XStack gap="$3" paddingHorizontal="$4">
            <TouchableOpacity style={styles.actionButton} onPress={handleCall}>
              <YStack alignItems="center" gap="$2">
                <YStack style={[styles.actionIcon, { backgroundColor: THEME.primary }]}>
                  <Phone size={20} color="white" />
                </YStack>
                <Text fontSize="$2" fontWeight="600" color={THEME.textSecondary}>
                  Call
                </Text>
              </YStack>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionButton} onPress={handleSMS}>
              <YStack alignItems="center" gap="$2">
                <YStack style={[styles.actionIcon, { backgroundColor: '#3b82f6' }]}>
                  <MessageCircle size={20} color="white" />
                </YStack>
                <Text fontSize="$2" fontWeight="600" color={THEME.textSecondary}>
                  SMS
                </Text>
              </YStack>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionButton} onPress={handleNavigate}>
              <YStack alignItems="center" gap="$2">
                <YStack style={[styles.actionIcon, { backgroundColor: '#f59e0b' }]}>
                  <Navigation size={20} color="white" />
                </YStack>
                <Text fontSize="$2" fontWeight="600" color={THEME.textSecondary}>
                  Navigate
                </Text>
              </YStack>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionButton} onPress={handleAddActivity}>
              <YStack alignItems="center" gap="$2">
                <YStack style={[styles.actionIcon, { backgroundColor: '#8b5cf6' }]}>
                  <ClipboardList size={20} color="white" />
                </YStack>
                <Text fontSize="$2" fontWeight="600" color={THEME.textSecondary}>
                  Activity
                </Text>
              </YStack>
            </TouchableOpacity>
          </XStack>
        </YStack>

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

            {/* Record Visit Button */}
            <TouchableOpacity
              onPress={visitedToday ? undefined : handleRecordVisit}
              disabled={visitedToday}
              activeOpacity={visitedToday ? 1 : 0.7}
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
  quickActions: {
    backgroundColor: 'white',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  actionButton: {
    flex: 1,
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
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
  createOrderButton: {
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
