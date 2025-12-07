import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, Alert, Image as RNImage } from 'react-native';
import { YStack, XStack, Text, Button, Spinner, Input } from 'tamagui';
import {
  ArrowLeft,
  Fuel,
  DollarSign,
  Camera,
  MapPin,
  FileText,
  Truck
} from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import * as ImagePicker from 'expo-image-picker';

const PRIMARY_GREEN = '#2b805c';

export default function DieselRefuelScreen() {
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState('');
  const [litersAdded, setLitersAdded] = useState('');
  const [costPerLiter, setCostPerLiter] = useState('');
  const [odometerReading, setOdometerReading] = useState('');
  const [gasStationName, setGasStationName] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptPhoto, setReceiptPhoto] = useState<string | null>(null);

  useEffect(() => {
    fetchVehicles();
    requestCameraPermission();
  }, []);

  const requestCameraPermission = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Camera Permission Required',
        'Please grant camera permission to take receipt photos'
      );
    }
  };

  const fetchVehicles = async () => {
    try {
      const { data, error } = await supabase
        .from('vehicles')
        .select('*')
        .eq('status', 'ACTIVE')
        .order('plate_number');

      if (error) throw error;
      setVehicles(data || []);
    } catch (error: any) {
      console.error('Error fetching vehicles:', error);
      Alert.alert('Error', 'Failed to load vehicles');
    }
  };

  const takeReceiptPhoto = async () => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setReceiptPhoto(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Error', 'Failed to take photo');
    }
  };

  const validateForm = () => {
    if (!selectedVehicle) {
      Alert.alert('Error', 'Please select a vehicle');
      return false;
    }
    if (!litersAdded.trim() || isNaN(parseFloat(litersAdded)) || parseFloat(litersAdded) <= 0) {
      Alert.alert('Error', 'Please enter valid liters added');
      return false;
    }
    if (!costPerLiter.trim() || isNaN(parseFloat(costPerLiter)) || parseFloat(costPerLiter) <= 0) {
      Alert.alert('Error', 'Please enter valid cost per liter');
      return false;
    }
    return true;
  };

  const uploadReceipt = async (uri: string) => {
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      const arrayBuffer = await new Response(blob).arrayBuffer();

      const timestamp = Date.now();
      const path = `refuel-receipts/${timestamp}.jpg`;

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
    if (!validateForm()) return;

    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        throw new Error('User not authenticated');
      }

      let receiptUrl = null;
      if (receiptPhoto) {
        receiptUrl = await uploadReceipt(receiptPhoto);
      }

      const liters = parseFloat(litersAdded);
      const costPer = parseFloat(costPerLiter);
      const odometer = odometerReading.trim() ? parseFloat(odometerReading) : null;

      const { error } = await supabase
        .from('diesel_refueling')
        .insert({
          vehicle_id: selectedVehicle,
          driver_id: user.id,
          liters_added: liters,
          cost_per_liter: costPer,
          odometer_reading: odometer,
          receipt_photo_url: receiptUrl,
          gas_station_name: gasStationName.trim() || null,
          notes: notes.trim() || null,
        });

      if (error) throw error;

      Alert.alert(
        'Success',
        `Refueling logged successfully!\nTotal: ₱${(liters * costPer).toFixed(2)}`,
        [
          {
            text: 'OK',
            onPress: () => router.back(),
          },
        ]
      );
    } catch (error: any) {
      console.error('Error logging refuel:', error);
      Alert.alert('Error', error.message || 'Failed to log refueling');
    } finally {
      setLoading(false);
    }
  };

  const totalCost = litersAdded && costPerLiter
    ? (parseFloat(litersAdded) * parseFloat(costPerLiter)).toFixed(2)
    : '0.00';

  return (
    <YStack flex={1} backgroundColor="#f9fafb">
      {/* Header */}
      <LinearGradient
        colors={['#1e5c44', '#2b805c']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          paddingTop: 48,
          paddingBottom: 24,
          paddingHorizontal: 20,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.1,
          shadowRadius: 6,
          elevation: 8,
        }}
      >
        <XStack alignItems="center" gap={12}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              backgroundColor: 'rgba(255,255,255,0.25)',
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.3)',
            }}
            activeOpacity={0.7}
          >
            <ArrowLeft size={24} color="white" />
          </TouchableOpacity>
          <YStack flex={1}>
            <Text fontSize={26} fontWeight="900" color="white" letterSpacing={-0.5}>
              Log Diesel Refueling
            </Text>
            <Text fontSize={15} color="rgba(255,255,255,0.95)" fontWeight="500">
              Track fuel expenses and receipts
            </Text>
          </YStack>
        </XStack>
      </LinearGradient>

      <ScrollView flex={1}>
        <YStack padding="$4" gap="$4" paddingBottom="$32">
          {/* Vehicle Selection */}
          <YStack
            backgroundColor="white"
            padding={20}
            borderRadius={18}
            borderWidth={0}
            gap="$3"
            style={{
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.1,
              shadowRadius: 8,
              elevation: 5,
            }}
          >
            <XStack alignItems="center" gap="$2">
              <Truck size={20} color={PRIMARY_GREEN} />
              <Text fontSize="$5" fontWeight="900" color="#111827">
                Select Vehicle *
              </Text>
            </XStack>
            <YStack gap="$2">
              {vehicles.map((vehicle) => (
                <TouchableOpacity
                  key={vehicle.id}
                  onPress={() => setSelectedVehicle(vehicle.id)}
                  style={{
                    backgroundColor: selectedVehicle === vehicle.id ? '#ecfdf5' : '#f9fafb',
                    borderWidth: 2,
                    borderColor: selectedVehicle === vehicle.id ? PRIMARY_GREEN : '#e5e7eb',
                    borderRadius: 12,
                    padding: 16,
                  }}
                  activeOpacity={0.7}
                >
                  <Text fontSize="$5" fontWeight="700" color="#111827">
                    {vehicle.plate_number}
                  </Text>
                  <Text fontSize="$3" color="#6b7280">
                    Capacity: {vehicle.truck_capacity} m³
                  </Text>
                </TouchableOpacity>
              ))}
            </YStack>
          </YStack>

          {/* Liters Added */}
          <YStack
            backgroundColor="white"
            padding={20}
            borderRadius={18}
            borderWidth={0}
            gap="$3"
            style={{
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.1,
              shadowRadius: 8,
              elevation: 5,
            }}
          >
            <XStack alignItems="center" gap="$2">
              <Fuel size={20} color={PRIMARY_GREEN} />
              <Text fontSize="$5" fontWeight="900" color="#111827">
                Liters Added *
              </Text>
            </XStack>
            <Input
              placeholder="Enter liters added"
              value={litersAdded}
              onChangeText={setLitersAdded}
              keyboardType="decimal-pad"
              backgroundColor="#f9fafb"
              borderColor="#e5e7eb"
              borderWidth={1}
              borderRadius="$4"
              fontSize="$5"
              height={52}
              paddingHorizontal="$4"
            />
          </YStack>

          {/* Cost Per Liter */}
          <YStack
            backgroundColor="white"
            padding={20}
            borderRadius={18}
            borderWidth={0}
            gap="$3"
            style={{
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.1,
              shadowRadius: 8,
              elevation: 5,
            }}
          >
            <XStack alignItems="center" gap="$2">
              <DollarSign size={20} color={PRIMARY_GREEN} />
              <Text fontSize="$5" fontWeight="900" color="#111827">
                Cost Per Liter (₱) *
              </Text>
            </XStack>
            <Input
              placeholder="Enter price per liter"
              value={costPerLiter}
              onChangeText={setCostPerLiter}
              keyboardType="decimal-pad"
              backgroundColor="#f9fafb"
              borderColor="#e5e7eb"
              borderWidth={1}
              borderRadius="$4"
              fontSize="$5"
              height={52}
              paddingHorizontal="$4"
            />
          </YStack>

          {/* Total Cost Display */}
          {parseFloat(totalCost) > 0 && (
            <YStack
              backgroundColor="#ecfdf5"
              padding={20}
              borderRadius={18}
              borderWidth={2}
              borderColor={PRIMARY_GREEN}
              style={{
                shadowColor: PRIMARY_GREEN,
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.2,
                shadowRadius: 6,
                elevation: 4,
              }}
            >
              <Text fontSize="$3" color="#6b7280" fontWeight="600">
                Total Cost
              </Text>
              <Text fontSize="$8" fontWeight="900" color={PRIMARY_GREEN}>
                ₱{totalCost}
              </Text>
            </YStack>
          )}

          {/* Odometer Reading */}
          <YStack
            backgroundColor="white"
            padding={20}
            borderRadius={18}
            borderWidth={0}
            gap="$3"
            style={{
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.1,
              shadowRadius: 8,
              elevation: 5,
            }}
          >
            <XStack alignItems="center" gap="$2">
              <MapPin size={20} color={PRIMARY_GREEN} />
              <Text fontSize="$5" fontWeight="900" color="#111827">
                Odometer Reading (Optional)
              </Text>
            </XStack>
            <Input
              placeholder="Enter current odometer reading"
              value={odometerReading}
              onChangeText={setOdometerReading}
              keyboardType="numeric"
              backgroundColor="#f9fafb"
              borderColor="#e5e7eb"
              borderWidth={1}
              borderRadius="$4"
              fontSize="$5"
              height={52}
              paddingHorizontal="$4"
            />
          </YStack>

          {/* Gas Station */}
          <YStack
            backgroundColor="white"
            padding={20}
            borderRadius={18}
            borderWidth={0}
            gap="$3"
            style={{
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.1,
              shadowRadius: 8,
              elevation: 5,
            }}
          >
            <XStack alignItems="center" gap="$2">
              <MapPin size={20} color={PRIMARY_GREEN} />
              <Text fontSize="$5" fontWeight="900" color="#111827">
                Gas Station Name (Optional)
              </Text>
            </XStack>
            <Input
              placeholder="e.g., Petron, Shell, Caltex"
              value={gasStationName}
              onChangeText={setGasStationName}
              backgroundColor="#f9fafb"
              borderColor="#e5e7eb"
              borderWidth={1}
              borderRadius="$4"
              fontSize="$5"
              height={52}
              paddingHorizontal="$4"
            />
          </YStack>

          {/* Receipt Photo */}
          <YStack
            backgroundColor="white"
            padding={20}
            borderRadius={18}
            borderWidth={0}
            gap="$3"
            style={{
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.1,
              shadowRadius: 8,
              elevation: 5,
            }}
          >
            <XStack alignItems="center" gap="$2">
              <Camera size={20} color={PRIMARY_GREEN} />
              <Text fontSize="$5" fontWeight="900" color="#111827">
                Receipt Photo (Optional)
              </Text>
            </XStack>
            {receiptPhoto ? (
              <YStack gap="$3">
                <RNImage
                  source={{ uri: receiptPhoto }}
                  style={{ width: '100%', height: 200, borderRadius: 8 }}
                  resizeMode="cover"
                />
                <Button
                  variant="outlined"
                  onPress={takeReceiptPhoto}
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
                onPress={takeReceiptPhoto}
                icon={<Camera size={22} color="white" />}
                height={56}
                borderRadius="$4"
                pressStyle={{ opacity: 0.8, scale: 0.98 }}
              >
                <Text color="white" fontWeight="700" fontSize="$5">Take Receipt Photo</Text>
              </Button>
            )}
          </YStack>

          {/* Notes */}
          <YStack
            backgroundColor="white"
            padding={20}
            borderRadius={18}
            borderWidth={0}
            gap="$3"
            style={{
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.1,
              shadowRadius: 8,
              elevation: 5,
            }}
          >
            <XStack alignItems="center" gap="$2">
              <FileText size={20} color={PRIMARY_GREEN} />
              <Text fontSize="$5" fontWeight="900" color="#111827">
                Notes (Optional)
              </Text>
            </XStack>
            <Input
              placeholder="Any additional notes..."
              value={notes}
              onChangeText={setNotes}
              backgroundColor="#f9fafb"
              borderColor="#e5e7eb"
              borderWidth={1}
              borderRadius="$4"
              fontSize="$5"
              height={52}
              paddingHorizontal="$4"
            />
          </YStack>
        </YStack>
      </ScrollView>

      {/* Submit Button */}
      <YStack
        position="absolute"
        bottom={0}
        left={0}
        right={0}
        padding={16}
        backgroundColor="white"
        borderTopWidth={1}
        borderTopColor="#e5e7eb"
        style={{
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.05,
          shadowRadius: 4,
          elevation: 8,
        }}
      >
        <Button
          backgroundColor={PRIMARY_GREEN}
          onPress={handleSubmit}
          disabled={loading}
          height={58}
          borderRadius={16}
          pressStyle={{ opacity: 0.8, scale: 0.98 }}
          style={{
            shadowColor: PRIMARY_GREEN,
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.3,
            shadowRadius: 6,
            elevation: 5,
          }}
        >
          {loading ? (
            <Spinner color="white" />
          ) : (
            <Text color="white" fontWeight="800" fontSize={17} letterSpacing={-0.3}>
              Log Refueling
            </Text>
          )}
        </Button>
      </YStack>
    </YStack>
  );
}
