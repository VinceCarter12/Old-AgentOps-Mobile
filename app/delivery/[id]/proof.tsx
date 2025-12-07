import { useState, useEffect, useRef } from 'react';
import { ScrollView, TouchableOpacity, Alert, Image as RNImage } from 'react-native';
import { YStack, XStack, Text, Button, Spinner, Input, TextArea } from 'tamagui';
import {
  ArrowLeft,
  Camera,
  FileSignature,
  User,
  MapPin,
  FileText,
  CheckCircle,
  Image as ImageIcon
} from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../../lib/supabase';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import SignatureCanvas from 'react-native-signature-canvas';
import { decode, encode } from 'base64-arraybuffer';

const PRIMARY_GREEN = '#58a375';

export default function ProofOfDeliveryScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const signatureRef = useRef<any>(null);

  const [loading, setLoading] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [receiverName, setReceiverName] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [gpsCoords, setGpsCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [dieselPhotoUri, setDieselPhotoUri] = useState<string | null>(null);

  useEffect(() => {
    requestPermissions();
    getCurrentLocation();
  }, []);

  const requestPermissions = async () => {
    const { status: cameraStatus } = await ImagePicker.requestCameraPermissionsAsync();
    const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();

    if (cameraStatus !== 'granted' || locationStatus !== 'granted') {
      Alert.alert(
        'Permissions Required',
        'Camera and location permissions are required to complete delivery proof'
      );
    }
  };

  const getCurrentLocation = async () => {
    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setGpsCoords({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });
    } catch (error) {
      console.error('Error getting location:', error);
      Alert.alert('Warning', 'Could not get current location');
    }
  };

  const takePhoto = async () => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setPhotoUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Error', 'Failed to take photo');
    }
  };

  const takeDieselPhoto = async () => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setDieselPhotoUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error taking diesel photo:', error);
      Alert.alert('Error', 'Failed to take diesel photo');
    }
  };

  const handleSignature = (signature: string) => {
    setSignatureData(signature);
    setShowSignaturePad(false);
  };

  const clearSignature = () => {
    setSignatureData(null);
    if (signatureRef.current) {
      signatureRef.current.clearSignature();
    }
  };

  const validateForm = () => {
    if (!photoUri) {
      Alert.alert('Error', 'Please take a delivery photo');
      return false;
    }
    if (!signatureData) {
      Alert.alert('Error', 'Please capture receiver signature');
      return false;
    }
    if (!receiverName.trim()) {
      Alert.alert('Error', 'Please enter receiver name');
      return false;
    }
    if (!gpsCoords) {
      Alert.alert('Error', 'GPS coordinates are required');
      return false;
    }
    return true;
  };

  const uploadImage = async (uri: string, bucket: string, path: string) => {
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      const arrayBuffer = await new Response(blob).arrayBuffer();

      const { data, error } = await supabase.storage
        .from(bucket)
        .upload(path, arrayBuffer, {
          contentType: 'image/jpeg',
          upsert: false,
        });

      if (error) throw error;
      return data.path;
    } catch (error) {
      console.error('Upload error:', error);
      throw error;
    }
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    setLoading(true);

    try {
      const timestamp = Date.now();
      const photoPath = `deliveries/${id}/photo_${timestamp}.jpg`;
      const signaturePath = `deliveries/${id}/signature_${timestamp}.jpg`;

      // Upload delivery photo
      const photoUploadPath = await uploadImage(photoUri!, 'delivery-proofs', photoPath);
      const { data: photoUrlData } = supabase.storage
        .from('delivery-proofs')
        .getPublicUrl(photoUploadPath);

      // Upload signature
      const signatureUploadPath = await uploadImage(signatureData!, 'delivery-proofs', signaturePath);
      const { data: signatureUrlData } = supabase.storage
        .from('delivery-proofs')
        .getPublicUrl(signatureUploadPath);

      // Upload diesel photo if provided
      let dieselPhotoUrl = null;
      if (dieselPhotoUri) {
        const dieselPhotoPath = `deliveries/${id}/diesel_${timestamp}.jpg`;
        const dieselUploadPath = await uploadImage(dieselPhotoUri, 'delivery-proofs', dieselPhotoPath);
        const { data: dieselUrlData } = supabase.storage
          .from('delivery-proofs')
          .getPublicUrl(dieselUploadPath);
        dieselPhotoUrl = dieselUrlData.publicUrl;
      }

      // Update delivery order - GPS distance will be auto-calculated by database trigger
      const { error } = await supabase
        .from('delivery_orders')
        .update({
          status: 'DELIVERED',
          delivered_at: new Date().toISOString(),
          time_in: new Date().toISOString(),
          receiver_name: receiverName.trim(),
          receiver_signature_url: signatureUrlData.publicUrl,
          delivery_photo_url: photoUrlData.publicUrl,
          diesel_proof_url: dieselPhotoUrl,
          gps_latitude: gpsCoords!.latitude,
          gps_longitude: gpsCoords!.longitude,
          end_latitude: gpsCoords!.latitude,
          end_longitude: gpsCoords!.longitude,
          delivery_notes_agent: deliveryNotes.trim() || null,
        })
        .eq('id', id);

      if (error) throw error;

      Alert.alert(
        'Success',
        'Delivery completed successfully!',
        [
          {
            text: 'OK',
            onPress: () => router.replace('/delivery'),
          },
        ]
      );
    } catch (error: any) {
      console.error('Error completing delivery:', error);
      Alert.alert('Error', error.message || 'Failed to complete delivery');
    } finally {
      setLoading(false);
    }
  };

  return (
    <YStack flex={1} backgroundColor="#f9fafb">
      {/* Header */}
      <LinearGradient
        colors={[PRIMARY_GREEN, '#3a9970']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <YStack paddingTop="$12" paddingBottom="$5" paddingHorizontal="$4">
          <XStack alignItems="center" gap="$3">
            <TouchableOpacity onPress={() => router.back()}>
              <ArrowLeft size={24} color="white" />
            </TouchableOpacity>
            <YStack flex={1}>
              <Text fontSize="$7" fontWeight="900" color="white">
                Proof of Delivery
              </Text>
              <Text fontSize="$3" color="rgba(255,255,255,0.9)">
                Complete delivery confirmation
              </Text>
            </YStack>
          </XStack>
        </YStack>
      </LinearGradient>

      {showSignaturePad ? (
        <YStack flex={1} backgroundColor="white">
          <YStack padding="$4" borderBottomWidth={1} borderBottomColor="#e5e7eb">
            <Text fontSize="$5" fontWeight="700" color="#111827">
              Sign Below
            </Text>
            <Text fontSize="$3" color="#6b7280" marginTop="$1">
              Receiver's signature
            </Text>
          </YStack>
          <YStack flex={1}>
            <SignatureCanvas
              ref={signatureRef}
              onOK={handleSignature}
              descriptionText="Sign above"
              clearText="Clear"
              confirmText="Save"
              webStyle={`
                .m-signature-pad {
                  box-shadow: none;
                  border: none;
                }
                .m-signature-pad--body {
                  border: none;
                }
                .m-signature-pad--footer {
                  display: none;
                }
              `}
            />
          </YStack>
          <YStack padding="$4" gap="$3" borderTopWidth={1} borderTopColor="#e5e7eb">
            <Button
              backgroundColor={PRIMARY_GREEN}
              onPress={() => signatureRef.current?.readSignature()}
              height={56}
              borderRadius="$4"
              pressStyle={{ opacity: 0.8, scale: 0.98 }}
            >
              <Text color="white" fontWeight="700" fontSize="$5">Save Signature</Text>
            </Button>
            <Button
              variant="outlined"
              onPress={() => setShowSignaturePad(false)}
              height={50}
              borderRadius="$4"
              pressStyle={{ opacity: 0.8, scale: 0.98 }}
            >
              <Text fontWeight="700" fontSize="$4">Cancel</Text>
            </Button>
          </YStack>
        </YStack>
      ) : (
        <ScrollView flex={1}>
          <YStack padding="$4" gap="$4" paddingBottom="$32">
            {/* Delivery Photo */}
            <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" gap="$3">
              <XStack alignItems="center" gap="$2">
                <Camera size={20} color={PRIMARY_GREEN} />
                <Text fontSize="$5" fontWeight="900" color="#111827">
                  Delivery Photo *
                </Text>
              </XStack>
              {photoUri ? (
                <YStack gap="$3">
                  <RNImage
                    source={{ uri: photoUri }}
                    style={{ width: '100%', height: 200, borderRadius: 8 }}
                    resizeMode="cover"
                  />
                  <Button
                    variant="outlined"
                    onPress={takePhoto}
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
                  onPress={takePhoto}
                  icon={<Camera size={22} color="white" />}
                  height={56}
                  borderRadius="$4"
                  pressStyle={{ opacity: 0.8, scale: 0.98 }}
                >
                  <Text color="white" fontWeight="700" fontSize="$5">Take Photo</Text>
                </Button>
              )}
            </YStack>

            {/* Signature */}
            <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" gap="$3">
              <XStack alignItems="center" gap="$2">
                <FileSignature size={20} color={PRIMARY_GREEN} />
                <Text fontSize="$5" fontWeight="900" color="#111827">
                  Receiver Signature *
                </Text>
              </XStack>
              {signatureData ? (
                <YStack gap="$3">
                  <RNImage
                    source={{ uri: signatureData }}
                    style={{ width: '100%', height: 150, borderRadius: 8, backgroundColor: '#f9fafb' }}
                    resizeMode="contain"
                  />
                  <Button
                    variant="outlined"
                    onPress={() => setShowSignaturePad(true)}
                    icon={<FileSignature size={18} />}
                    height={50}
                    borderRadius="$4"
                    pressStyle={{ opacity: 0.8, scale: 0.98 }}
                  >
                    <Text fontWeight="700" fontSize="$4">Recapture Signature</Text>
                  </Button>
                </YStack>
              ) : (
                <Button
                  backgroundColor={PRIMARY_GREEN}
                  onPress={() => setShowSignaturePad(true)}
                  icon={<FileSignature size={22} color="white" />}
                  height={56}
                  borderRadius="$4"
                  pressStyle={{ opacity: 0.8, scale: 0.98 }}
                >
                  <Text color="white" fontWeight="700" fontSize="$5">Capture Signature</Text>
                </Button>
              )}
            </YStack>

            {/* Receiver Name */}
            <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" gap="$3">
              <XStack alignItems="center" gap="$2">
                <User size={20} color={PRIMARY_GREEN} />
                <Text fontSize="$5" fontWeight="900" color="#111827">
                  Receiver Name *
                </Text>
              </XStack>
              <Input
                placeholder="Enter receiver's full name"
                value={receiverName}
                onChangeText={setReceiverName}
                backgroundColor="#f9fafb"
                borderColor="#e5e7eb"
                borderWidth={1}
                borderRadius="$4"
                fontSize="$5"
                height={52}
                paddingHorizontal="$4"
              />
            </YStack>

            {/* GPS Coordinates */}
            <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" gap="$3">
              <XStack alignItems="center" gap="$2">
                <MapPin size={20} color={PRIMARY_GREEN} />
                <Text fontSize="$5" fontWeight="900" color="#111827">
                  GPS Location
                </Text>
              </XStack>
              {gpsCoords ? (
                <YStack gap="$2">
                  <XStack justifyContent="space-between">
                    <Text fontSize="$3" color="#6b7280" fontWeight="600">Latitude:</Text>
                    <Text fontSize="$4" fontWeight="700" color="#374151">
                      {gpsCoords.latitude.toFixed(6)}
                    </Text>
                  </XStack>
                  <XStack justifyContent="space-between">
                    <Text fontSize="$3" color="#6b7280" fontWeight="600">Longitude:</Text>
                    <Text fontSize="$4" fontWeight="700" color="#374151">
                      {gpsCoords.longitude.toFixed(6)}
                    </Text>
                  </XStack>
                  <Text fontSize="$2" color="#10b981" marginTop="$2">
                    Distance will be automatically calculated from GPS coordinates
                  </Text>
                </YStack>
              ) : (
                <YStack alignItems="center" padding="$4">
                  <Spinner color={PRIMARY_GREEN} />
                  <Text fontSize="$3" color="#6b7280" marginTop="$2">
                    Getting location...
                  </Text>
                </YStack>
              )}
            </YStack>

            {/* Diesel Photo Proof (Optional) */}
            <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" gap="$3">
              <XStack alignItems="center" gap="$2">
                <ImageIcon size={20} color={PRIMARY_GREEN} />
                <Text fontSize="$5" fontWeight="900" color="#111827">
                  Diesel Proof (Optional)
                </Text>
              </XStack>
              <Text fontSize="$3" color="#6b7280" lineHeight={20}>
                Take a photo of fuel gauge or receipt as proof of diesel consumption
              </Text>
              {dieselPhotoUri ? (
                <YStack gap="$3">
                  <RNImage
                    source={{ uri: dieselPhotoUri }}
                    style={{ width: '100%', height: 200, borderRadius: 8 }}
                    resizeMode="cover"
                  />
                  <Button
                    variant="outlined"
                    onPress={takeDieselPhoto}
                    icon={<Camera size={18} />}
                    height={50}
                    borderRadius="$4"
                    pressStyle={{ opacity: 0.8, scale: 0.98 }}
                  >
                    <Text fontWeight="700" fontSize="$4">Retake Diesel Photo</Text>
                  </Button>
                </YStack>
              ) : (
                <Button
                  backgroundColor={PRIMARY_GREEN}
                  onPress={takeDieselPhoto}
                  icon={<Camera size={22} color="white" />}
                  height={56}
                  borderRadius="$4"
                  pressStyle={{ opacity: 0.8, scale: 0.98 }}
                >
                  <Text color="white" fontWeight="700" fontSize="$5">Take Diesel Photo</Text>
                </Button>
              )}
            </YStack>

            {/* Delivery Notes */}
            <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" gap="$3">
              <XStack alignItems="center" gap="$2">
                <FileText size={20} color={PRIMARY_GREEN} />
                <Text fontSize="$5" fontWeight="900" color="#111827">
                  Delivery Notes (Optional)
                </Text>
              </XStack>
              <TextArea
                placeholder="Any additional notes about the delivery..."
                value={deliveryNotes}
                onChangeText={setDeliveryNotes}
                numberOfLines={4}
                backgroundColor="#f9fafb"
                borderColor="#e5e7eb"
                borderWidth={1}
                borderRadius="$4"
                fontSize="$4"
                padding="$3.5"
                minHeight={100}
              />
            </YStack>

            {/* Submit Button */}
            <YStack backgroundColor="white" padding="$4" borderRadius="$4" borderWidth={1} borderColor="#e5e7eb" marginTop="$2">
              <Button
                backgroundColor={PRIMARY_GREEN}
                onPress={handleSubmit}
                disabled={loading}
                icon={loading ? undefined : <CheckCircle size={24} color="white" />}
                height={60}
                borderRadius="$4"
                pressStyle={{ opacity: 0.8, scale: 0.98 }}
              >
                {loading ? (
                  <Spinner color="white" size="large" />
                ) : (
                  <Text color="white" fontWeight="900" fontSize="$6">Complete Delivery</Text>
                )}
              </Button>
            </YStack>
          </YStack>
        </ScrollView>
      )}
    </YStack>
  );
}
