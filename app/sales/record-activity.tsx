import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  Image as ImageIcon,
  MapPin,
} from "@tamagui/lucide-icons";
import { decode } from "base64-arraybuffer";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import * as Location from "expo-location";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, Spinner, Text, TextArea, XStack, YStack } from "tamagui";
import { supabase } from "../../lib/supabase";

const THEME = {
  primary: "#58a375",
  gradientStart: "#1a1817",
  gradientMiddle: "#2d4a3e",
  gradientEnd: "#58a375",
  background: "#F8FAFC",
  cardBg: "#FFFFFF",
  textPrimary: "#0F172A",
  textSecondary: "#64748B",
  success: "#10b981",
  error: "#ef4444",
};

const ACTIVITY_TYPES = [
  { value: "COLD_CALL", label: "Cold Call" },
  { value: "COLD_EMAIL", label: "Cold Email" },
  { value: "QUOTATION_PREP", label: "Quotation Preparation" },
  { value: "CLIENT_FOLLOWUP", label: "Client Follow-up" },
  { value: "REVIVE_DORMANT", label: "Revive Dormant Client" },
  { value: "SOCIAL_PROSPECTING", label: "Social Media Prospecting" },
  { value: "EMAIL_INQUIRY_REPLY", label: "Email Inquiry Reply" },
  { value: "CALL_INQUIRY_REPLY", label: "Call Inquiry Reply" },
  { value: "WEEKLY_TODO_PREP", label: "Weekly To-Do Preparation" },
  { value: "VEHICLE_RESERVATION", label: "Vehicle Reservation" },
  { value: "SAMPLE_REQUEST", label: "Sample Request" },
  { value: "MARKETING_MATERIAL_REQUEST", label: "Marketing Material Request" },
  { value: "DESIGN_REQUEST", label: "Design Request" },
  { value: "INTERNAL_PO", label: "Internal PO" },
  { value: "SALES_MEETING", label: "Sales Meeting Attendance" },
  { value: "WALKIN_CLIENT", label: "Walk-in Client" },
  { value: "CLIENT_ISSUE", label: "Client Issue/Concern" },
  { value: "DELIVERY_FOLLOWUP", label: "Delivery Follow-up" },
  { value: "SAMPLE_FOLLOWUP", label: "Sample Follow-up" },
  { value: "PRICING_REQUEST", label: "Pricing Request" },
  { value: "STORE_VISIT", label: "Store Visit" },
  { value: "OTHER", label: "Other" },
];

const SCREEN_HEIGHT = Dimensions.get("window").height;

