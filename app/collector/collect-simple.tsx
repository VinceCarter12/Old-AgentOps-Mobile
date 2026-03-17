import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, Alert, Image as RNImage } from 'react-native';
import { YStack, XStack, Text, Input, TextArea } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Store, DollarSign, Camera, FileText, MapPin, WifiOff } from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../lib/supabase';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { offlineStorage } from '../../lib/offlineStorage';
import NetInfo from '@react-native-community/netinfo';

const THEME = {
  primary: '#58a375',
  gradientStart: '#1a1817',
  gradientMiddle: '#2d4a3e',
  gradientEnd: '#58a375',
  background: '#F8FAFC',
  cardBg: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
};

export default function CollectPaymentSimpleScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  const [storeName, setStoreName] = useState<string>(params.storeName as string || '');
  const [amountCollected, setAmountCollected] = useState('');
  const [receiptPhoto, setReceiptPhoto] = useState<string | null>(null);
  const [collectionNotes, setCollectionNotes] = useState('');
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [collectorId, setCollectorId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(true);

  const fetchInitialData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setCollectorId(user.id);
    }

    // Get GPS location (optional)
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        await getCurrentLocation();
      }
    } catch {
      console.log('Location permission not granted');
    }
  };

  useEffect(() => {
    fetchInitialData();

    // Listen for network changes
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsOnline(state.isConnected === true && state.isInternetReachable === true);
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getCurrentLocation = async () => {
    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setCurrentLocation({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });
    } catch (error) {
      console.error('Error getting location:', error);
    }
  };

  const requestCameraPermission = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Camera permission is required to take receipt photos.');
      return false;
    }
    return true;
  };

  const handleTakePhoto = async () => {
    const hasPermission = await requestCameraPermission();
    if (!hasPermission) return;

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setReceiptPhoto(result.assets[0].uri);
    }
  };

  const uploadReceiptPhoto = async (uri: string): Promise<string | null> => {
    try {
      const fileExt = uri.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      const filePath = `receipts/${fileName}`;

      const response = await fetch(uri);
      const blob = await response.arrayBuffer();

      const { error: uploadError } = await supabase.storage
        .from('collection-receipts')
        .upload(filePath, blob, {
          contentType: 'image/jpeg',
        });

      if (uploadError) {
        console.error('Upload error:', uploadError);
        return null;
      }

      const { data: urlData } = supabase.storage
        .from('collection-receipts')
        .getPublicUrl(filePath);

      return urlData.publicUrl;
    } catch (error) {
      console.error('Error uploading photo:', error);
      return null;
    }
  };

  const validateForm = (): boolean => {
    if (!storeName || storeName.trim().length === 0) {
      Alert.alert('Validation Error', 'Please enter store name');
      return false;
    }

    const amount = parseFloat(amountCollected);
    if (!amountCollected || isNaN(amount) || amount <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid amount greater than 0');
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm() || !collectorId) return;

    setSubmitting(true);

    try {
      // Check network status
      const online = await offlineStorage.isOnline();
      setIsOnline(online);

      if (!online) {
        await saveOffline();
      } else {
        await saveOnline();
      }
    } catch (error: any) {
      console.error('Error submitting collection:', error);
      Alert.alert('Error', error.message || 'Failed to record collection');
    } finally {
      setSubmitting(false);
    }
  };

  const saveOffline = async () => {
    try {
      await offlineStorage.saveOfflineCollection({
        store_name: storeName,
        collected_by: collectorId!,
        amount_collected: parseFloat(amountCollected),
        payment_method: 'cash', // Always cash - this is what collector physically collects
        receipt_photo_uri: receiptPhoto || '',
        collection_notes: collectionNotes || null,
        gps_latitude: currentLocation?.latitude || null,
        gps_longitude: currentLocation?.longitude || null,
        collected_at: new Date().toISOString(),
      });

      Alert.alert(
        'Saved Offline',
        `Cash collection of ₱${parseFloat(amountCollected).toFixed(2)} from ${storeName} saved offline!\n\nIt will be synced automatically when you're back online.`,
        [
          {
            text: 'OK',
            onPress: () => {
              resetForm();
              router.back();
            },
          },
        ]
      );
    } catch (error: any) {
      console.error('Error saving offline:', error);
      throw error;
    }
  };

  const saveOnline = async () => {
    try {
      // Upload receipt photo if any
      let receiptPhotoUrl: string | null = null;
      if (receiptPhoto) {
        receiptPhotoUrl = await uploadReceiptPhoto(receiptPhoto);
      }

      // Create simple collection record - always cash since this is what collector physically receives
      const { error: insertError } = await supabase
        .from('collector_daily_collections')
        .insert({
          collector_id: collectorId!,
          store_name: storeName,
          amount_collected: parseFloat(amountCollected),
          payment_method: 'cash', // Always cash - collector only records what they physically collect
          receipt_photo_url: receiptPhotoUrl,
          collection_notes: collectionNotes || null,
          gps_latitude: currentLocation?.latitude || null,
          gps_longitude: currentLocation?.longitude || null,
          collected_at: new Date().toISOString(),
        });

      if (insertError) throw insertError;

      Alert.alert(
        'Success',
        `Cash collection of ₱${parseFloat(amountCollected).toFixed(2)} from ${storeName} recorded successfully!`,
        [
          {
            text: 'OK',
            onPress: () => {
              resetForm();
              router.back();
            },
          },
        ]
      );
    } catch (error: any) {
      console.error('Error saving online:', error);
      throw error;
    }
  };

  const resetForm = () => {
    setStoreName('');
    setAmountCollected('');
    setReceiptPhoto(null);
    setCollectionNotes('');
  };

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
                Cash Collection
              </Text>
              <Text color="#FFFFFF" fontSize="$3" opacity={0.9}>
                Record cash you physically collected
              </Text>
            </YStack>
            {!isOnline && (
              <YStack
                backgroundColor="rgba(245, 158, 11, 0.2)"
                paddingHorizontal="$3"
                paddingVertical="$2"
                borderRadius="$3"
                borderWidth={1}
                borderColor="rgba(245, 158, 11, 0.4)"
              >
                <XStack alignItems="center" gap="$2">
                  <WifiOff size={16} color="#F59E0B" />
                  <Text fontSize="$2" fontWeight="700" color="#F59E0B">
                    OFFLINE
                  </Text>
                </XStack>
              </YStack>
            )}
          </XStack>
        </LinearGradient>

        {/* Form */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        >
          <YStack gap="$4">
            {/* Store Name */}
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$5"
              padding="$4"
              borderWidth={1}
              borderColor="#E2E8F0"
              gap="$3"
            >
              <XStack alignItems="center" gap="$2">
                <Store size={20} color={THEME.primary} />
                <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                  Store Name
                </Text>
              </XStack>
              <Input
                value={storeName}
                onChangeText={setStoreName}
                placeholder="Enter store name"
                backgroundColor={THEME.background}
                borderColor="#E2E8F0"
                borderRadius="$4"
                padding="$3"
                fontSize="$4"
              />
            </YStack>

            {/* Amount Collected */}
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$5"
              padding="$4"
              borderWidth={1}
              borderColor="#E2E8F0"
              gap="$3"
            >
              <XStack alignItems="center" gap="$2">
                <DollarSign size={20} color={THEME.primary} />
                <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                  Cash Amount Collected
                </Text>
              </XStack>
              <XStack
                backgroundColor={THEME.background}
                borderRadius="$4"
                paddingHorizontal="$4"
                paddingVertical="$3"
                borderWidth={1}
                borderColor="#E2E8F0"
                alignItems="center"
                gap="$2"
              >
                <Text fontSize="$7" fontWeight="900" color={THEME.textSecondary}>
                  ₱
                </Text>
                <Input
                  flex={1}
                  fontSize="$8"
                  fontWeight="900"
                  value={amountCollected}
                  onChangeText={setAmountCollected}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  borderWidth={0}
                  backgroundColor="transparent"
                  paddingHorizontal={0}
                  color={THEME.textPrimary}
                />
              </XStack>
              <YStack
                backgroundColor="#ecfdf5"
                padding="$3"
                borderRadius="$3"
                borderLeftWidth={3}
                borderLeftColor={THEME.primary}
              >
                <Text fontSize="$2" color="#166534" fontWeight="600">
                  💡 Only enter the cash you physically collected. If customer paid via bank/GCash, don&apos;t include that amount here.
                </Text>
              </YStack>
            </YStack>

            {/* Receipt Photo (Optional) */}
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
                  Receipt Photo (Optional)
                </Text>
              </XStack>

              {receiptPhoto && (
                <RNImage
                  source={{ uri: receiptPhoto }}
                  style={{
                    width: '100%',
                    height: 200,
                    borderRadius: 12,
                    marginBottom: 8,
                  }}
                  resizeMode="cover"
                />
              )}

              <TouchableOpacity onPress={handleTakePhoto} activeOpacity={0.7}>
                <YStack
                  backgroundColor={THEME.background}
                  borderRadius="$4"
                  padding="$4"
                  borderWidth={2}
                  borderColor="#E2E8F0"
                  borderStyle="dashed"
                  alignItems="center"
                  gap="$2"
                >
                  <Camera size={32} color={THEME.primary} />
                  <Text fontSize="$4" fontWeight="600" color={THEME.primary}>
                    {receiptPhoto ? 'Retake Photo' : 'Take Photo'}
                  </Text>
                  <Text fontSize="$2" color={THEME.textSecondary}>
                    Tap to capture receipt
                  </Text>
                </YStack>
              </TouchableOpacity>
            </YStack>

            {/* Collection Notes */}
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$5"
              padding="$4"
              borderWidth={1}
              borderColor="#E2E8F0"
              gap="$3"
            >
              <XStack alignItems="center" gap="$2">
                <FileText size={20} color={THEME.primary} />
                <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                  Notes (Optional)
                </Text>
              </XStack>
              <TextArea
                value={collectionNotes}
                onChangeText={setCollectionNotes}
                placeholder="Add any notes about this collection..."
                backgroundColor={THEME.background}
                borderColor="#E2E8F0"
                borderRadius="$4"
                padding="$3"
                fontSize="$3"
                minHeight={80}
                numberOfLines={3}
              />
            </YStack>

            {/* GPS Location Indicator */}
            {currentLocation && (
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
                <Text fontSize="$2" color={THEME.textSecondary}>
                  GPS: {currentLocation.latitude.toFixed(6)}, {currentLocation.longitude.toFixed(6)}
                </Text>
              </YStack>
            )}

            {/* Submit Button */}
            <TouchableOpacity
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={submitting ? ['#94A3B8', '#94A3B8'] : [THEME.primary, THEME.gradientMiddle]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{
                  borderRadius: 16,
                  padding: 16,
                  alignItems: 'center',
                }}
              >
                <Text fontSize="$5" fontWeight="800" color="#FFFFFF">
                  {submitting ? 'Recording...' : 'Record Collection'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </YStack>
        </ScrollView>
      </YStack>
    </>
  );
}
