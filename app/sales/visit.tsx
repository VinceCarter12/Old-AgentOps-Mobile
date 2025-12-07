import { useState, useEffect } from 'react';
import { ScrollView, Alert, Image, TouchableOpacity, TextInput, StyleSheet, KeyboardAvoidingView, Platform, View } from 'react-native';
import { Text, YStack, XStack, Button, Card, Spinner } from 'tamagui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Camera, MapPin, CheckCircle, AlertCircle, ArrowLeft, Navigation, User, Phone, FileText, WifiOff, Cloud, Clock, ShoppingCart } from '@tamagui/lucide-icons';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import { supabase } from '../../lib/supabase';
import { offlineSyncService } from '../../lib/offlineSync';

const MAX_DISTANCE_METERS = 100;

// Helper function to get time until midnight
const getTimeUntilMidnight = () => {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 0); // Set to midnight of next day
  const diff = tomorrow.getTime() - now.getTime();

  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

  return { hours, minutes, totalMs: diff };
};

export default function SalesVisitScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();

  const assignmentId = params.assignmentId as string;
  const storeId = params.storeId as string;
  const storeName = params.storeName as string;
  const storeLatitude = parseFloat(params.storeLatitude as string);
  const storeLongitude = parseFloat(params.storeLongitude as string);
  const hasVisit = params.hasVisit === 'true';
  const visitStatus = params.visitStatus as string;

  // Form fields
  const [contactPerson, setContactPerson] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [remarks, setRemarks] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);

  // Location tracking
  const [currentLocation, setCurrentLocation] = useState<Location.LocationObject | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [loading, setLoading] = useState(false);
  const [visitSubmitted, setVisitSubmitted] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [timeUntilNextVisit, setTimeUntilNextVisit] = useState(getTimeUntilMidnight());

  useEffect(() => {
    requestLocationPermission();
    checkOnlineStatus();

    // Update countdown every minute if visit already completed
    if (hasVisit || visitSubmitted) {
      const interval = setInterval(() => {
        setTimeUntilNextVisit(getTimeUntilMidnight());
      }, 60000); // Update every minute

      return () => clearInterval(interval);
    }
  }, [hasVisit, visitSubmitted]);

  const checkOnlineStatus = async () => {
    const online = await offlineSyncService.isOnline();
    setIsOnline(online);
  };

  const requestLocationPermission = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Location permission is required.');
      return;
    }
    getCurrentLocation();
  };

  const getCurrentLocation = async () => {
    setGpsLoading(true);
    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      setCurrentLocation(location);

      const dist = calculateDistance(
        location.coords.latitude,
        location.coords.longitude,
        storeLatitude,
        storeLongitude
      );
      setDistance(dist);
    } catch (error) {
      console.error('Error getting location:', error);
      Alert.alert('Location Error', 'Failed to get your current location.');
    } finally {
      setGpsLoading(false);
    }
  };

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371000; // Earth's radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const handleTakePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Camera permission is required.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setPhoto(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Camera Error', 'Failed to take photo.');
    }
  };

  // Convert image URI to base64
  const convertImageToBase64 = async (uri: string): Promise<string> => {
    try {
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: 'base64',
      });
      return `data:image/jpeg;base64,${base64}`;
    } catch (error) {
      console.error('Error converting image to base64:', error);
      throw error;
    }
  };

  const uploadPhoto = async (uri: string): Promise<string> => {
    try {
      const response = await fetch(uri);
      const blob = await response.blob();

      const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = reject;
        reader.readAsArrayBuffer(blob);
      });

      const fileName = `visit_${Date.now()}.jpg`;
      const filePath = `sales_visits/${fileName}`;

      const { error } = await supabase.storage
        .from('store-photos')
        .upload(filePath, arrayBuffer, {
          contentType: 'image/jpeg',
          upsert: false,
        });

      if (error) throw error;

      const { data: urlData } = supabase.storage
        .from('store-photos')
        .getPublicUrl(filePath);

      return urlData.publicUrl;
    } catch (error) {
      console.error('Error uploading photo:', error);
      throw error;
    }
  };

  const handleSubmitVisit = async () => {
    // Validation
    if (!contactPerson.trim()) {
      Alert.alert('Required Field', 'Please enter contact person name');
      return;
    }

    if (!contactNumber.trim()) {
      Alert.alert('Required Field', 'Please enter contact number');
      return;
    }

    if (!photo) {
      Alert.alert('Photo Required', 'Please take a photo of the store');
      return;
    }

    if (!currentLocation) {
      Alert.alert('Location Required', 'Please tap "Get My Location" button');
      return;
    }

    if (distance === null || distance > MAX_DISTANCE_METERS) {
      Alert.alert(
        'Too Far Away',
        `You must be within ${MAX_DISTANCE_METERS} meters of the store. Current distance: ${distance?.toFixed(0) || 'unknown'}m`
      );
      return;
    }

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Check if online
      const online = await offlineSyncService.isOnline();

      if (online) {
        // ONLINE: Submit directly to Supabase
        const photoUrl = await uploadPhoto(photo);

        const { error: visitError } = await supabase
          .from('sales_visits')
          .insert({
            assignment_id: assignmentId,
            sales_agent_id: user.id,
            store_id: storeId,
            check_in_time: new Date().toISOString(),
            check_out_time: new Date().toISOString(),
            gps_latitude: currentLocation.coords.latitude,
            gps_longitude: currentLocation.coords.longitude,
            distance_from_store: distance,
            visit_photo_url: photoUrl,
            contact_person: contactPerson,
            contact_number: contactNumber,
            notes: remarks,
            status: 'COMPLETED',
          });

        if (visitError) throw visitError;

        await supabase
          .from('stores')
          .update({
            contact_person: contactPerson,
            contact_number: contactNumber,
            remarks: remarks,
            store_photo_url: photoUrl,
          })
          .eq('id', storeId);

        setVisitSubmitted(true);

        Alert.alert(
          '✓ Visit Submitted',
          'Your visit has been recorded successfully!',
          [{ text: 'OK', onPress: () => router.back() }]
        );
      } else {
        // OFFLINE: Queue for later sync
        const photoBase64 = await convertImageToBase64(photo);

        await offlineSyncService.queueSalesVisit({
          timestamp: Date.now(),
          assignment_id: assignmentId,
          sales_agent_id: user.id,
          store_id: storeId,
          store_name: storeName,
          check_in_time: new Date().toISOString(),
          check_out_time: new Date().toISOString(),
          gps_latitude: currentLocation.coords.latitude,
          gps_longitude: currentLocation.coords.longitude,
          distance_from_store: distance,
          visit_photo_base64: photoBase64,
          contact_person: contactPerson,
          contact_number: contactNumber,
          notes: remarks,
          status: 'COMPLETED',
          store_contact_person: contactPerson,
          store_contact_number: contactNumber,
          store_remarks: remarks,
        });

        setVisitSubmitted(true);

        Alert.alert(
          '📡 Visit Queued',
          'You are offline. Your visit has been saved and will be synced automatically when you reconnect to the internet.',
          [{ text: 'OK', onPress: () => router.back() }]
        );
      }
    } catch (error: any) {
      console.error('Error submitting visit:', error);
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const isWithinRange = distance !== null && distance <= MAX_DISTANCE_METERS;
  const DistanceIcon = isWithinRange ? CheckCircle : AlertCircle;
  const distanceColor = isWithinRange ? '#2b805c' : '#ef4444';

  // Can only submit once per day (resets at midnight)
  const canSubmit = !loading && !hasVisit && !visitSubmitted && isWithinRange && photo && contactPerson && contactNumber && currentLocation;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ flex: 1 }}
      keyboardVerticalOffset={0}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: '#f8fafc' }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <YStack flex={1}>
          {/* Header with proper safe area */}
          <YStack 
            backgroundColor="#2b805c" 
            paddingHorizontal="$5" 
            paddingBottom="$5"
            style={{ paddingTop: insets.top + 16 }}
          >
            <XStack alignItems="center" gap="$4" marginBottom="$3">
              <TouchableOpacity 
                onPress={() => router.back()}
                style={styles.backButton}
                activeOpacity={0.7}
              >
                <ArrowLeft size={22} color="white" />
              </TouchableOpacity>
              <YStack flex={1}>
                <XStack alignItems="center" gap="$2">
                  <Text fontSize={24} fontWeight="700" color="white">
                    Store Visit
                  </Text>
                  {!isOnline && (
                    <View
                      style={{
                        backgroundColor: '#f59e0b',
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 12,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <WifiOff size={14} color="white" />
                      <Text fontSize={12} fontWeight="700" color="white">
                        Offline
                      </Text>
                    </View>
                  )}
                </XStack>
                <Text fontSize={15} color="white" opacity={0.85} marginTop="$1">
                  {storeName}
                </Text>
              </YStack>
            </XStack>
          </YStack>

          {/* Success Banner - shown when visit already completed */}
          {(hasVisit || visitSubmitted) && (
            <YStack gap="$3" marginHorizontal="$4" marginTop="$4">
              <YStack
                backgroundColor="#dcfce7"
                padding="$4"
                borderRadius="$4"
                borderWidth={1}
                borderColor="#86efac"
              >
                <XStack alignItems="center" gap="$3">
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: '#2b805c',
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    <CheckCircle size={24} color="white" />
                  </View>
                  <YStack flex={1}>
                    <Text fontSize={17} fontWeight="700" color="#166534">
                      Visit Completed Today
                    </Text>
                    <XStack alignItems="center" gap="$2" marginTop="$2">
                      <Clock size={16} color="#166534" />
                      <Text fontSize={14} color="#166534" opacity={0.9} fontWeight="600">
                        Next visit available in: {timeUntilNextVisit.hours}h {timeUntilNextVisit.minutes}m
                      </Text>
                    </XStack>
                    <Text fontSize={13} color="#166534" opacity={0.7} marginTop="$1">
                      You can visit this store again after 12:00 AM tomorrow
                    </Text>
                  </YStack>
                </XStack>
              </YStack>

              {/* Create Order Button */}
              <TouchableOpacity
                style={styles.createOrderButton}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  router.push({
                    pathname: '/sales/create-order',
                    params: { storeId }
                  });
                }}
                activeOpacity={0.8}
              >
                <View style={styles.createOrderIconContainer}>
                  <ShoppingCart size={24} color="white" />
                </View>
                <YStack flex={1}>
                  <Text fontSize={17} fontWeight="700" color="white">
                    Create Sales Order
                  </Text>
                  <Text fontSize={14} color="white" opacity={0.9} marginTop="$1">
                    Create a new order for this store
                  </Text>
                </YStack>
                <View style={{ transform: [{ rotate: '180deg' }] }}>
                  <ArrowLeft size={22} color="white" />
                </View>
              </TouchableOpacity>
            </YStack>
          )}

          <YStack padding="$4" gap="$4">
            {/* GPS Location Card */}
            <Card 
              bordered 
              padding="$5" 
              backgroundColor="white"
              borderRadius="$5"
              borderColor="#e2e8f0"
            >
              <YStack gap="$4">
                <XStack alignItems="center" gap="$3">
                  <YStack 
                    backgroundColor="#ecfdf5" 
                    padding="$2.5" 
                    borderRadius="$3"
                  >
                    <MapPin size={22} color="#2b805c" />
                  </YStack>
                  <Text fontSize={18} fontWeight="700" color="#1e293b">
                    GPS Location
                  </Text>
                </XStack>

                {currentLocation && distance !== null ? (
                  <>
                    <XStack alignItems="center" justifyContent="space-between">
                      <YStack>
                        <Text fontSize={42} fontWeight="800" color={distanceColor}>
                          {distance.toFixed(0)}
                          <Text fontSize={20} fontWeight="600">m</Text>
                        </Text>
                        <Text fontSize={14} color="#64748b" marginTop="$1">
                          Distance from store
                        </Text>
                      </YStack>
                      <YStack 
                        backgroundColor={isWithinRange ? '#ecfdf5' : '#fef2f2'} 
                        padding="$3" 
                        borderRadius="$4"
                      >
                        <DistanceIcon size={48} color={distanceColor} />
                      </YStack>
                    </XStack>

                    <YStack
                      backgroundColor={isWithinRange ? '#ecfdf5' : '#fef2f2'}
                      padding="$4"
                      borderRadius="$4"
                      borderWidth={1.5}
                      borderColor={isWithinRange ? '#a7f3d0' : '#fecaca'}
                    >
                      <Text 
                        fontSize={15} 
                        fontWeight="600"
                        color={isWithinRange ? '#166534' : '#991b1b'} 
                        textAlign="center"
                      >
                        {isWithinRange
                          ? '✓ Within range! You can submit this visit.'
                          : `✗ Too far. Must be within ${MAX_DISTANCE_METERS}m.`}
                      </Text>
                    </YStack>

                    <Text fontSize={13} color="#94a3b8">
                      📍 {currentLocation.coords.latitude.toFixed(6)}, {currentLocation.coords.longitude.toFixed(6)}
                    </Text>
                  </>
                ) : (
                  <YStack 
                    backgroundColor="#f8fafc" 
                    padding="$4" 
                    borderRadius="$3"
                    alignItems="center"
                  >
                    <Text fontSize={15} color="#64748b" textAlign="center">
                      Tap the button below to get your current location
                    </Text>
                  </YStack>
                )}

                <TouchableOpacity
                  style={[
                    styles.primaryButton,
                    styles.locationButton,
                    (hasVisit || visitSubmitted || gpsLoading) && styles.buttonDisabled
                  ]}
                  onPress={getCurrentLocation}
                  disabled={hasVisit || visitSubmitted || gpsLoading}
                  activeOpacity={0.8}
                >
                  {gpsLoading ? (
                    <Spinner color="white" size="small" />
                  ) : (
                    <Navigation size={22} color="white" />
                  )}
                  <Text style={styles.buttonText}>
                    {gpsLoading ? 'Getting Location...' : 'Get My Location'}
                  </Text>
                </TouchableOpacity>
              </YStack>
            </Card>

            {/* Contact Information Card */}
            <Card 
              bordered 
              padding="$5" 
              backgroundColor="white"
              borderRadius="$5"
              borderColor="#e2e8f0"
            >
              <YStack gap="$4">
                <XStack alignItems="center" gap="$3">
                  <YStack 
                    backgroundColor="#ecfdf5" 
                    padding="$2.5" 
                    borderRadius="$3"
                  >
                    <User size={22} color="#2b805c" />
                  </YStack>
                  <Text fontSize={18} fontWeight="700" color="#1e293b">
                    Contact Information
                  </Text>
                </XStack>

                <YStack gap="$2">
                  <Text fontSize={14} fontWeight="600" color="#475569">
                    Contact Person <Text color="#ef4444">*</Text>
                  </Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter contact person name"
                    placeholderTextColor="#94a3b8"
                    value={contactPerson}
                    onChangeText={setContactPerson}
                    editable={!hasVisit && !visitSubmitted}
                  />
                </YStack>

                <YStack gap="$2">
                  <Text fontSize={14} fontWeight="600" color="#475569">
                    Contact Number <Text color="#ef4444">*</Text>
                  </Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter contact number"
                    placeholderTextColor="#94a3b8"
                    value={contactNumber}
                    onChangeText={setContactNumber}
                    keyboardType="phone-pad"
                    editable={!hasVisit && !visitSubmitted}
                  />
                </YStack>
              </YStack>
            </Card>

            {/* Remarks Card */}
            <Card 
              bordered 
              padding="$5" 
              backgroundColor="white"
              borderRadius="$5"
              borderColor="#e2e8f0"
            >
              <YStack gap="$4">
                <XStack alignItems="center" gap="$3">
                  <YStack 
                    backgroundColor="#ecfdf5" 
                    padding="$2.5" 
                    borderRadius="$3"
                  >
                    <FileText size={22} color="#2b805c" />
                  </YStack>
                  <Text fontSize={18} fontWeight="700" color="#1e293b">
                    Remarks
                  </Text>
                </XStack>

                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="Enter any remarks or notes..."
                  placeholderTextColor="#94a3b8"
                  value={remarks}
                  onChangeText={setRemarks}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  editable={!hasVisit && !visitSubmitted}
                />
              </YStack>
            </Card>

            {/* Photo Capture Card */}
            <Card 
              bordered 
              padding="$5" 
              backgroundColor="white"
              borderRadius="$5"
              borderColor="#e2e8f0"
            >
              <YStack gap="$4">
                <XStack alignItems="center" gap="$3">
                  <YStack 
                    backgroundColor="#ecfdf5" 
                    padding="$2.5" 
                    borderRadius="$3"
                  >
                    <Camera size={22} color="#2b805c" />
                  </YStack>
                  <Text fontSize={18} fontWeight="700" color="#1e293b">
                    Store Photo
                  </Text>
                  <YStack 
                    backgroundColor="#fef2f2" 
                    paddingHorizontal="$2" 
                    paddingVertical="$1" 
                    borderRadius="$2"
                  >
                    <Text fontSize={12} fontWeight="600" color="#ef4444">
                      Required
                    </Text>
                  </YStack>
                </XStack>

                {photo ? (
                  <YStack gap="$4">
                    <YStack borderRadius="$4" overflow="hidden">
                      <Image
                        source={{ uri: photo }}
                        style={{ width: '100%', height: 220, borderRadius: 12 }}
                        resizeMode="cover"
                      />
                    </YStack>
                    <TouchableOpacity
                      style={[
                        styles.primaryButton,
                        styles.retakeButton,
                        (hasVisit || visitSubmitted) && styles.buttonDisabled
                      ]}
                      onPress={handleTakePhoto}
                      disabled={hasVisit || visitSubmitted}
                      activeOpacity={0.8}
                    >
                      <Camera size={20} color="white" />
                      <Text style={styles.buttonText}>Retake Photo</Text>
                    </TouchableOpacity>
                  </YStack>
                ) : (
                  <TouchableOpacity
                    style={[
                      styles.primaryButton,
                      styles.cameraButton,
                      (hasVisit || visitSubmitted) && styles.buttonDisabled
                    ]}
                    onPress={handleTakePhoto}
                    disabled={hasVisit || visitSubmitted}
                    activeOpacity={0.8}
                  >
                    <Camera size={24} color="white" />
                    <Text style={styles.buttonText}>Take Photo</Text>
                  </TouchableOpacity>
                )}
              </YStack>
            </Card>

            {/* Submit Button */}
            <TouchableOpacity
              style={[
                styles.submitButton,
                !canSubmit && styles.submitButtonDisabled
              ]}
              onPress={handleSubmitVisit}
              disabled={!canSubmit}
              activeOpacity={0.8}
            >
              {loading && <Spinner color="white" size="small" />}
              <Text style={styles.submitButtonText}>
                {loading
                  ? 'Submitting...'
                  : hasVisit || visitSubmitted
                    ? '✓ Completed Today'
                    : 'Submit Visit'
                }
              </Text>
            </TouchableOpacity>

            {/* Store Info */}
            <Card 
              bordered 
              padding="$4" 
              backgroundColor="#f1f5f9"
              borderRadius="$4"
              borderColor="#e2e8f0"
            >
              <YStack gap="$2">
                <Text fontSize={15} fontWeight="700" color="#475569">
                  Store Details
                </Text>
                <Text fontSize={13} color="#64748b">
                  📍 GPS: {storeLatitude.toFixed(6)}, {storeLongitude.toFixed(6)}
                </Text>
                <Text fontSize={13} color="#64748b">
                  📏 Max Distance: {MAX_DISTANCE_METERS}m
                </Text>
              </YStack>
            </Card>

            {/* Bottom spacing */}
            <YStack height={20} />
          </YStack>
        </YStack>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#1e293b',
  },
  textArea: {
    minHeight: 120,
    paddingTop: 16,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 14,
  },
  locationButton: {
    backgroundColor: '#2b805c',
  },
  cameraButton: {
    backgroundColor: '#2b805c',
    paddingVertical: 20,
  },
  retakeButton: {
    backgroundColor: '#64748b',
  },
  buttonDisabled: {
    backgroundColor: '#cbd5e1',
    opacity: 0.6,
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: '#2b805c',
    paddingVertical: 20,
    paddingHorizontal: 32,
    borderRadius: 16,
  },
  submitButtonDisabled: {
    backgroundColor: '#94a3b8',
  },
  submitButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '700',
  },
  createOrderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#2563eb',
    padding: 18,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  createOrderIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});