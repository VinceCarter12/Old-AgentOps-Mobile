import { useState, useEffect, useCallback } from 'react';
import { ScrollView, TouchableOpacity, Alert, Image, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { YStack, XStack, Text, Spinner, Input, TextArea } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Camera,
  User,
  FileText,
  CheckCircle2,
  XCircle,
} from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../lib/supabase';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system/legacy';

const THEME = {
  primary: '#58a375',
  gradientStart: '#1a1817',
  gradientMiddle: '#2d4a3e',
  gradientEnd: '#58a375',
  background: '#F8FAFC',
  cardBg: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  success: '#10b981',
  error: '#ef4444',
};

const GEOFENCE_THRESHOLD = 100; // 100 meters

// Helper function to calculate distance between two coordinates (Haversine formula)
function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // Distance in meters
}

export default function RecordVisitScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [withinGeofence, setWithinGeofence] = useState(false);
  const [distanceFromStore, setDistanceFromStore] = useState<number | null>(null);
  const [currentLocation, setCurrentLocation] = useState<Location.LocationObject | null>(null);

  // Store details
  const [storeName, setStoreName] = useState('');

  // Visit details
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [newContactName, setNewContactName] = useState('');
  const [newContactNumber, setNewContactNumber] = useState('');
  const [newContactPosition, setNewContactPosition] = useState('');
  const [notes, setNotes] = useState('');

  const initialize = useCallback(async () => {
    try {
      // Fetch store details directly from surveys table
      const { data: survey, error } = await supabase
        .from('surveys')
        .select('store_name, gps_latitude, gps_longitude')
        .eq('id', params.surveyId as string)
        .single();

      if (error) throw error;

      if (survey) {
        setStoreName(survey.store_name);
      }

      // Request location permission and get current location
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required to record visits');
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      setCurrentLocation(location);

      // Calculate distance from store
      if (survey?.gps_latitude && survey?.gps_longitude) {
        const distance = calculateDistance(
          location.coords.latitude,
          location.coords.longitude,
          survey.gps_latitude,
          survey.gps_longitude
        );

        setDistanceFromStore(distance);
        setWithinGeofence(distance <= GEOFENCE_THRESHOLD);
      }
    } catch (error: any) {
      console.error('Error initializing:', error);
      Alert.alert('Error', 'Failed to load store details');
    } finally {
      setLoading(false);
    }
  }, [params.surveyId]);

  useEffect(() => {
    initialize();
  }, [initialize]);

  const handleTakePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Camera permission is required to take photos');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setPhotoUri(result.assets[0].uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Error', 'Failed to take photo');
    }
  };

  const handleSubmit = async () => {
    if (!withinGeofence) {
      Alert.alert(
        'Out of Range',
        `You must be within ${GEOFENCE_THRESHOLD}m of the store to record a visit. Current distance: ${Math.round(distanceFromStore || 0)}m`
      );
      return;
    }

    if (!photoUri) {
      Alert.alert('Photo Required', 'Please take a photo to record your visit');
      return;
    }

    try {
      setSubmitting(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      // Get current user from Supabase session
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        throw new Error('No active session. Please login again.');
      }

      // Get user details from database
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id')
        .eq('email', session.user.email)
        .single();

      if (userError || !userData) {
        console.error('User lookup error:', userError);
        throw new Error('Could not find user in database');
      }

      const userId = userData.id;
      console.log('Current user ID:', userId);

      let photoUrl = null;

      // Convert photo to base64 and upload to Supabase Storage
      if (photoUri) {
        const base64 = await FileSystem.readAsStringAsync(photoUri, {
          encoding: 'base64',
        });

        const fileName = `visit_${params.assignmentId}_${Date.now()}.jpg`;

        const { error: uploadError } = await supabase.storage
          .from('store-visits')
          .upload(fileName, decode(base64), {
            contentType: 'image/jpeg',
          });

        if (uploadError) {
          console.error('Photo upload error:', uploadError);
          throw new Error('Photo upload failed');
        }

        const { data: urlData } = supabase.storage.from('store-visits').getPublicUrl(fileName);
        photoUrl = urlData.publicUrl;
      }

      // Get user details for visit log
      const { data: fullUserData, error: fullUserError } = await supabase
        .from('users')
        .select('name, role')
        .eq('id', userId)
        .single();

      if (fullUserError || !fullUserData) {
        throw new Error('Could not fetch user details');
      }

      // Record visit in visit_logs table
      const visitData: any = {
        store_id: parseInt(params.surveyId as string),
        user_id: userId,
        user_name: fullUserData.name,
        user_role: fullUserData.role,
        outcome: notes || 'Visit completed',
        location_verified: withinGeofence,
        visit_lat: currentLocation?.coords.latitude || null,
        visit_lng: currentLocation?.coords.longitude || null,
      };

      // Add optional fields only if they have values
      if (photoUrl) visitData.photo_url = photoUrl;
      if (notes) visitData.notes = notes;
      if (distanceFromStore !== null) visitData.distance_from_store = distanceFromStore;

      console.log('Inserting visit data:', visitData);

      const { error: insertError } = await supabase
        .from('visit_logs')
        .insert(visitData);

      if (insertError) {
        console.error('Insert error:', insertError);
        throw new Error(`Failed to record visit: ${insertError.message || JSON.stringify(insertError)}`);
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Success', 'Store visit recorded successfully!', [
        {
          text: 'OK',
          onPress: () => router.back(),
        },
      ]);
    } catch (error: any) {
      console.error('Error recording visit:', error);
      Alert.alert('Error', error.message || 'Failed to record visit. Please try again.');
    } finally {
      setSubmitting(false);
    }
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

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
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
                Record Visit
              </Text>
              <Text color="#FFFFFF" fontSize="$3" opacity={0.9}>
                {storeName}
              </Text>
            </YStack>
          </XStack>

          {/* Geofence Status */}
          <XStack
            backgroundColor={withinGeofence ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)'}
            borderRadius="$4"
            padding="$3"
            borderWidth={2}
            borderColor={withinGeofence ? 'rgba(16, 185, 129, 0.5)' : 'rgba(239, 68, 68, 0.5)'}
            alignItems="center"
            gap="$3"
          >
            <YStack
              backgroundColor={withinGeofence ? THEME.success : THEME.error}
              width={48}
              height={48}
              borderRadius={24}
              justifyContent="center"
              alignItems="center"
            >
              {withinGeofence ? (
                <CheckCircle2 size={24} color="white" />
              ) : (
                <XCircle size={24} color="white" />
              )}
            </YStack>
            <YStack flex={1}>
              <Text color="#FFFFFF" fontSize="$2" opacity={0.9}>
                Distance from Store
              </Text>
              <Text color="#FFFFFF" fontSize="$6" fontWeight="800">
                {Math.round(distanceFromStore || 0)}m
              </Text>
              <Text color="#FFFFFF" fontSize="$1" opacity={0.8}>
                {withinGeofence ? 'Within range' : `Must be within ${GEOFENCE_THRESHOLD}m`}
              </Text>
            </YStack>
          </XStack>
        </LinearGradient>

        {/* Content */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <YStack gap="$4">
            {/* Photo Capture */}
            <YStack style={styles.card}>
              <XStack alignItems="center" gap="$2" marginBottom="$3">
                <Camera size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.textPrimary}>
                  Visit Photo *
                </Text>
              </XStack>

              {photoUri ? (
                <TouchableOpacity onPress={handleTakePhoto} activeOpacity={0.8}>
                  <Image source={{ uri: photoUri }} style={styles.photo} />
                  <Text fontSize="$2" color={THEME.primary} textAlign="center" marginTop="$2">
                    Tap to retake
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity onPress={handleTakePhoto} activeOpacity={0.8}>
                  <YStack style={styles.photoPlaceholder}>
                    <Camera size={48} color={THEME.primary} />
                    <Text fontSize="$4" fontWeight="600" color={THEME.textPrimary} marginTop="$2">
                      Take Photo
                    </Text>
                    <Text fontSize="$2" color={THEME.textSecondary} marginTop="$1">
                      Tap to open camera
                    </Text>
                  </YStack>
                </TouchableOpacity>
              )}
            </YStack>

            {/* New Contact Details */}
            <YStack style={styles.card}>
              <XStack alignItems="center" gap="$2" marginBottom="$3">
                <User size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.textPrimary}>
                  New Contact Details (Optional)
                </Text>
              </XStack>

              <YStack gap="$3">
                <YStack>
                  <Text fontSize="$2" color={THEME.textSecondary} marginBottom="$2">
                    Contact Name
                  </Text>
                  <Input
                    placeholder="Enter contact name"
                    value={newContactName}
                    onChangeText={setNewContactName}
                    backgroundColor={THEME.background}
                    borderColor="#E2E8F0"
                    fontSize="$4"
                    padding="$3"
                  />
                </YStack>

                <YStack>
                  <Text fontSize="$2" color={THEME.textSecondary} marginBottom="$2">
                    Contact Number
                  </Text>
                  <Input
                    placeholder="Enter contact number"
                    value={newContactNumber}
                    onChangeText={setNewContactNumber}
                    keyboardType="phone-pad"
                    backgroundColor={THEME.background}
                    borderColor="#E2E8F0"
                    fontSize="$4"
                    padding="$3"
                  />
                </YStack>

                <YStack>
                  <Text fontSize="$2" color={THEME.textSecondary} marginBottom="$2">
                    Position
                  </Text>
                  <Input
                    placeholder="e.g., Manager, Owner"
                    value={newContactPosition}
                    onChangeText={setNewContactPosition}
                    backgroundColor={THEME.background}
                    borderColor="#E2E8F0"
                    fontSize="$4"
                    padding="$3"
                  />
                </YStack>
              </YStack>
            </YStack>

            {/* Notes */}
            <YStack style={styles.card}>
              <XStack alignItems="center" gap="$2" marginBottom="$3">
                <FileText size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.textPrimary}>
                  Visit Notes (Optional)
                </Text>
              </XStack>

              <TextArea
                placeholder="Enter any notes about this visit..."
                value={notes}
                onChangeText={setNotes}
                backgroundColor={THEME.background}
                borderColor="#E2E8F0"
                fontSize="$4"
                padding="$3"
                numberOfLines={4}
              />
            </YStack>

            {/* Submit Button */}
            <TouchableOpacity
              onPress={handleSubmit}
              disabled={!withinGeofence || !photoUri || submitting}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={[THEME.gradientMiddle, THEME.primary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[
                  styles.submitButton,
                  { opacity: !withinGeofence || !photoUri || submitting ? 0.5 : 1 }
                ]}
              >
                {submitting ? (
                  <Spinner size="small" color="white" />
                ) : (
                  <>
                    <CheckCircle2 size={24} color="white" />
                    <Text color="white" fontSize="$5" fontWeight="800">
                      Submit
                    </Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>

            {!withinGeofence && (
              <YStack
                backgroundColor="#fef3c7"
                borderRadius="$3"
                padding="$3"
                borderLeftWidth={3}
                borderLeftColor="#f59e0b"
              >
                <Text fontSize="$2" color="#92400e" marginBottom="$1" fontWeight="600">
                  Location Required
                </Text>
                <Text fontSize="$3" color="#78350f" lineHeight={20}>
                  You must be within {GEOFENCE_THRESHOLD} meters of the store to record a visit. Move closer to enable the button.
                </Text>
              </YStack>
            )}
          </YStack>
        </ScrollView>
        </YStack>
      </KeyboardAvoidingView>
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
  photoPlaceholder: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 40,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photo: {
    width: '100%',
    height: 250,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
  },
  submitButton: {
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
