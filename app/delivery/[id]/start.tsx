import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, Alert, StyleSheet, View, Image as RNImage } from 'react-native';
import { YStack, XStack, Text, Button, Spinner, Input } from 'tamagui';
import { ArrowLeft, Truck, Gauge, MapPin, Camera } from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../../lib/supabase';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';

const PRIMARY_GREEN = '#2b805c';

export default function StartDeliveryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams();

  const [loading, setLoading] = useState(false);
  const [kmOut, setKmOut] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [odometerPhotoUri, setOdometerPhotoUri] = useState<string | null>(null);

  useEffect(() => {
    fetchOrderDetails();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchOrderDetails = async () => {
    try {
      const { data, error } = await supabase
        .from('delivery_orders')
        .select('order_number')
        .eq('id', id)
        .single();

      if (error) throw error;
      if (data) setOrderNumber(data.order_number);
    } catch (error) {
      console.error('Error fetching order:', error);
    }
  };

  const takeOdometerPhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Camera permission is required to take odometer photo');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setOdometerPhotoUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Error', 'Failed to take photo');
    }
  };

  const uploadOdometerPhoto = async (uri: string) => {
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      const arrayBuffer = await new Response(blob).arrayBuffer();

      const timestamp = Date.now();
      const path = `deliveries/${id}/odometer_out_${timestamp}.jpg`;

      const { data, error } = await supabase.storage
        .from('delivery-proofs')
        .upload(path, arrayBuffer, {
          contentType: 'image/jpeg',
          upsert: false,
        });

      if (error) throw error;

      const { data: urlData } = supabase.storage
        .from('delivery-proofs')
        .getPublicUrl(data.path);

      return urlData.publicUrl;
    } catch (error) {
      console.error('Upload error:', error);
      throw error;
    }
  };

  const handleSubmit = async () => {
    if (!kmOut.trim() || isNaN(parseFloat(kmOut)) || parseFloat(kmOut) <= 0) {
      Alert.alert('Error', 'Please enter a valid odometer reading');
      return;
    }

    if (!odometerPhotoUri) {
      Alert.alert('Error', 'Please take a photo of the odometer');
      return;
    }

    setLoading(true);

    try {
      // Get current GPS location
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Error', 'Location permission is required to start delivery');
        setLoading(false);
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const location = {
        latitude: currentLocation.coords.latitude,
        longitude: currentLocation.coords.longitude,
      };

      // Upload odometer photo
      const odometerPhotoUrl = await uploadOdometerPhoto(odometerPhotoUri);

      const { error } = await supabase
        .from('delivery_orders')
        .update({
          status: 'IN_TRANSIT',
          started_at: new Date().toISOString(),
          time_out: new Date().toISOString(),
          start_latitude: location.latitude,
          start_longitude: location.longitude,
          km_out: parseFloat(kmOut),
          km_out_photo_url: odometerPhotoUrl,
        })
        .eq('id', id);

      if (error) throw error;

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // Navigate back to the delivery list instead of the detail page
      router.replace('/delivery');
    } catch (error: any) {
      console.error('Error starting delivery:', error);
      Alert.alert('Error', error.message || 'Failed to start delivery');
    } finally {
      setLoading(false);
    }
  };

  return (
    <YStack flex={1} backgroundColor="#f9fafb">
      {/* Header */}
      <LinearGradient
        colors={['#1e5c44', '#2b805c']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, { paddingTop: insets.top + 12 }]}
      >
        <XStack alignItems="center" gap={12} marginBottom="$3">
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
            activeOpacity={0.7}
          >
            <ArrowLeft size={24} color="white" />
          </TouchableOpacity>
          <YStack flex={1}>
            <Text fontSize={26} fontWeight="900" color="white" letterSpacing={-0.5}>
              Start Delivery
            </Text>
            <Text fontSize={15} color="rgba(255,255,255,0.95)" fontWeight="500">
              {orderNumber || 'Loading...'}
            </Text>
          </YStack>
        </XStack>
      </LinearGradient>

      <ScrollView style={{ flex: 1 }}>
        <YStack padding="$4" gap="$4" paddingBottom="$32">
          {/* Info Card */}
          <View style={styles.infoCard}>
            <XStack alignItems="center" gap="$3" marginBottom="$3">
              <View style={styles.infoIcon}>
                <Truck size={24} color={PRIMARY_GREEN} />
              </View>
              <YStack flex={1}>
                <Text fontSize={18} fontWeight="800" color="#1e293b" letterSpacing={-0.3}>
                  Starting Your Delivery
                </Text>
                <Text fontSize={13} color="#64748b" marginTop="$1" lineHeight={18}>
                  Record your vehicle&apos;s odometer reading before departing
                </Text>
              </YStack>
            </XStack>
          </View>

          {/* KM Out Input */}
          <View style={styles.card}>
            <XStack alignItems="center" gap="$2" marginBottom="$3">
              <Gauge size={20} color={PRIMARY_GREEN} />
              <Text fontSize="$5" fontWeight="900" color="#111827">
                Odometer Reading (KM Out) *
              </Text>
            </XStack>
            <Input
              placeholder="Enter current odometer reading"
              value={kmOut}
              onChangeText={setKmOut}
              keyboardType="decimal-pad"
              backgroundColor="#f9fafb"
              borderColor="#e5e7eb"
              borderWidth={1}
              borderRadius="$4"
              fontSize="$5"
              height={56}
              paddingHorizontal="$4"
              style={{ fontSize: 18, fontWeight: '600' }}
            />
            <Text fontSize="$2" color="#64748b" marginTop="$2">
              Check your vehicle&apos;s odometer and enter the exact reading
            </Text>
          </View>

          {/* Odometer Photo */}
          <View style={styles.card}>
            <XStack alignItems="center" gap="$2" marginBottom="$3">
              <Camera size={20} color={PRIMARY_GREEN} />
              <Text fontSize="$5" fontWeight="900" color="#111827">
                Odometer Photo *
              </Text>
            </XStack>
            {odometerPhotoUri ? (
              <YStack gap="$3">
                <RNImage
                  source={{ uri: odometerPhotoUri }}
                  style={{ width: '100%', height: 200, borderRadius: 8 }}
                  resizeMode="cover"
                />
                <Button
                  variant="outlined"
                  onPress={takeOdometerPhoto}
                  icon={<Camera size={18} />}
                  height={50}
                  borderRadius="$4"
                  pressStyle={{ opacity: 0.8, scale: 0.98 }}
                >
                  <Text fontWeight="700" fontSize="$4">Retake Photo</Text>
                </Button>
              </YStack>
            ) : (
              <Button
                backgroundColor={PRIMARY_GREEN}
                onPress={takeOdometerPhoto}
                icon={<Camera size={22} color="white" />}
                height={56}
                borderRadius="$4"
                pressStyle={{ opacity: 0.8, scale: 0.98 }}
              >
                <Text color="white" fontWeight="700" fontSize="$5">Take Odometer Photo</Text>
              </Button>
            )}
            <Text fontSize="$2" color="#64748b" marginTop="$2">
              Take a clear photo of your vehicle&apos;s odometer display
            </Text>
          </View>

          {/* GPS Location Info */}
          <View style={styles.noteCard}>
            <XStack alignItems="flex-start" gap="$2">
              <MapPin size={18} color="#0ea5e9" style={{ marginTop: 2 }} />
              <YStack flex={1}>
                <Text fontSize={13} fontWeight="700" color="#0369a1" marginBottom="$1">
                  GPS Location Will Be Recorded
                </Text>
                <Text fontSize={12} color="#075985" lineHeight={18}>
                  Your current GPS coordinates will be automatically captured when you start the delivery.
                </Text>
              </YStack>
            </XStack>
          </View>
        </YStack>
      </ScrollView>

      {/* Submit Button */}
      <View style={styles.footer}>
        <Button
          backgroundColor={PRIMARY_GREEN}
          onPress={handleSubmit}
          disabled={loading}
          height={58}
          borderRadius={16}
          pressStyle={{ opacity: 0.8, scale: 0.98 }}
          style={styles.submitButton}
        >
          {loading ? (
            <Spinner color="white" />
          ) : (
            <XStack alignItems="center" gap="$2">
              <Truck size={24} color="white" />
              <Text color="white" fontWeight="800" fontSize={17} letterSpacing={-0.3}>
                Start Delivery
              </Text>
            </XStack>
          )}
        </Button>
      </View>
    </YStack>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingBottom: 24,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 8,
  },
  backButton: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  infoCard: {
    backgroundColor: '#ecfdf5',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  infoIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 18,
    borderWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  noteCard: {
    backgroundColor: '#e0f2fe',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 8,
  },
  submitButton: {
    shadowColor: PRIMARY_GREEN,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
});
