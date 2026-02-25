import { useState, useEffect } from 'react';
import {
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Image,
  StyleSheet,
  Modal,
  Dimensions,
} from 'react-native';
import { YStack, XStack, Text, Card, Spinner } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  FileText,
  X,
  ZoomIn,
} from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';
import { supabase } from '../../lib/supabase';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const THEME = {
  primary: '#58a375',
  gradientStart: '#1a1817',
  gradientMiddle: '#2d4a3e',
  gradientEnd: '#58a375',
  background: '#F8FAFC',
  cardBg: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  textTertiary: '#94A3B8',
};

const ACTIVITY_LABELS: Record<string, string> = {
  COLD_CALL: 'Cold Call',
  COLD_EMAIL: 'Cold Email',
  QUOTATION_PREP: 'Quotation Preparation',
  CLIENT_FOLLOWUP: 'Client Follow-up',
  REVIVE_DORMANT: 'Revive Dormant Client',
  SOCIAL_PROSPECTING: 'Social Media Prospecting',
  EMAIL_INQUIRY_REPLY: 'Email Inquiry Reply',
  CALL_INQUIRY_REPLY: 'Call Inquiry Reply',
  WEEKLY_TODO_PREP: 'Weekly To-Do Preparation',
  VEHICLE_RESERVATION: 'Vehicle Reservation',
  SAMPLE_REQUEST: 'Sample Request',
  MARKETING_MATERIAL_REQUEST: 'Marketing Material Request',
  DESIGN_REQUEST: 'Design Request',
  INTERNAL_PO: 'Internal PO',
  SALES_MEETING: 'Sales Meeting',
  WALKIN_CLIENT: 'Walk-in Client',
  CLIENT_ISSUE: 'Client Issue',
  DELIVERY_FOLLOWUP: 'Delivery Follow-up',
  SAMPLE_FOLLOWUP: 'Sample Follow-up',
  PRICING_REQUEST: 'Pricing Request',
  STORE_VISIT: 'Store Visit',
  OTHER: 'Other',
};

interface Activity {
  id: number;
  activity_type: string;
  activity_date: string;
  proof_image_url: string;
  notes: string | null;
  gps_latitude: number | null;
  gps_longitude: number | null;
  client_name: string | null;
  client_contact: string | null;
  survey_id: number | null;
}