export default function RecordActivityScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  const [loading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showActivityPicker, setShowActivityPicker] = useState(false);
  const [showStorePicker, setShowStorePicker] = useState(false);

  // Form fields
  const [activityType, setActivityType] = useState<string>("");
  const [proofImage, setProofImage] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientContact, setClientContact] = useState("");
  const [currentLocation, setCurrentLocation] =
    useState<Location.LocationObject | null>(null);

  // Store selection
  const [assignedStores, setAssignedStores] = useState<
    { id: string; store_name: string }[]
  >([]);
  const [selectedStore, setSelectedStore] = useState<{
    id: string;
    store_name: string;
  } | null>(null);

  // Optional params (for when coming from store details)
  const surveyId = params.surveyId as string | undefined;
  const storeName = params.storeName as string | undefined;

  useEffect(() => {
    requestLocationPermission();
    fetchAssignedStores();
  }, []);

  useEffect(() => {
    // If coming from store details, set the selected store
    if (surveyId && storeName) {
      setSelectedStore({ id: surveyId, store_name: storeName });
    }
  }, [surveyId, storeName]);

  const requestLocationPermission = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const location = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        setCurrentLocation(location);
      }
    } catch (error) {
      console.error("Error getting location:", error);
    }
  };

  const fetchAssignedStores = async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;

      const { data: userData } = await supabase
        .from("users")
        .select("id")
        .eq("email", session.user.email)
        .single();

      if (!userData) return;

      const { data: stores } = await supabase
        .from("surveys")
        .select("id, store_name")
        .eq("assigned_to_id", userData.id)
        .order("store_name", { ascending: true });

      if (stores) {
        setAssignedStores(
          stores.map((s) => ({
            id: s.id.toString(),
            store_name: s.store_name,
          })),
        );
      }
    } catch (error) {
      console.error("Error fetching assigned stores:", error);
    }
  };

  const handleTakePhoto = async () => {
    try {
      console.log("handleTakePhoto called");
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      console.log("Camera permission status:", status);

      if (status !== "granted") {
        Alert.alert(
          "Permission Denied",
          "Camera permission is required to take photos",
        );
        return;
      }

      console.log("Launching camera...");
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.7,
      });

      console.log("Camera result:", result);

      if (!result.canceled && result.assets[0]) {
        console.log("Image URI:", result.assets[0].uri);
        setProofImage(result.assets[0].uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error: any) {
      console.error("Error taking photo:", error);
      console.error("Error stack:", error.stack);
      Alert.alert("Error", `Failed to take photo: ${error.message}`);
    }
  };

  const handleChoosePhoto = async () => {
    try {
      console.log("handleChoosePhoto called");
      const { status } =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      console.log("Media library permission status:", status);

      if (status !== "granted") {
        Alert.alert(
          "Permission Denied",
          "Media library permission is required",
        );
        return;
      }

      console.log("Launching image library...");
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.7,
      });

      console.log("Image library result:", result);

      if (!result.canceled && result.assets[0]) {
        console.log("Image URI:", result.assets[0].uri);
        setProofImage(result.assets[0].uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error: any) {
      console.error("Error choosing photo:", error);
      console.error("Error stack:", error.stack);
      Alert.alert("Error", `Failed to choose photo: ${error.message}`);
    }
  };

  const uploadImage = async (uri: string): Promise<string> => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");

      // Get user ID
      const { data: userData } = await supabase
        .from("users")
        .select("id")
        .eq("email", session.user.email)
        .single();

      if (!userData) throw new Error("User not found");

      // Read file and convert to base64
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: "base64",
      });

      const fileName = `${userData.id}_${Date.now()}_${activityType}.jpg`;
      const filePath = `sales-activity-proofs/${fileName}`;

      // Upload to Supabase Storage
      const { error } = await supabase.storage
        .from("sales-proofs")
        .upload(filePath, decode(base64), {
          contentType: "image/jpeg",
        });

      if (error) throw error;

      // Get public URL
      const { data: urlData } = supabase.storage
        .from("sales-proofs")
        .getPublicUrl(filePath);

      return urlData.publicUrl;
    } catch (error: any) {
      console.error("Error uploading image:", error);
      throw error;
    }
  };

  const handleSubmit = async () => {
    // Validation
    if (!activityType) {
      Alert.alert("Missing Information", "Please select an activity type");
      return;
    }

    if (!selectedStore) {
      Alert.alert("Missing Information", "Please select a store");
      return;
    }

    if (!proofImage) {
      Alert.alert(
        "Proof Required",
        "Please upload a screenshot or photo as proof of this activity",
      );
      return;
    }

    setSubmitting(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");

      // Get user ID
      const { data: userData } = await supabase
        .from("users")
        .select("id")
        .eq("email", session.user.email)
        .single();

      if (!userData) throw new Error("User not found");

      // Upload proof image
      const proofImageUrl = await uploadImage(proofImage);

      // Get current timestamp in local format
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      const milliseconds = String(now.getMilliseconds()).padStart(3, '0');
      const timestamp = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${milliseconds}`;

      // Create activity record
      const { error } = await supabase.from("sales_activities").insert({
        sales_agent_id: userData.id,
        survey_id: selectedStore ? parseInt(selectedStore.id) : null,
        activity_type: activityType,
        proof_image_url: proofImageUrl,
        notes: notes || null,
        gps_latitude: currentLocation?.coords.latitude || null,
        gps_longitude: currentLocation?.coords.longitude || null,
        client_name: clientName || null,
        client_contact: clientContact || null,
        activity_date: new Date().toISOString(),
        updated_at: timestamp,
      });

      if (error) throw error;

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      Alert.alert(
        "Activity Recorded",
        "Your activity has been successfully logged with proof!",
        [{ text: "OK", onPress: () => router.back() }],
      );
    } catch (error: any) {
      console.error("Error submitting activity:", error);
      Alert.alert("Error", error.message || "Failed to record activity");
    } finally {
      setSubmitting(false);
    }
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
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <YStack flex={1} backgroundColor={THEME.background}>
          {/* Header */}
          <LinearGradient
            colors={[
              THEME.gradientStart,
              THEME.gradientMiddle,
              THEME.gradientEnd,
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.header, { paddingTop: insets.top + 16 }]}
          >
            <XStack alignItems="center" gap="$3">
              <TouchableOpacity onPress={() => router.back()}>
                <YStack style={styles.backButton}>
                  <ArrowLeft size={24} color="#FFFFFF" />
                </YStack>
              </TouchableOpacity>
              <YStack flex={1}>
                <Text color="#FFFFFF" fontSize="$8" fontWeight="800">
                  Record Activity
                </Text>
                <Text color="#FFFFFF" fontSize="$3" opacity={0.9}>
                  {storeName || "Log your sales activity"}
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
              {/* Activity Type */}
              <Card
                backgroundColor={THEME.cardBg}
                padding="$4"
                borderRadius="$4"
              >
                <Text
                  fontSize="$4"
                  fontWeight="700"
                  color={THEME.textPrimary}
                  marginBottom="$3"
                >
                  Activity Type *
                </Text>
                <TouchableOpacity
                  onPress={() => setShowActivityPicker(true)}
                  style={styles.pickerButton}
                >
                  <Text
                    fontSize="$4"
                    color={
                      activityType ? THEME.textPrimary : THEME.textSecondary
                    }
                  >
                    {activityType
                      ? ACTIVITY_TYPES.find((t) => t.value === activityType)
                          ?.label
                      : "Select activity type"}
                  </Text>
                  <ChevronDown size={20} color={THEME.textSecondary} />
                </TouchableOpacity>
              </Card>

              {/* Store Selection */}
              <Card
                backgroundColor={THEME.cardBg}
                padding="$4"
                borderRadius="$4"
              >
                <Text
                  fontSize="$4"
                  fontWeight="700"
                  color={THEME.textPrimary}
                  marginBottom="$3"
                >
                  Store *
                </Text>
                <TouchableOpacity
                  onPress={() => setShowStorePicker(true)}
                  style={styles.pickerButton}
                  activeOpacity={0.8}
                >
                  <Text
                    fontSize="$4"
                    color={
                      selectedStore ? THEME.textPrimary : THEME.textSecondary
                    }
                  >
                    {selectedStore ? selectedStore.store_name : "Select store"}
                  </Text>
                  <ChevronDown size={20} color={THEME.textSecondary} />
                </TouchableOpacity>
              </Card>

              {/* Proof Image - REQUIRED */}
              <Card
                backgroundColor={THEME.cardBg}
                padding="$4"
                borderRadius="$4"
              >
                <XStack
                  justifyContent="space-between"
                  alignItems="center"
                  marginBottom="$3"
                >
                  <Text
                    fontSize="$4"
                    fontWeight="700"
                    color={THEME.textPrimary}
                  >
                    Proof (Screenshot/Photo) *
                  </Text>
                  {proofImage && (
                    <XStack
                      backgroundColor={THEME.success}
                      paddingHorizontal="$2"
                      paddingVertical="$1"
                      borderRadius="$2"
                      alignItems="center"
                      gap="$1"
                    >
                      <CheckCircle2 size={12} color="white" />
                      <Text fontSize="$1" color="white" fontWeight="700">
                        UPLOADED
                      </Text>
                    </XStack>
                  )}
                </XStack>

                {proofImage ? (
                  <YStack gap="$3">
                    <Image
                      source={{ uri: proofImage }}
                      style={styles.proofImage}
                      resizeMode="cover"
                    />
                    <XStack gap="$2">
                      <TouchableOpacity
                        style={[styles.imageButton, { flex: 1 }]}
                        onPress={handleTakePhoto}
                      >
                        <Camera size={20} color={THEME.primary} />
                        <Text
                          fontSize="$3"
                          fontWeight="600"
                          color={THEME.primary}
                        >
                          Retake
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.imageButton, { flex: 1 }]}
                        onPress={handleChoosePhoto}
                      >
                        <ImageIcon size={20} color={THEME.primary} />
                        <Text
                          fontSize="$3"
                          fontWeight="600"
                          color={THEME.primary}
                        >
                          Choose Different
                        </Text>
                      </TouchableOpacity>
                    </XStack>
                  </YStack>
                ) : (
                  <YStack gap="$2">
                    <YStack
                      backgroundColor="$gray2"
                      borderRadius="$4"
                      padding="$6"
                      alignItems="center"
                      gap="$2"
                      borderWidth={2}
                      borderColor="$gray4"
                      borderStyle="dashed"
                    >
                      <Camera size={48} color={THEME.textSecondary} />
                      <Text
                        fontSize="$3"
                        color={THEME.textSecondary}
                        textAlign="center"
                      >
                        Take a screenshot or photo as proof
                      </Text>
                    </YStack>
                    <XStack gap="$2">
                      <TouchableOpacity
                        style={[styles.imageButton, { flex: 1 }]}
                        onPress={handleTakePhoto}
                      >
                        <Camera size={20} color={THEME.primary} />
                        <Text
                          fontSize="$3"
                          fontWeight="600"
                          color={THEME.primary}
                        >
                          Take Photo
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.imageButton, { flex: 1 }]}
                        onPress={handleChoosePhoto}
                      >
                        <ImageIcon size={20} color={THEME.primary} />
                        <Text
                          fontSize="$3"
                          fontWeight="600"
                          color={THEME.primary}
                        >
                          Choose from Gallery
                        </Text>
                      </TouchableOpacity>
                    </XStack>
                  </YStack>
                )}
              </Card>

              {/* Client Information (Optional) */}
              {!surveyId && (
                <Card
                  backgroundColor={THEME.cardBg}
                  padding="$4"
                  borderRadius="$4"
                >
                  <Text
                    fontSize="$4"
                    fontWeight="700"
                    color={THEME.textPrimary}
                    marginBottom="$3"
                  >
                    Client Information (Optional)
                  </Text>
                  <YStack gap="$3">
                    <YStack>
                      <Text
                        fontSize="$2"
                        color={THEME.textSecondary}
                        marginBottom="$1"
                      >
                        Client Name
                      </Text>
                      <YStack
                        backgroundColor="$gray2"
                        borderRadius="$3"
                        padding="$3"
                      >
                        <TextArea
                          value={clientName}
                          onChangeText={setClientName}
                          placeholder="Enter client name"
                          backgroundColor="transparent"
                          borderWidth={0}
                        />
                      </YStack>
                    </YStack>
                    <YStack>
                      <Text
                        fontSize="$2"
                        color={THEME.textSecondary}
                        marginBottom="$1"
                      >
                        Contact Number
                      </Text>
                      <YStack
                        backgroundColor="$gray2"
                        borderRadius="$3"
                        padding="$3"
                      >
                        <TextArea
                          value={clientContact}
                          onChangeText={setClientContact}
                          placeholder="Enter contact number"
                          backgroundColor="transparent"
                          borderWidth={0}
                          keyboardType="phone-pad"
                        />
                      </YStack>
                    </YStack>
                  </YStack>
                </Card>
              )}

              {/* Notes */}
              <Card
                backgroundColor={THEME.cardBg}
                padding="$4"
                borderRadius="$4"
              >
                <Text
                  fontSize="$4"
                  fontWeight="700"
                  color={THEME.textPrimary}
                  marginBottom="$3"
                >
                  Notes / Description
                </Text>
                <YStack
                  backgroundColor="$gray2"
                  borderRadius="$3"
                  padding="$3"
                  minHeight={120}
                >
                  <TextArea
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Add details about this activity..."
                    backgroundColor="transparent"
                    borderWidth={0}
                    multiline
                    numberOfLines={5}
                  />
                </YStack>
              </Card>

              {/* Location Info */}
              {currentLocation && (
                <Card
                  backgroundColor={THEME.cardBg}
                  padding="$4"
                  borderRadius="$4"
                >
                  <XStack alignItems="center" gap="$2">
                    <MapPin size={16} color={THEME.primary} />
                    <Text fontSize="$2" color={THEME.textSecondary}>
                      Location: {currentLocation.coords.latitude.toFixed(6)},{" "}
                      {currentLocation.coords.longitude.toFixed(6)}
                    </Text>
                  </XStack>
                </Card>
              )}

              {/* Submit Button */}
              <TouchableOpacity
                onPress={handleSubmit}
                disabled={submitting || !activityType || !proofImage}
                style={[
                  styles.submitButton,
                  (submitting || !activityType || !proofImage) &&
                    styles.submitButtonDisabled,
                ]}
              >
                <LinearGradient
                  colors={
                    submitting || !activityType || !proofImage
                      ? ["#94a3b8", "#64748b"]
                      : [THEME.gradientMiddle, THEME.primary]
                  }
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.submitGradient}
                >
                  {submitting ? (
                    <Spinner size="small" color="white" />
                  ) : (
                    <>
                      <CheckCircle2 size={24} color="white" />
                      <Text color="white" fontSize="$5" fontWeight="800">
                        Record Activity
                      </Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </YStack>
          </ScrollView>
        </YStack>

        {/* Activity Type Picker Modal */}
        <Modal
          visible={showActivityPicker}
          transparent
          animationType="slide"
          onRequestClose={() => setShowActivityPicker(false)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setShowActivityPicker(false)}
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={(e) => e.stopPropagation()}
            >
              <YStack style={styles.pickerModal}>
                <YStack style={styles.pickerHeader}>
                  <Text
                    fontSize="$6"
                    fontWeight="700"
                    color={THEME.textPrimary}
                  >
                    Select Activity Type
                  </Text>
                  <Text
                    fontSize="$2"
                    color={THEME.textSecondary}
                    marginTop="$1"
                  >
                    Choose the type of sales activity
                  </Text>
                </YStack>
                <ScrollView style={{ maxHeight: 500 }}>
                  {ACTIVITY_TYPES.map((type) => (
                    <TouchableOpacity
                      key={type.value}
                      style={[
                        styles.pickerItem,
                        activityType === type.value &&
                          styles.pickerItemSelected,
                      ]}
                      onPress={() => {
                        setActivityType(type.value);
                        setShowActivityPicker(false);
                        Haptics.selectionAsync();
                      }}
                    >
                      <XStack
                        alignItems="center"
                        justifyContent="space-between"
                      >
                        <Text
                          fontSize="$4"
                          fontWeight={
                            activityType === type.value ? "700" : "500"
                          }
                          color={
                            activityType === type.value
                              ? THEME.primary
                              : THEME.textPrimary
                          }
                        >
                          {type.label}
                        </Text>
                        {activityType === type.value && (
                          <CheckCircle2 size={20} color={THEME.primary} />
                        )}
                      </XStack>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </YStack>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        {/* Store Picker Modal */}
        <Modal
          visible={showStorePicker}
          transparent
          animationType="slide"
          onRequestClose={() => setShowStorePicker(false)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setShowStorePicker(false)}
          >
            <TouchableOpacity
              activeOpacity={1}
              style={{ width: "100%" }}
              onPress={(e) => e.stopPropagation()}
            >
              <YStack style={styles.pickerModal}>
                <YStack alignItems="center" paddingBottom={8}>
                  <YStack
                    width={40}
                    height={4}
                    backgroundColor="#CBD5E1"
                    borderRadius={2}
                  />
                </YStack>
                <YStack style={styles.pickerHeader}>
                  <Text
                    fontSize="$6"
                    fontWeight="700"
                    color={THEME.textPrimary}
                  >
                    Select Store
                  </Text>
                  <Text
                    fontSize="$2"
                    color={THEME.textSecondary}
                    marginTop="$1"
                  >
                    Choose which store this activity is for
                  </Text>
                </YStack>
                <ScrollView style={{ flex: 1 }}>
                  {assignedStores.length === 0 ? (
                    <YStack padding="$6" alignItems="center">
                      <Text
                        fontSize="$4"
                        color={THEME.textSecondary}
                        textAlign="center"
                      >
                        No assigned stores found
                      </Text>
                    </YStack>
                  ) : (
                    assignedStores.map((store) => (
                      <TouchableOpacity
                        key={store.id}
                        style={[
                          styles.pickerItem,
                          selectedStore?.id === store.id &&
                            styles.pickerItemSelected,
                        ]}
                        onPress={() => {
                          setSelectedStore(store);
                          setShowStorePicker(false);
                          Haptics.selectionAsync();
                        }}
                        activeOpacity={0.8}
                      >
                        <XStack
                          alignItems="center"
                          justifyContent="space-between"
                        >
                          <Text
                            fontSize="$4"
                            fontWeight={
                              selectedStore?.id === store.id ? "700" : "500"
                            }
                            color={
                              selectedStore?.id === store.id
                                ? THEME.primary
                                : THEME.textPrimary
                            }
                          >
                            {store.store_name}
                          </Text>
                          {selectedStore?.id === store.id && (
                            <CheckCircle2 size={20} color={THEME.primary} />
                          )}
                        </XStack>
                      </TouchableOpacity>
                    ))
                  )}
                </ScrollView>
              </YStack>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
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
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  proofImage: {
    width: "100%",
    height: 250,
    borderRadius: 12,
  },
  imageButton: {
    backgroundColor: "#e8f5ed",
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  submitButton: {
    borderRadius: 16,
    overflow: "hidden",
    marginTop: 8,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingVertical: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  pickerButton: {
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  pickerModal: {
    backgroundColor: "white",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    height: SCREEN_HEIGHT * 0.75,
    paddingTop: 12,
    paddingBottom: 16,
  },
  pickerHeader: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  pickerItem: {
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  pickerItemSelected: {
    backgroundColor: "#e8f5ed",
  },
});
