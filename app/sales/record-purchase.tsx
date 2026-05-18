import { useState, useEffect } from "react";
import {
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
  Image,
  KeyboardAvoidingView,
} from "react-native";
import { YStack, XStack, Text } from "tamagui";
import { useRouter, useLocalSearchParams, Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  ShoppingCart,
  DollarSign,
  MapPin,
  Camera,
  CheckCircle2,
  Calendar,
  Wallet,
  Banknote,
} from "@tamagui/lucide-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { supabase } from "../../lib/supabase";
import * as Haptics from "expo-haptics";
import { decode } from "base64-arraybuffer";
import * as FileSystem from "expo-file-system/legacy";

const THEME = {
  primary: "#58a375",
  gradientStart: "#1a1817",
  gradientMiddle: "#2d4a3e",
  gradientEnd: "#58a375",
  background: "#F8FAFC",
  cardBg: "#FFFFFF",
  text: {
    primary: "#0F172A",
    secondary: "#64748B",
    tertiary: "#94A3B8",
  },
  error: "#EF4444",
  success: "#10B981",
  warning: "#F59E0B",
};

const PAYMENT_TERMS_OPTIONS = [
  { value: "COD", label: "COD", icon: Wallet, color: "#10B981" },
  { value: "CASH", label: "Cash", icon: Banknote, color: "#3B82F6" },
  { value: "CREDIT_7", label: "Credit 7 Days", icon: Calendar, color: "#F59E0B" },
  { value: "CREDIT_15", label: "Credit 15 Days", icon: Calendar, color: "#EF4444" },
  { value: "CREDIT_30", label: "Credit 30 Days", icon: Calendar, color: "#8B5CF6" },
];

