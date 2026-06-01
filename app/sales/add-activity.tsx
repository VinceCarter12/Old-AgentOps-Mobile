import { useState, useEffect, useRef } from 'react';
import {
  ScrollView,
  Alert,
  Image,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  View,
  Modal,
} from 'react-native';
import { Text, YStack, XStack, Spinner } from 'tamagui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  Camera,
  Clock,
  Store,
  FileText,
  Calendar,
  X,
  Check,
} from '@tamagui/lucide-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import DateTimePicker from '@react-native-community/datetimepicker';

export default function AddActivityScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();

  const activityType = params.activityType as string;

  // Form fields
  const [selectedStore, setSelectedStore] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [stores, setStores] = useState<any[]>([]);
  const [activityDate, setActivityDate] = useState(new Date());
  const [startTime, setStartTime] = useState(new Date());
  const [endTime, setEndTime] = useState(new Date());
  const [notes, setNotes] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);

  // UI State
  const [loading, setLoading] = useState(false);
  const isSubmittingRef = useRef(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showStartTimePicker, setShowStartTimePicker] = useState(false);
  const [showEndTimePicker, setShowEndTimePicker] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [showStoreModal, setShowStoreModal] = useState(false);

  // Temporary values for pickers (before confirming)
  const [tempDate, setTempDate] = useState(new Date());
  const [tempStartTime, setTempStartTime] = useState(new Date());
  const [tempEndTime, setTempEndTime] = useState(new Date());

  useEffect(() => {
    fetchStores();
  }, []);

  const fetchStores = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('store_assignments')
        .select(`
          store_id,
          store:stores (
            id,
            store_name,
            address,
            city
          )
        `)
        .eq('sales_agent_id', user.id)
        .eq('status', 'ACTIVE');

      if (error) throw error;

      const storesList = (data || [])
        .filter((item) => item.store)
        .map((item) => item.store);

      setStores(storesList);
    } catch (error: any) {
      console.error('Error fetching stores:', error);
    }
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
        quality: 0.7,
      });

      if (!result.canceled && result.assets[0]) {
        const uri = result.assets[0].uri;
        setPhoto(uri);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Camera Error', 'Failed to take photo.');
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

      const fileName = `activity_${Date.now()}.jpg`;
      const filePath = `${fileName}`;

      const { error } = await supabase.storage
        .from('activity-proofs')
        .upload(filePath, arrayBuffer, {
          contentType: 'image/jpeg',
          upsert: false,
        });

      if (error) throw error;

      const { data: urlData } = supabase.storage
        .from('activity-proofs')
        .getPublicUrl(filePath);

      return urlData.publicUrl;
    } catch (error) {
      console.error('Error uploading photo:', error);
      throw error;
    }
  };

  const handleSubmit = async () => {
    // Validation
    if (!photo) {
      Alert.alert('Photo Required', 'Please take a photo proof of this activity');
      return;
    }

    if (startTime >= endTime) {
      Alert.alert('Invalid Time', 'End time must be after start time');
      return;
    }

    if (!notes.trim()) {
      Alert.alert('Notes Required', 'Please add some notes about this activity');
      return;
    }

    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Upload photo
      const photoUrl = await uploadPhoto(photo);

      // Format times as HH:MM:SS
      const formatTime = (date: Date) => {
        return date.toTimeString().split(' ')[0];
      };

      const { error } = await supabase.from('sales_activities').insert({
        activity_type: activityType,
        sales_agent_id: user.id,
        store_id: selectedStore?.id || null,
        store_name: selectedStore?.store_name || null,
        activity_date: activityDate.toISOString().split('T')[0],
        start_time: formatTime(startTime),
        end_time: formatTime(endTime),
        notes,
        proof_photo_url: photoUrl,
        status: 'PENDING',
      });

      if (error) throw error;

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      Alert.alert(
        'Activity Logged',
        'Your activity has been submitted successfully!',
        [{ text: 'OK', onPress: () => router.back() }]
      );
    } catch (error: any) {
      console.error('Error submitting activity:', error);
      Alert.alert('Error', error.message || 'Failed to submit activity');
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ flex: 1 }}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: '#f8fafc' }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <YStack flex={1}>
          {/* Header */}
          <YStack
            backgroundColor="#2b805c"
            paddingHorizontal="$5"
            paddingBottom="$5"
            style={{ paddingTop: insets.top + 16 }}
          >
            <XStack alignItems="center" gap="$4">
              <TouchableOpacity
                onPress={() => router.back()}
                style={styles.backButton}
                activeOpacity={0.7}
              >
                <ArrowLeft size={22} color="white" />
              </TouchableOpacity>
              <YStack flex={1}>
                <Text fontSize={24} fontWeight="700" color="white">
                  Log Activity
                </Text>
                <Text fontSize={15} color="white" opacity={0.85} marginTop="$1">
                  {activityType}
                </Text>
              </YStack>
            </XStack>
          </YStack>

          <YStack padding="$4" gap="$4">
            {/* Date Selection */}
            <YStack
              backgroundColor="white"
              padding="$5"
              borderRadius="$5"
              borderWidth={1}
              borderColor="#e2e8f0"
              gap="$3"
            >
              <XStack alignItems="center" gap="$3">
                <View style={{ backgroundColor: '#ecfdf5', padding: 10, borderRadius: 12 }}>
                  <Calendar size={22} color="#2b805c" />
                </View>
                <Text fontSize={18} fontWeight="700" color="#1e293b">
                  Date
                </Text>
              </XStack>

              <TouchableOpacity
                onPress={() => {
                  setTempDate(activityDate);
                  setShowDatePicker(true);
                }}
                style={styles.timeInput}
              >
                <Text fontSize={16} color="#1e293b">
                  {activityDate.toLocaleDateString('en-US', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </Text>
              </TouchableOpacity>
            </YStack>

            {/* Time Selection */}
            <YStack
              backgroundColor="white"
              padding="$5"
              borderRadius="$5"
              borderWidth={1}
              borderColor="#e2e8f0"
              gap="$4"
            >
              <XStack alignItems="center" gap="$3">
                <View style={{ backgroundColor: '#ecfdf5', padding: 10, borderRadius: 12 }}>
                  <Clock size={22} color="#2b805c" />
                </View>
                <Text fontSize={18} fontWeight="700" color="#1e293b">
                  Time Duration
                </Text>
              </XStack>

              <YStack gap="$3">
                <YStack gap="$2">
                  <Text fontSize={14} fontWeight="600" color="#475569">
                    Start Time <Text color="#ef4444">*</Text>
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setTempStartTime(startTime);
                      setShowStartTimePicker(true);
                    }}
                    style={styles.timeInput}
                  >
                    <Text fontSize={16} color="#1e293b">
                      {formatTime(startTime)}
                    </Text>
                  </TouchableOpacity>
                </YStack>

                <YStack gap="$2">
                  <Text fontSize={14} fontWeight="600" color="#475569">
                    End Time <Text color="#ef4444">*</Text>
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setTempEndTime(endTime);
                      setShowEndTimePicker(true);
                    }}
                    style={styles.timeInput}
                  >
                    <Text fontSize={16} color="#1e293b">
                      {formatTime(endTime)}
                    </Text>
                  </TouchableOpacity>
                </YStack>

                {/* Duration Display */}
                {startTime < endTime && (
                  <View style={styles.durationBadge}>
                    <Text fontSize={14} fontWeight="600" color="#166534">
                      Duration:{' '}
                      {Math.round((endTime.getTime() - startTime.getTime()) / 60000)} minutes
                    </Text>
                  </View>
                )}
              </YStack>
            </YStack>

            {/* Store Selection (Optional) */}
            <YStack
              backgroundColor="white"
              padding="$5"
              borderRadius="$5"
              borderWidth={1}
              borderColor="#e2e8f0"
              gap="$3"
            >
              <XStack alignItems="center" gap="$3">
                <View style={{ backgroundColor: '#ecfdf5', padding: 10, borderRadius: 12 }}>
                  <Store size={22} color="#2b805c" />
                </View>
                <Text fontSize={18} fontWeight="700" color="#1e293b">
                  Store (Optional)
                </Text>
              </XStack>

              {selectedStore ? (
                <View style={styles.selectedStore}>
                  <YStack flex={1}>
                    <Text fontSize={15} fontWeight="600" color="#1e293b">
                      {selectedStore.store_name}
                    </Text>
                    <Text fontSize={13} color="#64748b" marginTop="$1">
                      {selectedStore.city}
                    </Text>
                  </YStack>
                  <TouchableOpacity
                    onPress={() => setSelectedStore(null)}
                    style={styles.removeButton}
                  >
                    <Text fontSize={13} fontWeight="600" color="#ef4444">
                      Remove
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => setShowStoreModal(true)}
                  style={styles.selectButton}
                >
                  <Text fontSize={15} fontWeight="600" color="#2b805c">
                    Select Store
                  </Text>
                </TouchableOpacity>
              )}
            </YStack>

            {/* Notes */}
            <YStack
              backgroundColor="white"
              padding="$5"
              borderRadius="$5"
              borderWidth={1}
              borderColor="#e2e8f0"
              gap="$3"
            >
              <XStack alignItems="center" gap="$3">
                <View style={{ backgroundColor: '#ecfdf5', padding: 10, borderRadius: 12 }}>
                  <FileText size={22} color="#2b805c" />
                </View>
                <Text fontSize={18} fontWeight="700" color="#1e293b">
                  Notes <Text color="#ef4444">*</Text>
                </Text>
              </XStack>

              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Describe what you did in this activity..."
                placeholderTextColor="#94a3b8"
                value={notes}
                onChangeText={setNotes}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
              />
            </YStack>

            {/* Photo Proof */}
            <YStack
              backgroundColor="white"
              padding="$5"
              borderRadius="$5"
              borderWidth={1}
              borderColor="#e2e8f0"
              gap="$3"
            >
              <XStack alignItems="center" gap="$3" justifyContent="space-between">
                <XStack alignItems="center" gap="$3">
                  <View style={{ backgroundColor: '#ecfdf5', padding: 10, borderRadius: 12 }}>
                    <Camera size={22} color="#2b805c" />
                  </View>
                  <Text fontSize={18} fontWeight="700" color="#1e293b">
                    Photo Proof <Text color="#ef4444">*</Text>
                  </Text>
                </XStack>
                <View style={styles.requiredBadge}>
                  <Text fontSize={12} fontWeight="600" color="#ef4444">
                    Required
                  </Text>
                </View>
              </XStack>

              {photo ? (
                <YStack gap="$3">
                  <Image source={{ uri: photo }} style={styles.photoPreview} />
                  <TouchableOpacity
                    style={styles.retakeButton}
                    onPress={handleTakePhoto}
                    activeOpacity={0.8}
                  >
                    <Camera size={20} color="white" />
                    <Text style={styles.buttonText}>Retake Photo</Text>
                  </TouchableOpacity>
                </YStack>
              ) : (
                <TouchableOpacity
                  style={styles.cameraButton}
                  onPress={handleTakePhoto}
                  activeOpacity={0.8}
                >
                  <Camera size={28} color="white" />
                  <Text style={styles.buttonText}>Take Screenshot/Photo</Text>
                </TouchableOpacity>
              )}
            </YStack>

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.submitButton, loading && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading && <Spinner color="white" size="small" />}
              <Text style={styles.submitButtonText}>
                {loading ? 'Submitting...' : 'Submit Activity'}
              </Text>
            </TouchableOpacity>

            {/* Bottom spacing */}
            <YStack height={20} />
          </YStack>
        </YStack>
      </ScrollView>

      {/* Date Picker Modal */}
      <Modal
        visible={showDatePicker}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowDatePicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <YStack gap="$4">
              {/* Modal Header */}
              <XStack justifyContent="space-between" alignItems="center" paddingBottom="$3" borderBottomWidth={1} borderBottomColor="#e2e8f0">
                <Text fontSize={20} fontWeight="700" color="#1e293b">
                  Select Date
                </Text>
                <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                  <X size={24} color="#64748b" />
                </TouchableOpacity>
              </XStack>

              {/* Date Picker */}
              <View style={styles.pickerContainer}>
                <DateTimePicker
                  value={tempDate}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(event, date) => {
                    if (date) setTempDate(date);
                    if (Platform.OS === 'android') {
                      setShowDatePicker(false);
                      if (date) setActivityDate(date);
                    }
                  }}
                  maximumDate={new Date()}
                  style={{ height: 200 }}
                />
              </View>

              {/* Action Buttons (iOS only, Android auto-closes) */}
              {Platform.OS === 'ios' && (
                <XStack gap="$3">
                  <TouchableOpacity
                    style={[styles.modalButton, styles.cancelButton]}
                    onPress={() => setShowDatePicker(false)}
                  >
                    <Text fontSize={16} fontWeight="600" color="#64748b">
                      Cancel
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalButton, styles.confirmButton]}
                    onPress={() => {
                      setActivityDate(tempDate);
                      setShowDatePicker(false);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    }}
                  >
                    <Check size={20} color="white" />
                    <Text fontSize={16} fontWeight="600" color="white">
                      Confirm
                    </Text>
                  </TouchableOpacity>
                </XStack>
              )}
            </YStack>
          </View>
        </View>
      </Modal>

      {/* Start Time Picker Modal */}
      <Modal
        visible={showStartTimePicker}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowStartTimePicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <YStack gap="$4">
              {/* Modal Header */}
              <XStack justifyContent="space-between" alignItems="center" paddingBottom="$3" borderBottomWidth={1} borderBottomColor="#e2e8f0">
                <Text fontSize={20} fontWeight="700" color="#1e293b">
                  Select Start Time
                </Text>
                <TouchableOpacity onPress={() => setShowStartTimePicker(false)}>
                  <X size={24} color="#64748b" />
                </TouchableOpacity>
              </XStack>

              {/* Time Picker */}
              <View style={styles.pickerContainer}>
                <DateTimePicker
                  value={tempStartTime}
                  mode="time"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(event, date) => {
                    if (date) setTempStartTime(date);
                    if (Platform.OS === 'android') {
                      setShowStartTimePicker(false);
                      if (date) setStartTime(date);
                    }
                  }}
                  style={{ height: 200 }}
                />
              </View>

              {/* Action Buttons (iOS only) */}
              {Platform.OS === 'ios' && (
                <XStack gap="$3">
                  <TouchableOpacity
                    style={[styles.modalButton, styles.cancelButton]}
                    onPress={() => setShowStartTimePicker(false)}
                  >
                    <Text fontSize={16} fontWeight="600" color="#64748b">
                      Cancel
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalButton, styles.confirmButton]}
                    onPress={() => {
                      setStartTime(tempStartTime);
                      setShowStartTimePicker(false);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    }}
                  >
                    <Check size={20} color="white" />
                    <Text fontSize={16} fontWeight="600" color="white">
                      Confirm
                    </Text>
                  </TouchableOpacity>
                </XStack>
              )}
            </YStack>
          </View>
        </View>
      </Modal>

      {/* End Time Picker Modal */}
      <Modal
        visible={showEndTimePicker}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowEndTimePicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <YStack gap="$4">
              {/* Modal Header */}
              <XStack justifyContent="space-between" alignItems="center" paddingBottom="$3" borderBottomWidth={1} borderBottomColor="#e2e8f0">
                <Text fontSize={20} fontWeight="700" color="#1e293b">
                  Select End Time
                </Text>
                <TouchableOpacity onPress={() => setShowEndTimePicker(false)}>
                  <X size={24} color="#64748b" />
                </TouchableOpacity>
              </XStack>

              {/* Time Picker */}
              <View style={styles.pickerContainer}>
                <DateTimePicker
                  value={tempEndTime}
                  mode="time"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(event, date) => {
                    if (date) setTempEndTime(date);
                    if (Platform.OS === 'android') {
                      setShowEndTimePicker(false);
                      if (date) setEndTime(date);
                    }
                  }}
                  style={{ height: 200 }}
                />
              </View>

              {/* Action Buttons (iOS only) */}
              {Platform.OS === 'ios' && (
                <XStack gap="$3">
                  <TouchableOpacity
                    style={[styles.modalButton, styles.cancelButton]}
                    onPress={() => setShowEndTimePicker(false)}
                  >
                    <Text fontSize={16} fontWeight="600" color="#64748b">
                      Cancel
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalButton, styles.confirmButton]}
                    onPress={() => {
                      setEndTime(tempEndTime);
                      setShowEndTimePicker(false);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    }}
                  >
                    <Check size={20} color="white" />
                    <Text fontSize={16} fontWeight="600" color="white">
                      Confirm
                    </Text>
                  </TouchableOpacity>
                </XStack>
              )}
            </YStack>
          </View>
        </View>
      </Modal>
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
  timeInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 16,
  },
  durationBadge: {
    backgroundColor: '#ecfdf5',
    padding: 12,
    borderRadius: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#2b805c',
  },
  selectedStore: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
  },
  removeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#fee2e2',
  },
  selectButton: {
    backgroundColor: '#ecfdf5',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#a7f3d0',
  },
  requiredBadge: {
    backgroundColor: '#fef2f2',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  photoPreview: {
    width: '100%',
    height: 220,
    borderRadius: 12,
    resizeMode: 'cover',
  },
  cameraButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#2b805c',
    paddingVertical: 20,
    borderRadius: 14,
  },
  retakeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#64748b',
    paddingVertical: 16,
    borderRadius: 14,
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: 'white',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: -4,
    },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  pickerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  modalButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 14,
  },
  cancelButton: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
  },
  confirmButton: {
    backgroundColor: '#2b805c',
  },
});
