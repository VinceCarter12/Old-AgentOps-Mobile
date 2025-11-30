import { useState, useEffect, useRef } from 'react';
import { ScrollView, TouchableOpacity, Alert, Image as RNImage, Platform, Modal, View } from 'react-native';
import { YStack, XStack, Text, Input, Spinner, TextArea, Button } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Store, DollarSign, Camera, Check, ChevronDown, MapPin, FileText, PenTool, X, WifiOff, Wifi } from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../lib/supabase';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import SignatureCanvas from 'react-native-signature-canvas';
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

const PAYMENT_METHODS = [
  { label: 'Cash', value: 'cash' },
  { label: 'Check', value: 'check' },
  { label: 'Bank Transfer', value: 'bank_transfer' },
  { label: 'GCash', value: 'gcash' },
  { label: 'PayMaya', value: 'paymaya' },
];

interface Transaction {
  id: string;
  total_amount: number;
  amount_paid: number;
  balance: number;
  created_at: string;
}

export default function CollectPaymentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  const [selectedStoreId, setSelectedStoreId] = useState<string>(params.storeId as string || '');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selectedTransactionId, setSelectedTransactionId] = useState<string>('');
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [receiptPhoto, setReceiptPhoto] = useState<string | null>(null);
  const [receiptPhotos, setReceiptPhotos] = useState<string[]>([]);
  const [collectionNotes, setCollectionNotes] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [selectedStoreLocation, setSelectedStoreLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [distanceFromStore, setDistanceFromStore] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [collectorId, setCollectorId] = useState<string | null>(null);
  const [locationPermissionGranted, setLocationPermissionGranted] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const signatureRef = useRef<any>(null);

  useEffect(() => {
    fetchInitialData();

    // Listen for network changes
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsOnline(state.isConnected === true && state.isInternetReachable === true);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    // Auto-select store from route params
    if (params.storeId && !selectedStoreId) {
      setSelectedStoreId(params.storeId as string);
    }
  }, [params.storeId]);

  useEffect(() => {
    if (selectedStoreId) {
      fetchTransactions(selectedStoreId);
      fetchStoreLocation(selectedStoreId);
    }
  }, [selectedStoreId]);

  const requestLocationPermission = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location Permission Required',
          'GPS tracking is required to verify collection location. Please enable location permissions.',
          [{ text: 'OK' }]
        );
        setLocationPermissionGranted(false);
        return false;
      }
      setLocationPermissionGranted(true);
      await getCurrentLocation();
      return true;
    } catch (error) {
      console.error('Error requesting location permission:', error);
      return false;
    }
  };

  const getCurrentLocation = async () => {
    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setCurrentLocation({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });

      // Calculate distance if store is selected
      if (selectedStoreLocation) {
        const distance = calculateDistance(
          location.coords.latitude,
          location.coords.longitude,
          selectedStoreLocation.latitude,
          selectedStoreLocation.longitude
        );
        setDistanceFromStore(distance);
      }
    } catch (error) {
      console.error('Error getting location:', error);
      Alert.alert('GPS Error', 'Unable to get current location. Please ensure GPS is enabled.');
    }
  };

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371000; // Earth's radius in meters
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
        Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in meters
  };

  const fetchInitialData = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setCollectorId(user.id);
    }

    // Request location permission
    await requestLocationPermission();

    setLoading(false);
  };

  const fetchStoreLocation = async (storeId: string) => {
    try {
      const { data: storeData } = await supabase
        .from('stores')
        .select('gps_latitude, gps_longitude')
        .eq('id', storeId)
        .single();

      if (storeData && storeData.gps_latitude && storeData.gps_longitude) {
        setSelectedStoreLocation({
          latitude: storeData.gps_latitude,
          longitude: storeData.gps_longitude,
        });

        // Calculate distance if current location is available
        if (currentLocation) {
          const distance = calculateDistance(
            currentLocation.latitude,
            currentLocation.longitude,
            storeData.gps_latitude,
            storeData.gps_longitude
          );
          setDistanceFromStore(distance);
        }
      }
    } catch (error) {
      console.error('Error fetching store location:', error);
    }
  };

  const fetchTransactions = async (storeId: string) => {
    try {
      // Get all transactions for this store
      const { data: transactionsData } = await supabase
        .from('transactions')
        .select('*')
        .eq('store_id', storeId)
        .order('created_at', { ascending: false });

      if (!transactionsData) {
        setTransactions([]);
        return;
      }

      // Calculate balance for each transaction
      const transactionsWithBalance = await Promise.all(
        transactionsData.map(async (transaction) => {
          const { data: collections } = await supabase
            .from('collection_records')
            .select('amount_paid')
            .eq('transaction_id', transaction.id);

          const totalPaid = collections?.reduce((sum, c) => sum + parseFloat(c.amount_paid.toString()), 0) || 0;
          const balance = parseFloat(transaction.total_amount.toString()) - totalPaid;

          return {
            id: transaction.id,
            total_amount: parseFloat(transaction.total_amount.toString()),
            amount_paid: totalPaid,
            balance: balance,
            created_at: transaction.created_at,
          };
        })
      );

      // Only show transactions with outstanding balance
      const outstandingTransactions = transactionsWithBalance.filter(t => t.balance > 0);
      setTransactions(outstandingTransactions);

      // Auto-select first transaction if only one
      if (outstandingTransactions.length === 1) {
        setSelectedTransactionId(outstandingTransactions[0].id);
      }
    } catch (error) {
      console.error('Error fetching transactions:', error);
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
      // Add to photos array (support multiple photos)
      setReceiptPhotos([...receiptPhotos, result.assets[0].uri]);
      // Keep backward compatibility
      if (!receiptPhoto) {
        setReceiptPhoto(result.assets[0].uri);
      }
    }
  };

  const handleRemovePhoto = (index: number) => {
    const newPhotos = receiptPhotos.filter((_, i) => i !== index);
    setReceiptPhotos(newPhotos);
    // Update receiptPhoto to first photo or null
    setReceiptPhoto(newPhotos.length > 0 ? newPhotos[0] : null);
  };

  const handleSignature = (signature: string) => {
    setSignatureData(signature);
    setShowSignatureModal(false);
  };

  const handleClearSignature = () => {
    setSignatureData(null);
  };

  const uploadReceiptPhoto = async (uri: string): Promise<string | null> => {
    try {
      const fileExt = uri.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      const filePath = `receipts/${fileName}`;

      // For React Native, we need to create a FormData object
      const formData = new FormData();
      formData.append('file', {
        uri: uri,
        type: 'image/jpeg',
        name: fileName,
      } as any);

      // Upload using arraybuffer approach for React Native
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

  const uploadSignature = async (base64Signature: string): Promise<string | null> => {
    try {
      const fileName = `signature-${Date.now()}-${Math.random().toString(36).substring(7)}.png`;
      const filePath = `signatures/${fileName}`;

      // Convert base64 to arraybuffer for React Native
      const base64Data = base64Signature.replace(/^data:image\/\w+;base64,/, '');
      const response = await fetch(`data:image/png;base64,${base64Data}`);
      const blob = await response.arrayBuffer();

      const { error: uploadError } = await supabase.storage
        .from('collection-receipts')
        .upload(filePath, blob, {
          contentType: 'image/png',
        });

      if (uploadError) {
        console.error('Signature upload error:', uploadError);
        return null;
      }

      const { data: urlData } = supabase.storage
        .from('collection-receipts')
        .getPublicUrl(filePath);

      return urlData.publicUrl;
    } catch (error) {
      console.error('Error uploading signature:', error);
      return null;
    }
  };

  const validateForm = (): boolean => {
    if (!selectedTransactionId) {
      Alert.alert('Validation Error', 'Please select a transaction');
      return false;
    }

    const amount = parseFloat(amountPaid);
    if (!amountPaid || isNaN(amount) || amount <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid amount greater than 0');
      return false;
    }

    const selectedTransaction = transactions.find(t => t.id === selectedTransactionId);
    if (selectedTransaction && amount > selectedTransaction.balance) {
      Alert.alert('Validation Error', `Amount cannot exceed outstanding balance of ₱${selectedTransaction.balance.toFixed(2)}`);
      return false;
    }

    if (!paymentMethod) {
      Alert.alert('Validation Error', 'Please select a payment method');
      return false;
    }

    // Make receipt photo mandatory
    if (receiptPhotos.length === 0) {
      Alert.alert('Validation Error', 'At least one receipt photo is required. Please take a photo of the receipt.');
      return false;
    }

    // Validate GPS location
    if (!currentLocation) {
      Alert.alert('GPS Required', 'Unable to get your location. Please ensure GPS is enabled and try again.');
      return false;
    }

    // Require signature and receiver name for amounts >= 5000 pesos
    if (amount >= 5000) {
      if (!receiverName || receiverName.trim().length === 0) {
        Alert.alert('Validation Error', 'Receiver name is required for collections of ₱5,000 or more.');
        return false;
      }
      if (!signatureData) {
        Alert.alert('Validation Error', 'Digital signature is required for collections of ₱5,000 or more.');
        return false;
      }
    }

    // Warn if distance is too far (over 500 meters)
    if (distanceFromStore && distanceFromStore > 500) {
      return new Promise<boolean>((resolve) => {
        Alert.alert(
          'Location Warning',
          `You are ${Math.round(distanceFromStore)}m away from the store. Are you sure you want to proceed?`,
          [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Proceed Anyway', onPress: () => resolve(true) },
          ]
        );
      }) as any;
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
        // Save offline
        await saveOffline();
      } else {
        // Save online (original logic)
        await saveOnline();
      }
    } catch (error: any) {
      console.error('Error submitting collection:', error);
      Alert.alert('Error', error.message || 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  const saveOffline = async () => {
    try {
      // Save collection offline using local file URIs
      const offlineId = await offlineStorage.saveOfflineCollection({
        transaction_id: selectedTransactionId,
        collected_by: collectorId!,
        amount_paid: parseFloat(amountPaid),
        payment_method: paymentMethod,
        receipt_photo_uri: receiptPhotos[0] || '', // Local file URI
        receiver_signature_data: signatureData,
        receiver_name: receiverName || null,
        collection_notes: collectionNotes || null,
        gps_latitude: currentLocation?.latitude || null,
        gps_longitude: currentLocation?.longitude || null,
        distance_from_store_meters: distanceFromStore || null,
        collected_at: new Date().toISOString(),
        captured_at: new Date().toISOString(),
      });

      const distanceText = distanceFromStore ? ` (${Math.round(distanceFromStore)}m from store)` : '';
      Alert.alert(
        'Saved Offline',
        `Payment of ₱${parseFloat(amountPaid).toFixed(2)} saved offline!${distanceText}\n\nIt will be synced automatically when you're back online.`,
        [
          {
            text: 'OK',
            onPress: () => {
              // Reset form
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
      // Upload all receipt photos
      const uploadedPhotoUrls: string[] = [];
      for (const photoUri of receiptPhotos) {
        const url = await uploadReceiptPhoto(photoUri);
        if (url) {
          uploadedPhotoUrls.push(url);
        }
      }

      if (uploadedPhotoUrls.length === 0) {
        Alert.alert('Upload Error', 'Failed to upload receipt photos. Please try again.');
        setSubmitting(false);
        return;
      }

      // Upload signature if provided
      let signatureUrl: string | null = null;
      if (signatureData) {
        signatureUrl = await uploadSignature(signatureData);
      }

      // Create collection record with all new fields
      const { error: insertError } = await supabase
        .from('collection_records')
        .insert({
          transaction_id: selectedTransactionId,
          collected_by: collectorId!,
          amount_paid: parseFloat(amountPaid),
          payment_method: paymentMethod,
          receipt_photo_url: uploadedPhotoUrls[0], // Primary photo
          receiver_signature_url: signatureUrl,
          receiver_name: receiverName || null,
          collection_notes: collectionNotes || null,
          gps_latitude: currentLocation?.latitude || null,
          gps_longitude: currentLocation?.longitude || null,
          distance_from_store_meters: distanceFromStore || null,
          collected_at: new Date().toISOString(),
          captured_at: new Date().toISOString(),
        });

      if (insertError) throw insertError;

      const distanceText = distanceFromStore ? ` (${Math.round(distanceFromStore)}m from store)` : '';
      const signatureText = signatureUrl ? ' with signature' : '';
      Alert.alert(
        'Success',
        `Payment of ₱${parseFloat(amountPaid).toFixed(2)} recorded successfully!${distanceText}${signatureText}`,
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
    setSelectedStoreId('');
    setSelectedTransactionId('');
    setAmountPaid('');
    setPaymentMethod('');
    setReceiptPhoto(null);
    setReceiptPhotos([]);
    setCollectionNotes('');
    setReceiverName('');
    setSignatureData(null);
    setSelectedStoreLocation(null);
    setDistanceFromStore(null);
  };

  const formatCurrency = (amount: number) => {
    return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const getSelectedTransaction = () => {
    return transactions.find(t => t.id === selectedTransactionId);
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
                Collect Payment
              </Text>
              <Text color="#FFFFFF" fontSize="$3" opacity={0.9}>
                {params.storeName || 'Record a new collection'}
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
          {loading ? (
            <YStack padding="$8" alignItems="center">
              <Spinner size="large" color={THEME.primary} />
            </YStack>
          ) : (
            <YStack gap="$4">
              {/* Transaction Selection */}
              {transactions.length > 0 && (
                <YStack
                  backgroundColor={THEME.cardBg}
                  borderRadius="$5"
                  padding="$4"
                  borderWidth={1}
                  borderColor="#E2E8F0"
                  gap="$3"
                >
                  <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                    Select Transaction
                  </Text>
                  {transactions.map((transaction) => (
                    <TouchableOpacity
                      key={transaction.id}
                      onPress={() => {
                        setSelectedTransactionId(transaction.id);
                        setAmountPaid(transaction.balance.toString());
                      }}
                      activeOpacity={0.7}
                    >
                      <YStack
                        backgroundColor={selectedTransactionId === transaction.id ? '#e8f5ed' : THEME.background}
                        borderRadius="$4"
                        padding="$3"
                        borderWidth={2}
                        borderColor={selectedTransactionId === transaction.id ? THEME.primary : '#E2E8F0'}
                      >
                        <XStack justifyContent="space-between" marginBottom="$2">
                          <Text fontSize="$2" color={THEME.textSecondary}>
                            Transaction {new Date(transaction.created_at).toLocaleDateString()}
                          </Text>
                          {selectedTransactionId === transaction.id && (
                            <Check size={18} color={THEME.primary} />
                          )}
                        </XStack>
                        <XStack justifyContent="space-between">
                          <Text fontSize="$3" color={THEME.textSecondary}>
                            Outstanding Balance:
                          </Text>
                          <Text fontSize="$5" fontWeight="800" color={THEME.primary}>
                            {formatCurrency(transaction.balance)}
                          </Text>
                        </XStack>
                      </YStack>
                    </TouchableOpacity>
                  ))}
                </YStack>
              )}

              {/* Amount Input */}
              {selectedTransactionId && (
                <YStack
                  backgroundColor={THEME.cardBg}
                  borderRadius="$5"
                  padding="$4"
                  borderWidth={1}
                  borderColor="#E2E8F0"
                  gap="$3"
                >
                  <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                    Amount Received
                  </Text>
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
                    <DollarSign size={20} color={THEME.primary} />
                    <Input
                      flex={1}
                      fontSize="$5"
                      fontWeight="700"
                      value={amountPaid}
                      onChangeText={setAmountPaid}
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                      borderWidth={0}
                      backgroundColor="transparent"
                      paddingHorizontal={0}
                    />
                  </XStack>
                  {getSelectedTransaction() && (
                    <Text fontSize="$2" color={THEME.textSecondary}>
                      Max: {formatCurrency(getSelectedTransaction()!.balance)}
                    </Text>
                  )}
                </YStack>
              )}

              {/* Payment Method */}
              {selectedTransactionId && (
                <YStack
                  backgroundColor={THEME.cardBg}
                  borderRadius="$5"
                  padding="$4"
                  borderWidth={1}
                  borderColor="#E2E8F0"
                  gap="$3"
                >
                  <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                    Payment Method
                  </Text>
                  <XStack flexWrap="wrap" gap="$2">
                    {PAYMENT_METHODS.map((method) => (
                      <TouchableOpacity
                        key={method.value}
                        onPress={() => setPaymentMethod(method.value)}
                        activeOpacity={0.7}
                      >
                        <YStack
                          backgroundColor={paymentMethod === method.value ? THEME.primary : THEME.background}
                          paddingHorizontal="$4"
                          paddingVertical="$3"
                          borderRadius="$4"
                          borderWidth={2}
                          borderColor={paymentMethod === method.value ? THEME.primary : '#E2E8F0'}
                        >
                          <Text
                            fontSize="$3"
                            fontWeight="700"
                            color={paymentMethod === method.value ? '#FFFFFF' : THEME.textPrimary}
                          >
                            {method.label}
                          </Text>
                        </YStack>
                      </TouchableOpacity>
                    ))}
                  </XStack>
                </YStack>
              )}

              {/* Collection Notes */}
              {selectedTransactionId && (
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
                      Collection Notes (Optional)
                    </Text>
                  </XStack>
                  <TextArea
                    value={collectionNotes}
                    onChangeText={setCollectionNotes}
                    placeholder="Add any notes about this collection (e.g., partial payment, payment terms, etc.)"
                    backgroundColor={THEME.background}
                    borderColor="#E2E8F0"
                    borderRadius="$4"
                    padding="$3"
                    fontSize="$3"
                    minHeight={80}
                    numberOfLines={3}
                  />
                </YStack>
              )}

              {/* GPS Location Indicator */}
              {selectedTransactionId && currentLocation && (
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
                  <YStack
                    backgroundColor={THEME.background}
                    borderRadius="$3"
                    padding="$3"
                  >
                    {distanceFromStore !== null ? (
                      <XStack justifyContent="space-between" alignItems="center">
                        <Text fontSize="$3" color={THEME.textSecondary}>
                          Distance from store:
                        </Text>
                        <Text
                          fontSize="$4"
                          fontWeight="700"
                          color={distanceFromStore > 500 ? '#F59E0B' : THEME.primary}
                        >
                          {Math.round(distanceFromStore)}m
                        </Text>
                      </XStack>
                    ) : (
                      <Text fontSize="$3" color={THEME.textSecondary}>
                        GPS: {currentLocation.latitude.toFixed(6)}, {currentLocation.longitude.toFixed(6)}
                      </Text>
                    )}
                  </YStack>
                  {distanceFromStore !== null && distanceFromStore > 500 && (
                    <Text fontSize="$2" color="#F59E0B">
                      ⚠️ You are far from the store location. Please move closer if possible.
                    </Text>
                  )}
                </YStack>
              )}

              {/* Receiver Name */}
              {selectedTransactionId && parseFloat(amountPaid || '0') >= 5000 && (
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
                      Receiver Name
                    </Text>
                    <YStack
                      backgroundColor="#EF4444"
                      paddingHorizontal="$2"
                      paddingVertical="$1"
                      borderRadius="$2"
                    >
                      <Text fontSize="$1" fontWeight="700" color="#FFFFFF">
                        REQUIRED
                      </Text>
                    </YStack>
                  </XStack>
                  <Input
                    value={receiverName}
                    onChangeText={setReceiverName}
                    placeholder="Enter receiver's full name"
                    backgroundColor={THEME.background}
                    borderColor="#E2E8F0"
                    borderRadius="$4"
                    padding="$3"
                    fontSize="$3"
                  />
                  <Text fontSize="$2" color={THEME.textSecondary}>
                    Required for collections of ₱5,000 or more
                  </Text>
                </YStack>
              )}

              {/* Digital Signature */}
              {selectedTransactionId && parseFloat(amountPaid || '0') >= 5000 && (
                <YStack
                  backgroundColor={THEME.cardBg}
                  borderRadius="$5"
                  padding="$4"
                  borderWidth={1}
                  borderColor="#E2E8F0"
                  gap="$3"
                >
                  <XStack alignItems="center" gap="$2">
                    <PenTool size={20} color={THEME.primary} />
                    <Text fontSize="$4" fontWeight="700" color={THEME.textPrimary}>
                      Digital Signature
                    </Text>
                    <YStack
                      backgroundColor="#EF4444"
                      paddingHorizontal="$2"
                      paddingVertical="$1"
                      borderRadius="$2"
                    >
                      <Text fontSize="$1" fontWeight="700" color="#FFFFFF">
                        REQUIRED
                      </Text>
                    </YStack>
                  </XStack>

                  {signatureData ? (
                    <YStack gap="$3">
                      <RNImage
                        source={{ uri: signatureData }}
                        style={{
                          width: '100%',
                          height: 150,
                          borderRadius: 12,
                          backgroundColor: '#FFFFFF',
                        }}
                        resizeMode="contain"
                      />
                      <TouchableOpacity onPress={handleClearSignature} activeOpacity={0.7}>
                        <Text fontSize="$3" fontWeight="600" color={THEME.primary} textAlign="center">
                          Clear Signature
                        </Text>
                      </TouchableOpacity>
                    </YStack>
                  ) : (
                    <TouchableOpacity onPress={() => setShowSignatureModal(true)} activeOpacity={0.7}>
                      <YStack
                        backgroundColor={THEME.background}
                        borderRadius="$4"
                        padding="$5"
                        borderWidth={2}
                        borderColor="#E2E8F0"
                        borderStyle="dashed"
                        alignItems="center"
                        gap="$2"
                      >
                        <PenTool size={40} color={THEME.primary} />
                        <Text fontSize="$4" fontWeight="600" color={THEME.primary}>
                          Capture Signature
                        </Text>
                        <Text fontSize="$2" color={THEME.textSecondary}>
                          Tap to get receiver's signature
                        </Text>
                      </YStack>
                    </TouchableOpacity>
                  )}
                  <Text fontSize="$2" color={THEME.textSecondary}>
                    Required for collections of ₱5,000 or more
                  </Text>
                </YStack>
              )}

              {/* Receipt Photos (Multiple) */}
              {selectedTransactionId && (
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
                      Receipt Photos
                    </Text>
                    <YStack
                      backgroundColor="#EF4444"
                      paddingHorizontal="$2"
                      paddingVertical="$1"
                      borderRadius="$2"
                    >
                      <Text fontSize="$1" fontWeight="700" color="#FFFFFF">
                        REQUIRED
                      </Text>
                    </YStack>
                  </XStack>

                  {receiptPhotos.length > 0 && (
                    <YStack gap="$3">
                      {receiptPhotos.map((photo, index) => (
                        <YStack key={index} gap="$2">
                          <XStack justifyContent="space-between" alignItems="center">
                            <Text fontSize="$2" color={THEME.textSecondary}>
                              Photo {index + 1}
                            </Text>
                            <TouchableOpacity onPress={() => handleRemovePhoto(index)} activeOpacity={0.7}>
                              <XStack alignItems="center" gap="$1">
                                <X size={16} color="#EF4444" />
                                <Text fontSize="$2" fontWeight="600" color="#EF4444">
                                  Remove
                                </Text>
                              </XStack>
                            </TouchableOpacity>
                          </XStack>
                          <RNImage
                            source={{ uri: photo }}
                            style={{
                              width: '100%',
                              height: 200,
                              borderRadius: 12,
                            }}
                            resizeMode="cover"
                          />
                        </YStack>
                      ))}
                    </YStack>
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
                        {receiptPhotos.length > 0 ? 'Add Another Photo' : 'Take Photo'}
                      </Text>
                      <Text fontSize="$2" color={THEME.textSecondary}>
                        {receiptPhotos.length > 0
                          ? 'Add front/back of check, transfer proof, etc.'
                          : 'Tap to capture receipt'}
                      </Text>
                    </YStack>
                  </TouchableOpacity>
                </YStack>
              )}

              {/* Submit Button */}
              {selectedTransactionId && (
                <TouchableOpacity
                  onPress={handleSubmit}
                  disabled={submitting}
                  activeOpacity={0.8}
                >
                  <YStack
                    backgroundColor={submitting ? '#94A3B8' : THEME.primary}
                    borderRadius="$5"
                    padding="$4"
                    alignItems="center"
                  >
                    <Text fontSize="$5" fontWeight="800" color="#FFFFFF">
                      {submitting ? 'Recording Payment...' : 'Record Payment'}
                    </Text>
                  </YStack>
                </TouchableOpacity>
              )}
            </YStack>
          )}
        </ScrollView>

        {/* Signature Capture Modal */}
        <Modal
          visible={showSignatureModal}
          animationType="slide"
          transparent={false}
          onRequestClose={() => setShowSignatureModal(false)}
        >
          <View style={{ flex: 1, backgroundColor: THEME.background }}>
            <YStack flex={1}>
              {/* Header */}
              <LinearGradient
                colors={[THEME.gradientStart, THEME.gradientMiddle, THEME.gradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ paddingTop: insets.top + 16, paddingBottom: 16, paddingHorizontal: 20 }}
              >
                <XStack justifyContent="space-between" alignItems="center">
                  <Text color="#FFFFFF" fontSize="$7" fontWeight="800">
                    Capture Signature
                  </Text>
                  <TouchableOpacity onPress={() => setShowSignatureModal(false)}>
                    <YStack
                      width={36}
                      height={36}
                      borderRadius={18}
                      backgroundColor="rgba(255, 255, 255, 0.15)"
                      justifyContent="center"
                      alignItems="center"
                    >
                      <X size={20} color="#FFFFFF" />
                    </YStack>
                  </TouchableOpacity>
                </XStack>
              </LinearGradient>

              {/* Signature Pad */}
              <YStack flex={1} padding="$4" gap="$3">
                <Text fontSize="$3" color={THEME.textSecondary} textAlign="center">
                  Ask the receiver to sign below
                </Text>
                <View
                  style={{
                    flex: 1,
                    borderWidth: 2,
                    borderColor: '#E2E8F0',
                    borderRadius: 12,
                    overflow: 'hidden',
                  }}
                >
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
                      body,html {
                        width: 100%;
                        height: 100%;
                      }
                    `}
                  />
                </View>

                {/* Action Buttons */}
                <XStack gap="$3">
                  <TouchableOpacity
                    onPress={() => signatureRef.current?.clearSignature()}
                    style={{ flex: 1 }}
                    activeOpacity={0.7}
                  >
                    <YStack
                      backgroundColor={THEME.background}
                      borderWidth={2}
                      borderColor={THEME.primary}
                      borderRadius="$4"
                      padding="$3"
                      alignItems="center"
                    >
                      <Text fontSize="$4" fontWeight="700" color={THEME.primary}>
                        Clear
                      </Text>
                    </YStack>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => signatureRef.current?.readSignature()}
                    style={{ flex: 1 }}
                    activeOpacity={0.7}
                  >
                    <YStack
                      backgroundColor={THEME.primary}
                      borderRadius="$4"
                      padding="$3"
                      alignItems="center"
                    >
                      <Text fontSize="$4" fontWeight="700" color="#FFFFFF">
                        Save Signature
                      </Text>
                    </YStack>
                  </TouchableOpacity>
                </XStack>
              </YStack>
            </YStack>
          </View>
        </Modal>

      </YStack>
    </>
  );
}