export default function RecordPurchaseScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  // Survey details from params
  const surveyId = parseInt(params.surveyId as string);
  const storeName = params.storeName as string;
  const contactNumber = params.contactNumber as string;
  const address = params.address as string;

  // Form state
  const [products, setProducts] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("COD");
  const [amountPaid, setAmountPaid] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState(address || "");
  const [contactPerson, setContactPerson] = useState("");
  const [contactNumberInput, setContactNumberInput] = useState(contactNumber || "");
  const [proofImage, setProofImage] = useState<string | null>(null);
  const [location, setLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  // UI state
  const [submitting, setSubmitting] = useState(false);
  const [loadingLocation, setLoadingLocation] = useState(true);

  useEffect(() => {
    requestPermissionsAndLocation();
  }, []);

  const requestPermissionsAndLocation = async () => {
    const { status: cameraStatus } =
      await ImagePicker.requestCameraPermissionsAsync();
    const { status: mediaStatus } =
      await ImagePicker.requestMediaLibraryPermissionsAsync();
    const { status: locationStatus } =
      await Location.requestForegroundPermissionsAsync();

    if (
      cameraStatus !== "granted" ||
      mediaStatus !== "granted" ||
      locationStatus !== "granted"
    ) {
      Alert.alert(
        "Permissions Required",
        "Please grant camera, media library, and location permissions to record purchases."
      );
      setLoadingLocation(false);
      return;
    }

    // Only get location after permission is confirmed granted
    await getLocation();
  };

  const getLocation = async () => {
    try {
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setLocation({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });
    } catch (error) {
      console.error("Error getting location:", error);
      Alert.alert("Location Error", "Unable to get current location.");
    } finally {
      setLoadingLocation(false);
    }
  };

  const pickImage = async (useCamera: boolean) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      let result;

      if (useCamera) {
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [4, 3],
          quality: 0.8,
        });
      } else {
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [4, 3],
          quality: 0.8,
        });
      }

      if (!result.canceled && result.assets[0]) {
        setProofImage(result.assets[0].uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      console.error("Error picking image:", error);
      Alert.alert("Error", "Failed to pick image.");
    }
  };

  const showImageOptions = () => {
    Alert.alert("Add Proof Image", "Choose an option", [
      {
        text: "Take Photo",
        onPress: () => pickImage(true),
      },
      {
        text: "Choose from Gallery",
        onPress: () => pickImage(false),
      },
      {
        text: "Cancel",
        style: "cancel",
      },
    ]);
  };

  const uploadImage = async (uri: string): Promise<string> => {
    try {
      // Read file as base64
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: "base64",
      });

      const fileName = `order_${Date.now()}_${Math.random().toString(36).substring(7)}.jpg`;

      // Upload to Supabase storage using base64 decoded buffer
      const { error } = await supabase.storage
        .from("order-proofs")
        .upload(fileName, decode(base64), {
          contentType: "image/jpeg",
          upsert: false,
        });

      if (error) {
        console.error("Upload error:", error);
        throw error;
      }

      // Get public URL
      const { data: urlData } = supabase.storage
        .from("order-proofs")
        .getPublicUrl(fileName);

      console.log("✅ Image uploaded successfully:", urlData.publicUrl);
      return urlData.publicUrl;
    } catch (error) {
      console.error("Error uploading image:", error);
      throw error;
    }
  };

  const validateForm = (): boolean => {
    if (!products.trim()) {
      Alert.alert("Validation Error", "Please enter products.");
      return false;
    }

    if (!totalAmount || parseFloat(totalAmount) <= 0) {
      Alert.alert(
        "Validation Error",
        "Please enter a valid total amount."
      );
      return false;
    }

    if (
      amountPaid &&
      parseFloat(amountPaid) > parseFloat(totalAmount)
    ) {
      Alert.alert(
        "Validation Error",
        "Amount paid cannot exceed total amount."
      );
      return false;
    }

    if (!deliveryAddress.trim()) {
      Alert.alert("Validation Error", "Please enter delivery address.");
      return false;
    }

    if (!proofImage) {
      Alert.alert("Validation Error", "Please add proof image.");
      return false;
    }

    if (!location) {
      Alert.alert("Location Error", "Unable to get your location.");
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    setSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

    try {
      // Upload proof image
      const proofImageUrl = await uploadImage(proofImage!);

      // Get session
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        Alert.alert("Error", "Not authenticated. Please login again.");
        setSubmitting(false);
        return;
      }

      // Get user ID from users table
      const { data: userData, error: userError } = await supabase
        .from("users")
        .select("id, name")
        .eq("email", session.user.email)
        .single();

      if (userError || !userData) {
        throw new Error("Could not find user in database");
      }

      // Get survey/store details
      const { data: surveyData, error: surveyError } = await supabase
        .from("surveys")
        .select("store_name, contact_number, address")
        .eq("id", surveyId)
        .single();

      if (surveyError || !surveyData) {
        throw new Error("Could not find store details");
      }

      // Calculate balance
      const total = parseFloat(totalAmount);
      const paid = amountPaid ? parseFloat(amountPaid) : 0;
      const orderBalance = total - paid;

      // Generate order number
      const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      const now = new Date();
      const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}.${String(now.getMilliseconds()).padStart(3, '0')}`;

      // Insert order directly into Supabase
      const { data: orderData, error: orderError } = await supabase
        .from("orders")
        .insert({
          order_number: orderNumber,
          survey_id: surveyId,
          sales_agent_id: userData.id,
          store_name: surveyData.store_name,
          products: products.trim(),
          total_amount: total,
          payment_terms: paymentTerms,
          amount_paid: paid,
          balance: orderBalance,
          delivery_address: deliveryAddress.trim(),
          contact_person: contactPerson.trim() || null,
          contact_number: contactNumberInput.trim() || contactNumber || surveyData.contact_number,
          proof_image_url: proofImageUrl,
          gps_latitude: location!.latitude,
          gps_longitude: location!.longitude,
          status: "PENDING",
          updated_at: timestamp,
        })
        .select()
        .single();

      if (orderError) {
        console.error("Order insert error:", orderError);
        throw new Error(orderError.message || "Failed to create order");
      }

      console.log("✅ Order created successfully:", orderData);

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        "Success",
        "Purchase recorded successfully! Order is pending admin approval.",
        [
          {
            text: "OK",
            onPress: () => router.back(),
          },
        ]
      );
    } catch (error: any) {
      console.error("Error submitting order:", error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(
        "Error",
        error.message || "Failed to record purchase. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const balance = totalAmount && amountPaid
    ? parseFloat(totalAmount) - parseFloat(amountPaid)
    : totalAmount ? parseFloat(totalAmount) : 0;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <YStack flex={1} backgroundColor={THEME.background}>
          {/* Header with Gradient */}
          <LinearGradient
            colors={[THEME.gradientStart, THEME.gradientMiddle, THEME.gradientEnd]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.header, { paddingTop: insets.top + 16 }]}
          >
            <XStack alignItems="center" gap="$3" marginBottom="$4">
              <TouchableOpacity
                onPress={() => router.back()}
                style={styles.backButton}
              >
                <ArrowLeft size={24} color="#FFFFFF" />
              </TouchableOpacity>
              <YStack flex={1}>
                <Text color="#FFFFFF" fontSize="$8" fontWeight="900">
                  Record Purchase
                </Text>
                <Text color="rgba(255,255,255,0.9)" fontSize="$3">
                  {storeName}
                </Text>
              </YStack>
            </XStack>

            {/* Summary Card */}
            <YStack
              backgroundColor="rgba(255, 255, 255, 0.15)"
              borderRadius="$4"
              padding="$3"
              borderWidth={1}
              borderColor="rgba(255, 255, 255, 0.2)"
            >
              <XStack justifyContent="space-between" alignItems="center">
                <YStack>
                  <Text color="rgba(255,255,255,0.8)" fontSize="$2">
                    Total Amount
                  </Text>
                  <Text color="#FFFFFF" fontSize="$8" fontWeight="900">
                    ₱{totalAmount || "0.00"}
                  </Text>
                </YStack>
                {balance > 0 && amountPaid && (
                  <YStack alignItems="flex-end">
                    <Text color="rgba(255,255,255,0.8)" fontSize="$2">
                      Balance
                    </Text>
                    <Text color="#FDE047" fontSize="$6" fontWeight="800">
                      ₱{balance.toFixed(2)}
                    </Text>
                  </YStack>
                )}
              </XStack>
            </YStack>
          </LinearGradient>

          {/* Form */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 20 }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Products Card */}
            <YStack style={styles.card}>
              <XStack alignItems="center" gap="$2" marginBottom="$3">
                <ShoppingCart size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.text.primary}>
                  Products *
                </Text>
              </XStack>
              <TextInput
                style={styles.textArea}
                placeholder="Enter products (e.g., Product A, Product B, Product C)"
                value={products}
                onChangeText={setProducts}
                multiline
                numberOfLines={3}
                placeholderTextColor={THEME.text.tertiary}
              />
              <Text fontSize="$2" color={THEME.text.tertiary} marginTop="$2">
                Comma-separated list of products
              </Text>
            </YStack>

            {/* Payment Details Card */}
            <YStack style={styles.card}>
              <XStack alignItems="center" gap="$2" marginBottom="$3">
                <DollarSign size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.text.primary}>
                  Payment Details
                </Text>
              </XStack>

              {/* Total Amount */}
              <YStack marginBottom="$3">
                <Text fontSize="$3" fontWeight="600" color={THEME.text.secondary} marginBottom="$2">
                  Total Amount *
                </Text>
                <XStack
                  alignItems="center"
                  backgroundColor={THEME.background}
                  borderRadius="$3"
                  borderWidth={2}
                  borderColor="#E2E8F0"
                  paddingHorizontal="$3"
                >
                  <Text fontSize="$6" fontWeight="700" color={THEME.text.secondary}>
                    ₱
                  </Text>
                  <TextInput
                    style={styles.amountInput}
                    placeholder="0.00"
                    value={totalAmount}
                    onChangeText={setTotalAmount}
                    keyboardType="decimal-pad"
                    placeholderTextColor={THEME.text.tertiary}
                  />
                </XStack>
              </YStack>

              {/* Payment Terms */}
              <YStack marginBottom="$3">
                <Text fontSize="$3" fontWeight="600" color={THEME.text.secondary} marginBottom="$2">
                  Payment Terms *
                </Text>
                <YStack gap="$2">
                  {PAYMENT_TERMS_OPTIONS.map((term) => {
                    const Icon = term.icon;
                    const isSelected = paymentTerms === term.value;
                    return (
                      <TouchableOpacity
                        key={term.value}
                        onPress={() => {
                          setPaymentTerms(term.value);
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        }}
                        style={[
                          styles.paymentTermCard,
                          isSelected && {
                            borderColor: term.color,
                            backgroundColor: `${term.color}15`,
                            borderWidth: 2,
                          },
                        ]}
                      >
                        <XStack alignItems="center" gap="$3" flex={1}>
                          <YStack
                            width={44}
                            height={44}
                            borderRadius={22}
                            backgroundColor={isSelected ? term.color : "#F1F5F9"}
                            justifyContent="center"
                            alignItems="center"
                          >
                            <Icon size={22} color={isSelected ? "#FFFFFF" : THEME.text.secondary} />
                          </YStack>
                          <Text
                            fontSize="$4"
                            fontWeight={isSelected ? "800" : "600"}
                            color={isSelected ? term.color : THEME.text.primary}
                          >
                            {term.label}
                          </Text>
                        </XStack>
                        {isSelected && (
                          <CheckCircle2 size={24} color={term.color} />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </YStack>
              </YStack>

              {/* Amount Paid */}
              <YStack>
                <Text fontSize="$3" fontWeight="600" color={THEME.text.secondary} marginBottom="$2">
                  Amount Paid (Optional)
                </Text>
                <XStack
                  alignItems="center"
                  backgroundColor={THEME.background}
                  borderRadius="$3"
                  borderWidth={2}
                  borderColor="#E2E8F0"
                  paddingHorizontal="$3"
                >
                  <Text fontSize="$6" fontWeight="700" color={THEME.text.secondary}>
                    ₱
                  </Text>
                  <TextInput
                    style={styles.amountInput}
                    placeholder="0.00"
                    value={amountPaid}
                    onChangeText={setAmountPaid}
                    keyboardType="decimal-pad"
                    placeholderTextColor={THEME.text.tertiary}
                  />
                </XStack>
                {balance > 0 && amountPaid && (
                  <YStack
                    backgroundColor="#FEF3C7"
                    borderRadius="$2"
                    padding="$2"
                    marginTop="$2"
                    borderLeftWidth={3}
                    borderLeftColor="#F59E0B"
                  >
                    <Text fontSize="$2" color="#92400E" fontWeight="600">
                      Outstanding Balance: ₱{balance.toFixed(2)}
                    </Text>
                  </YStack>
                )}
              </YStack>
            </YStack>

            {/* Delivery Details Card */}
            <YStack style={styles.card}>
              <XStack alignItems="center" gap="$2" marginBottom="$3">
                <MapPin size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.text.primary}>
                  Delivery Details
                </Text>
              </XStack>

              {/* Delivery Address */}
              <YStack marginBottom="$3">
                <Text fontSize="$3" fontWeight="600" color={THEME.text.secondary} marginBottom="$2">
                  Delivery Address *
                </Text>
                <TextInput
                  style={styles.textArea}
                  placeholder="Enter delivery address"
                  value={deliveryAddress}
                  onChangeText={setDeliveryAddress}
                  multiline
                  numberOfLines={2}
                  placeholderTextColor={THEME.text.tertiary}
                />
              </YStack>

              {/* Contact Number */}
              <YStack marginBottom="$3">
                <Text fontSize="$3" fontWeight="600" color={THEME.text.secondary} marginBottom="$2">
                  Contact Number *
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="09XXXXXXXXX"
                  value={contactNumberInput}
                  onChangeText={(text) => {
                    setContactNumberInput(text.replace(/\D/g, "").slice(0, 11));
                  }}
                  keyboardType="phone-pad"
                  placeholderTextColor={THEME.text.tertiary}
                />
              </YStack>

              {/* Contact Person */}
              <YStack>
                <Text fontSize="$3" fontWeight="600" color={THEME.text.secondary} marginBottom="$2">
                  Contact Person (Optional)
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter contact person name"
                  value={contactPerson}
                  onChangeText={setContactPerson}
                  placeholderTextColor={THEME.text.tertiary}
                />
              </YStack>
            </YStack>

            {/* Proof Image Card */}
            <YStack style={styles.card}>
              <XStack alignItems="center" gap="$2" marginBottom="$3">
                <Camera size={20} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="800" color={THEME.text.primary}>
                  Proof of Purchase *
                </Text>
              </XStack>

              {proofImage ? (
                <YStack gap="$3">
                  <Image
                    source={{ uri: proofImage }}
                    style={styles.imagePreview}
                    resizeMode="cover"
                  />
                  <TouchableOpacity
                    onPress={showImageOptions}
                    style={styles.changeImageButton}
                  >
                    <Camera size={20} color={THEME.primary} />
                    <Text fontSize="$4" fontWeight="700" color={THEME.primary}>
                      Change Image
                    </Text>
                  </TouchableOpacity>
                </YStack>
              ) : (
                <TouchableOpacity
                  onPress={showImageOptions}
                  style={styles.addImageButton}
                >
                  <Camera size={48} color={THEME.primary} />
                  <Text fontSize="$5" fontWeight="700" color={THEME.text.primary} marginTop="$2">
                    Add Proof Image
                  </Text>
                  <Text fontSize="$2" color={THEME.text.secondary} marginTop="$1">
                    Take photo or choose from gallery
                  </Text>
                </TouchableOpacity>
              )}
            </YStack>

            {/* Location Status */}
            <YStack
              backgroundColor={
                loadingLocation
                  ? "#FEF3C7"
                  : location
                  ? "#ECFDF5"
                  : "#FEE2E2"
              }
              borderRadius="$4"
              padding="$3"
              borderLeftWidth={4}
              borderLeftColor={
                loadingLocation
                  ? THEME.warning
                  : location
                  ? THEME.success
                  : THEME.error
              }
            >
              <XStack alignItems="center" gap="$3">
                {loadingLocation ? (
                  <ActivityIndicator size="small" color={THEME.warning} />
                ) : (
                  <CheckCircle2
                    size={20}
                    color={location ? THEME.success : THEME.error}
                  />
                )}
                <YStack flex={1}>
                  <Text
                    fontSize="$3"
                    fontWeight="700"
                    color={
                      loadingLocation
                        ? "#92400E"
                        : location
                        ? "#065F46"
                        : "#991B1B"
                    }
                  >
                    {loadingLocation
                      ? "Getting location..."
                      : location
                      ? "Location captured"
                      : "Location not available"}
                  </Text>
                  {location && (
                    <Text fontSize="$2" color="#065F46">
                      {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
                    </Text>
                  )}
                </YStack>
                {!location && !loadingLocation && (
                  <TouchableOpacity
                    onPress={getLocation}
                    style={styles.retryButton}
                  >
                    <Text fontSize="$2" color="#FFFFFF" fontWeight="700">
                      Retry
                    </Text>
                  </TouchableOpacity>
                )}
              </XStack>
            </YStack>

            {/* Submit Button */}
            <TouchableOpacity
              onPress={handleSubmit}
              disabled={submitting || loadingLocation || !location}
              activeOpacity={0.8}
              style={[styles.submitButtonContainer, { marginTop: 24 }]}
            >
              <LinearGradient
                colors={
                  submitting || loadingLocation || !location
                    ? ["#9CA3AF", "#9CA3AF"]
                    : [THEME.gradientMiddle, THEME.primary]
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.submitButton}
              >
                {submitting ? (
                  <XStack gap="$3" alignItems="center">
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text color="#FFFFFF" fontSize="$5" fontWeight="800">
                      Submitting...
                    </Text>
                  </XStack>
                ) : (
                  <XStack gap="$2" alignItems="center">
                    <CheckCircle2 size={24} color="#FFFFFF" />
                    <Text color="#FFFFFF" fontSize="$5" fontWeight="800">
                      Submit Purchase
                    </Text>
                  </XStack>
                )}
              </LinearGradient>
            </TouchableOpacity>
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
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
  },
  scrollContent: {
    padding: 16,
  },
  card: {
    backgroundColor: THEME.cardBg,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  input: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: THEME.text.primary,
    backgroundColor: THEME.background,
  },
  textArea: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: THEME.text.primary,
    backgroundColor: THEME.background,
    minHeight: 100,
    textAlignVertical: "top",
  },
  amountInput: {
    flex: 1,
    fontSize: 24,
    fontWeight: "700",
    color: THEME.text.primary,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  paymentTermCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: THEME.background,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  addImageButton: {
    backgroundColor: THEME.background,
    borderRadius: 12,
    padding: 40,
    borderWidth: 2,
    borderColor: "#E2E8F0",
    borderStyle: "dashed",
    justifyContent: "center",
    alignItems: "center",
    minHeight: 200,
  },
  imagePreview: {
    width: "100%",
    height: 250,
    borderRadius: 12,
    backgroundColor: THEME.background,
  },
  changeImageButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: `${THEME.primary}15`,
    borderRadius: 12,
    padding: 14,
    borderWidth: 2,
    borderColor: THEME.primary,
  },
  retryButton: {
    backgroundColor: THEME.error,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  submitButtonContainer: {
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  submitButton: {
    paddingVertical: 18,
    paddingHorizontal: 24,
    alignItems: "center",
    justifyContent: "center",
  },
});