export default function ActivitiesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  useEffect(() => {
    fetchActivities();
  }, []);

  const fetchActivities = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      // Get user ID
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('email', session.user.email)
        .single();

      if (!userData) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      // Fetch activities
      const { data, error } = await supabase
        .from('sales_activities')
        .select('*')
        .eq('sales_agent_id', userData.id)
        .order('activity_date', { ascending: false });

      if (error) throw error;

      setActivities(data || []);
    } catch (error: any) {
      console.error('Error fetching activities:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchActivities();
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const isToday = date.toDateString() === today.toDateString();
    const isYesterday = date.toDateString() === yesterday.toDateString();

    if (isToday) {
      return `Today at ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
    } else if (isYesterday) {
      return `Yesterday at ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
    } else {
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) +
        ` at ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
    }
  };

  const handleImagePress = (imageUrl: string) => {
    setSelectedImage(imageUrl);
  };

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <YStack
          flex={1}
          justifyContent="center"
          alignItems="center"
          backgroundColor={THEME.background}
        >
          <Spinner size="large" color={THEME.primary} />
        </YStack>
      </>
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
          style={[styles.header, { paddingTop: insets.top + 16 }]}
        >
          <XStack alignItems="center" gap="$3" marginBottom="$3">
            <TouchableOpacity onPress={() => router.back()}>
              <YStack style={styles.backButton}>
                <ArrowLeft size={24} color="#FFFFFF" />
              </YStack>
            </TouchableOpacity>
            <YStack flex={1}>
              <Text color="#FFFFFF" fontSize="$8" fontWeight="800">
                My Activities
              </Text>
              <Text color="#FFFFFF" fontSize="$3" opacity={0.9}>
                {activities.length} {activities.length === 1 ? 'activity' : 'activities'} recorded
              </Text>
            </YStack>
          </XStack>
        </LinearGradient>

        {/* Activities List */}
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[THEME.primary]}
              tintColor={THEME.primary}
            />
          }
        >
          {activities.length === 0 ? (
            <Card
              backgroundColor={THEME.cardBg}
              padding="$6"
              marginTop="$8"
              borderRadius="$5"
              alignItems="center"
            >
              <FileText size={64} color={THEME.textTertiary} strokeWidth={1.5} />
              <Text
                fontSize="$6"
                fontWeight="700"
                color={THEME.textPrimary}
                marginTop="$4"
                textAlign="center"
              >
                No Activities Yet
              </Text>
              <Text
                fontSize="$3"
                color={THEME.textSecondary}
                marginTop="$2"
                textAlign="center"
              >
                Start recording your sales activities to track your progress
              </Text>
            </Card>
          ) : (
            <YStack gap="$3">
              {activities.map((activity) => (
                <Card
                  key={activity.id}
                  backgroundColor={THEME.cardBg}
                  padding="$4"
                  borderRadius="$4"
                  borderLeftWidth={4}
                  borderLeftColor={THEME.primary}
                >
                  <YStack gap="$3">
                    {/* Activity Type & Date */}
                    <YStack gap="$1">
                      <Text fontSize="$5" fontWeight="700" color={THEME.textPrimary}>
                        {ACTIVITY_LABELS[activity.activity_type] || activity.activity_type}
                      </Text>
                      <XStack alignItems="center" gap="$1">
                        <Calendar size={12} color={THEME.textTertiary} />
                        <Text fontSize="$2" color={THEME.textTertiary}>
                          {formatDate(activity.activity_date)}
                        </Text>
                      </XStack>
                    </YStack>

                    {/* Proof Image Thumbnail */}
                    <TouchableOpacity onPress={() => handleImagePress(activity.proof_image_url)}>
                      <YStack position="relative">
                        <Image
                          source={{ uri: activity.proof_image_url }}
                          style={styles.thumbnail}
                          resizeMode="cover"
                        />
                        <YStack style={styles.zoomOverlay}>
                          <ZoomIn size={20} color="white" />
                        </YStack>
                      </YStack>
                    </TouchableOpacity>

                    {/* Client Info */}
                    {activity.client_name && (
                      <YStack backgroundColor="$gray2" padding="$2" borderRadius="$2">
                        <Text fontSize="$2" color={THEME.textSecondary}>
                          Client: <Text fontWeight="600" color={THEME.textPrimary}>{activity.client_name}</Text>
                        </Text>
                        {activity.client_contact && (
                          <Text fontSize="$2" color={THEME.textSecondary}>
                            Contact: <Text fontWeight="600" color={THEME.textPrimary}>{activity.client_contact}</Text>
                          </Text>
                        )}
                      </YStack>
                    )}

                    {/* Notes */}
                    {activity.notes && (
                      <YStack>
                        <Text fontSize="$2" color={THEME.textSecondary} marginBottom="$1">
                          Notes:
                        </Text>
                        <Text fontSize="$3" color={THEME.textPrimary} lineHeight={20}>
                          {activity.notes}
                        </Text>
                      </YStack>
                    )}

                    {/* Location */}
                    {activity.gps_latitude && activity.gps_longitude && (
                      <XStack alignItems="center" gap="$2" paddingTop="$2" borderTopWidth={1} borderTopColor="$gray4">
                        <MapPin size={14} color={THEME.textTertiary} />
                        <Text fontSize="$2" color={THEME.textTertiary}>
                          {activity.gps_latitude.toFixed(6)}, {activity.gps_longitude.toFixed(6)}
                        </Text>
                      </XStack>
                    )}
                  </YStack>
                </Card>
              ))}
            </YStack>
          )}
        </ScrollView>

        {/* Image Viewer Modal */}
        <Modal
          visible={selectedImage !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedImage(null)}
        >
          <YStack style={styles.modalOverlay}>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setSelectedImage(null)}
            >
              <YStack style={styles.closeButtonInner}>
                <X size={24} color="white" />
              </YStack>
            </TouchableOpacity>
            {selectedImage && (
              <Image
                source={{ uri: selectedImage }}
                style={styles.fullImage}
                resizeMode="contain"
              />
            )}
          </YStack>
        </Modal>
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
  thumbnail: {
    width: '100%',
    height: 150,
    borderRadius: 8,
  },
  zoomOverlay: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 20,
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
  },
  closeButtonInner: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: SCREEN_WIDTH,
    height: '80%',
  },
});
