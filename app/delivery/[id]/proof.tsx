import {
  ArrowLeft,
  Camera,
  CheckCircle,
  DollarSign,
  FileSignature,
  FileText,
  Fuel,
  Gauge,
  Image as ImageIcon,
  MapPin,
  User,
} from "@tamagui/lucide-icons";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Image as RNImage,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import SignatureCanvas from "react-native-signature-canvas";
import {
  Button,
  Input,
  Spinner,
  Text,
  TextArea,
  XStack,
  YStack,
} from "tamagui";
import { supabase } from "../../../lib/supabase";

const PRIMARY_GREEN = "#2b805c";

export default function ProofOfDeliveryScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const signatureRef = useRef<any>(null);

  const [loading, setLoading] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [receiverName, setReceiverName] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [gpsCoords, setGpsCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [dieselPhotoUri, setDieselPhotoUri] = useState<string | null>(null);
  const [kmInPhotoUri, setKmInPhotoUri] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState<string>("");
  const [kmIn, setKmIn] = useState("");
  const [dieselConsumed, setDieselConsumed] = useState("");
  const [dieselPrice, setDieselPrice] = useState("");

  useEffect(() => {
    requestPermissions();
    getCurrentLocation();
    fetchOrderDetails();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchOrderDetails = async () => {
    try {
      const { data, error } = await supabase
        .from("delivery_orders")
        .select("order_number, km_out, start_latitude, start_longitude")
        .eq("id", id)
        .single();

      if (error) throw error;
      if (data) {
        setOrderNumber(data.order_number);
      }
    } catch (error) {
      console.error("Error fetching order details:", error);
    }
  };

  // Calculate distance between two GPS coordinates using Haversine formula
  const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number => {
    const R = 6371; // Radius of the Earth in kilometers
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c; // Distance in kilometers
    return distance;
  };

  const requestPermissions = async () => {
    const { status: cameraStatus } =
      await ImagePicker.requestCameraPermissionsAsync();
    const { status: locationStatus } =
      await Location.requestForegroundPermissionsAsync();

    if (cameraStatus !== "granted" || locationStatus !== "granted") {
      Alert.alert(
        "Permissions Required",
        "Camera and location permissions are required to complete delivery proof",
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
      console.error("Error getting location:", error);
      Alert.alert("Warning", "Could not get current location");
    }
  };

  const takePhoto = async () => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setPhotoUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error("Error taking photo:", error);
      Alert.alert("Error", "Failed to take photo");
    }
  };

  const takeDieselPhoto = async () => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setDieselPhotoUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error("Error taking diesel photo:", error);
      Alert.alert("Error", "Failed to take diesel photo");
    }
  };

  const takeKmInPhoto = async () => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setKmInPhotoUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error("Error taking KM In photo:", error);
      Alert.alert("Error", "Failed to take odometer photo");
    }
  };

  const handleSignature = (signature: string) => {
    setSignatureData(signature);
    setShowSignaturePad(false);
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const clearSignature = () => {
    setSignatureData(null);
    if (signatureRef.current) {
      signatureRef.current.clearSignature();
    }
  };

  const validateForm = () => {
    if (!photoUri) {
      Alert.alert("Error", "Please take a delivery photo");
      return false;
    }
    if (!signatureData) {
      Alert.alert("Error", "Please capture receiver signature");
      return false;
    }
    if (!receiverName.trim()) {
      Alert.alert("Error", "Please enter receiver name");
      return false;
    }
    if (!gpsCoords) {
      Alert.alert("Error", "GPS coordinates are required");
      return false;
    }
    if (!kmInPhotoUri) {
      Alert.alert("Error", "Please take a photo of the odometer (KM In)");
      return false;
    }
    if (!kmIn.trim() || isNaN(parseFloat(kmIn)) || parseFloat(kmIn) <= 0) {
      Alert.alert("Error", "Please enter a valid odometer reading (KM In)");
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
          contentType: "image/jpeg",
          upsert: false,
        });

      if (error) throw error;
      return data.path;
    } catch (error) {
      console.error("Upload error:", error);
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
      const photoUploadPath = await uploadImage(
        photoUri!,
        "delivery-proofs",
        photoPath,
      );
      const { data: photoUrlData } = supabase.storage
        .from("delivery-proofs")
        .getPublicUrl(photoUploadPath);

      // Upload signature
      const signatureUploadPath = await uploadImage(
        signatureData!,
        "delivery-proofs",
        signaturePath,
      );
      const { data: signatureUrlData } = supabase.storage
        .from("delivery-proofs")
        .getPublicUrl(signatureUploadPath);

      // Upload diesel photo if provided
      let dieselPhotoUrl = null;
      if (dieselPhotoUri) {
        const dieselPhotoPath = `deliveries/${id}/diesel_${timestamp}.jpg`;
        const dieselUploadPath = await uploadImage(
          dieselPhotoUri,
          "delivery-proofs",
          dieselPhotoPath,
        );
        const { data: dieselUrlData } = supabase.storage
          .from("delivery-proofs")
          .getPublicUrl(dieselUploadPath);
        dieselPhotoUrl = dieselUrlData.publicUrl;
      }

      // Upload KM In odometer photo
      let kmInPhotoUrl = null;
      if (kmInPhotoUri) {
        const kmInPhotoPath = `deliveries/${id}/odometer_in_${timestamp}.jpg`;
        const kmInUploadPath = await uploadImage(
          kmInPhotoUri,
          "delivery-proofs",
          kmInPhotoPath,
        );
        const { data: kmInUrlData } = supabase.storage
          .from("delivery-proofs")
          .getPublicUrl(kmInUploadPath);
        kmInPhotoUrl = kmInUrlData.publicUrl;
      }

      // Calculate derived values
      const kmInValue = kmIn.trim() ? parseFloat(kmIn) : null;
      const dieselConsumedValue = dieselConsumed.trim()
        ? parseFloat(dieselConsumed)
        : null;
      const dieselPriceValue = dieselPrice.trim()
        ? parseFloat(dieselPrice)
        : null;

      // Get start GPS coordinates from database to calculate distance
      const { data: orderData } = await supabase
        .from("delivery_orders")
        .select("km_out, start_latitude, start_longitude")
        .eq("id", id)
        .single();

      // Calculate kilometers from GPS coordinates (Haversine formula)
      let kilometers = null;
      if (
        orderData?.start_latitude &&
        orderData?.start_longitude &&
        gpsCoords
      ) {
        kilometers = calculateDistance(
          orderData.start_latitude,
          orderData.start_longitude,
          gpsCoords.latitude,
          gpsCoords.longitude,
        );
      }

      const totalDieselCost =
        dieselConsumedValue && dieselPriceValue
          ? dieselConsumedValue * dieselPriceValue
          : null;
      const totalExpense = totalDieselCost; // Total expense equals diesel cost
      const kmPerLiter =
        kilometers && dieselConsumedValue && dieselConsumedValue > 0
          ? kilometers / dieselConsumedValue
          : null;

      // Update delivery order
      const { error } = await supabase
        .from("delivery_orders")
        .update({
          status: "DELIVERED",
          delivered_at: new Date().toISOString(),
          time_in: new Date().toISOString(),
          receiver_name: receiverName.trim(),
          receiver_signature_url: signatureUrlData.publicUrl,
          delivery_photo_url: photoUrlData.publicUrl,
          diesel_proof_url: dieselPhotoUrl,
          km_in_photo_url: kmInPhotoUrl,
          gps_latitude: gpsCoords!.latitude,
          gps_longitude: gpsCoords!.longitude,
          end_latitude: gpsCoords!.latitude,
          end_longitude: gpsCoords!.longitude,
          delivery_notes_agent: deliveryNotes.trim() || null,
          km_in: kmInValue,
          diesel_consumed: dieselConsumedValue,
          diesel_price: dieselPriceValue,
          total_diesel_cost: totalDieselCost,
          total_expense: totalExpense,
          kilometers: kilometers,
          km_per_liter: kmPerLiter,
        })
        .eq("id", id);

      if (error) throw error;

      // Navigate to success screen
      router.replace({
        pathname: "/delivery/success",
        params: {
          orderNumber: orderNumber,
          receiverName: receiverName.trim(),
        },
      });
    } catch (error: any) {
      console.error("Error completing delivery:", error);
      Alert.alert("Error", error.message || "Failed to complete delivery");
    } finally {
      setLoading(false);
    }
  };

  return (
    <YStack flex={1} backgroundColor="#f9fafb">
      {/* Header */}
      <LinearGradient
        colors={["#1e5c44", "#2b805c"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          paddingTop: 48,
          paddingBottom: 24,
          paddingHorizontal: 20,
          shadowColor: "#000",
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
              backgroundColor: "rgba(255,255,255,0.25)",
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.3)",
            }}
            activeOpacity={0.7}
          >
            <ArrowLeft size={24} color="white" />
          </TouchableOpacity>
          <YStack flex={1}>
            <Text
              fontSize={26}
              fontWeight="900"
              color="white"
              letterSpacing={-0.5}
            >
              Proof of Delivery
            </Text>
            <Text fontSize={15} color="rgba(255,255,255,0.95)" fontWeight="500">
              Complete delivery confirmation
            </Text>
          </YStack>
        </XStack>
      </LinearGradient>

      {showSignaturePad ? (
        <YStack flex={1} backgroundColor="white">
          <YStack
            padding="$4"
            borderBottomWidth={1}
            borderBottomColor="#e5e7eb"
          >
            <Text fontSize="$5" fontWeight="700" color="#111827">
              Sign Below
            </Text>
            <Text fontSize="$3" color="#6b7280" marginTop="$1">
              Receiver&apos;s signature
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
          <YStack
            padding="$4"
            gap="$3"
            borderTopWidth={1}
            borderTopColor="#e5e7eb"
          >
            <Button
              backgroundColor={PRIMARY_GREEN}
              onPress={() => signatureRef.current?.readSignature()}
              height={58}
              borderRadius={14}
              pressStyle={{ opacity: 0.8, scale: 0.98 }}
              style={{
                shadowColor: PRIMARY_GREEN,
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.3,
                shadowRadius: 6,
                elevation: 5,
              }}
            >
              <Text
                color="white"
                fontWeight="800"
                fontSize={17}
                letterSpacing={-0.3}
              >
                Save Signature
              </Text>
            </Button>
            <Button
              variant="outlined"
              onPress={() => setShowSignaturePad(false)}
              height={52}
              borderRadius={14}
              pressStyle={{ opacity: 0.8, scale: 0.98 }}
            >
              <Text fontWeight="700" fontSize={16}>
                Cancel
              </Text>
            </Button>
          </YStack>
        </YStack>
      ) : (
        <ScrollView style={{ flex: 1 }}>
          <YStack padding="$4" gap="$4" paddingBottom="$32">
            {/* Delivery Photo */}
            <YStack
              backgroundColor="white"
              padding={20}
              borderRadius={18}
              borderWidth={0}
              gap="$3"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.1,
                shadowRadius: 8,
                elevation: 5,
              }}
            >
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
                    style={{ width: "100%", height: 200, borderRadius: 8 }}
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
                    <Text fontWeight="700" fontSize="$4">
                      Retake Photo
                    </Text>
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
                  <Text color="white" fontWeight="700" fontSize="$5">
                    Take Photo
                  </Text>
                </Button>
              )}
            </YStack>

            {/* Signature */}
            <YStack
              backgroundColor="white"
              padding={20}
              borderRadius={18}
              borderWidth={0}
              gap="$3"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.1,
                shadowRadius: 8,
                elevation: 5,
              }}
            >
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
                    style={{
                      width: "100%",
                      height: 150,
                      borderRadius: 8,
                      backgroundColor: "#f9fafb",
                    }}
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
                    <Text fontWeight="700" fontSize="$4">
                      Recapture Signature
                    </Text>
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
                  <Text color="white" fontWeight="700" fontSize="$5">
                    Capture Signature
                  </Text>
                </Button>
              )}
            </YStack>

            {/* Receiver Name */}
            <YStack
              backgroundColor="white"
              padding={20}
              borderRadius={18}
              borderWidth={0}
              gap="$3"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.1,
                shadowRadius: 8,
                elevation: 5,
              }}
            >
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
            <YStack
              backgroundColor="white"
              padding={20}
              borderRadius={18}
              borderWidth={0}
              gap="$3"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.1,
                shadowRadius: 8,
                elevation: 5,
              }}
            >
              <XStack alignItems="center" gap="$2">
                <MapPin size={20} color={PRIMARY_GREEN} />
                <Text fontSize="$5" fontWeight="900" color="#111827">
                  GPS Location
                </Text>
              </XStack>
              {gpsCoords ? (
                <YStack gap="$2">
                  <XStack justifyContent="space-between">
                    <Text fontSize="$3" color="#6b7280" fontWeight="600">
                      Latitude:
                    </Text>
                    <Text fontSize="$4" fontWeight="700" color="#374151">
                      {gpsCoords.latitude.toFixed(6)}
                    </Text>
                  </XStack>
                  <XStack justifyContent="space-between">
                    <Text fontSize="$3" color="#6b7280" fontWeight="600">
                      Longitude:
                    </Text>
                    <Text fontSize="$4" fontWeight="700" color="#374151">
                      {gpsCoords.longitude.toFixed(6)}
                    </Text>
                  </XStack>
                  <Text fontSize="$2" color="#10b981" marginTop="$2">
                    Distance will be automatically calculated from GPS
                    coordinates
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
            <YStack
              backgroundColor="white"
              padding={20}
              borderRadius={18}
              borderWidth={0}
              gap="$3"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.1,
                shadowRadius: 8,
                elevation: 5,
              }}
            >
              <XStack alignItems="center" gap="$2">
                <ImageIcon size={20} color={PRIMARY_GREEN} />
                <Text fontSize="$5" fontWeight="900" color="#111827">
                  Diesel Proof (Optional)
                </Text>
              </XStack>
              <Text fontSize="$3" color="#6b7280" lineHeight={20}>
                Take a photo of fuel gauge or receipt as proof of diesel
                consumption
              </Text>
              {dieselPhotoUri ? (
                <YStack gap="$3">
                  <RNImage
                    source={{ uri: dieselPhotoUri }}
                    style={{ width: "100%", height: 200, borderRadius: 8 }}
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
                    <Text fontWeight="700" fontSize="$4">
                      Retake Diesel Photo
                    </Text>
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
                  <Text color="white" fontWeight="700" fontSize="$5">
                    Take Diesel Photo
                  </Text>
                </Button>
              )}
            </YStack>

            {/* Trip & Financial Information */}
            <YStack
              backgroundColor="white"
              padding={20}
              borderRadius={18}
              borderWidth={0}
              gap="$3"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.1,
                shadowRadius: 8,
                elevation: 5,
              }}
            >
              <Text
                fontSize="$6"
                fontWeight="900"
                color={PRIMARY_GREEN}
                marginBottom="$2"
              >
                Trip & Financial Information
              </Text>

              {/* KM In */}
              <YStack gap="$2">
                <XStack alignItems="center" gap="$2">
                  <Gauge size={18} color={PRIMARY_GREEN} />
                  <Text fontSize="$4" fontWeight="700" color="#111827">
                    Odometer Reading (KM In) *
                  </Text>
                </XStack>
                <Input
                  placeholder="Enter odometer reading when returned"
                  value={kmIn}
                  onChangeText={setKmIn}
                  keyboardType="decimal-pad"
                  backgroundColor="#f9fafb"
                  borderColor="#e5e7eb"
                  borderWidth={1}
                  borderRadius="$4"
                  fontSize="$4"
                  height={52}
                  paddingHorizontal="$4"
                />
              </YStack>

              {/* KM In Odometer Photo */}
              <YStack gap="$2">
                <XStack alignItems="center" gap="$2">
                  <Camera size={18} color={PRIMARY_GREEN} />
                  <Text fontSize="$4" fontWeight="700" color="#111827">
                    Odometer Photo (KM In) *
                  </Text>
                </XStack>
                {kmInPhotoUri ? (
                  <YStack gap="$3">
                    <RNImage
                      source={{ uri: kmInPhotoUri }}
                      style={{ width: "100%", height: 180, borderRadius: 8 }}
                      resizeMode="cover"
                    />
                    <Button
                      variant="outlined"
                      onPress={takeKmInPhoto}
                      icon={<Camera size={16} />}
                      height={48}
                      borderRadius="$4"
                      pressStyle={{ opacity: 0.8, scale: 0.98 }}
                    >
                      <Text fontWeight="700" fontSize="$3">
                        Retake Odometer Photo
                      </Text>
                    </Button>
                  </YStack>
                ) : (
                  <Button
                    backgroundColor={PRIMARY_GREEN}
                    onPress={takeKmInPhoto}
                    icon={<Camera size={20} color="white" />}
                    height={52}
                    borderRadius="$4"
                    pressStyle={{ opacity: 0.8, scale: 0.98 }}
                  >
                    <Text color="white" fontWeight="700" fontSize="$4">
                      Take Odometer Photo
                    </Text>
                  </Button>
                )}
                <Text fontSize="$2" color="#64748b">
                  Take a clear photo of your vehicle&apos;s odometer display
                  upon return
                </Text>
              </YStack>

              {/* Diesel Consumed */}
              <YStack gap="$2">
                <XStack alignItems="center" gap="$2">
                  <Fuel size={18} color={PRIMARY_GREEN} />
                  <Text fontSize="$4" fontWeight="700" color="#111827">
                    Diesel Consumed (Liters)
                  </Text>
                </XStack>
                <Input
                  placeholder="Enter liters of diesel used"
                  value={dieselConsumed}
                  onChangeText={setDieselConsumed}
                  keyboardType="decimal-pad"
                  backgroundColor="#f9fafb"
                  borderColor="#e5e7eb"
                  borderWidth={1}
                  borderRadius="$4"
                  fontSize="$4"
                  height={52}
                  paddingHorizontal="$4"
                />
              </YStack>

              {/* Diesel Price */}
              <YStack gap="$2">
                <XStack alignItems="center" gap="$2">
                  <DollarSign size={18} color={PRIMARY_GREEN} />
                  <Text fontSize="$4" fontWeight="700" color="#111827">
                    Diesel Price (₱/Liter)
                  </Text>
                </XStack>
                <Input
                  placeholder="Enter price per liter"
                  value={dieselPrice}
                  onChangeText={setDieselPrice}
                  keyboardType="decimal-pad"
                  backgroundColor="#f9fafb"
                  borderColor="#e5e7eb"
                  borderWidth={1}
                  borderRadius="$4"
                  fontSize="$4"
                  height={52}
                  paddingHorizontal="$4"
                />
                <Text fontSize="$2" color="#64748b">
                  Total expense will be calculated as: Diesel Consumed × Diesel
                  Price
                </Text>
              </YStack>
            </YStack>

            {/* Delivery Notes */}
            <YStack
              backgroundColor="white"
              padding={20}
              borderRadius={18}
              borderWidth={0}
              gap="$3"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.1,
                shadowRadius: 8,
                elevation: 5,
              }}
            >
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
            <YStack
              backgroundColor="white"
              padding={20}
              borderRadius={18}
              borderWidth={0}
              marginTop="$2"
              style={{
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.1,
                shadowRadius: 8,
                elevation: 5,
              }}
            >
              <Button
                backgroundColor={PRIMARY_GREEN}
                onPress={handleSubmit}
                disabled={loading}
                icon={
                  loading ? undefined : <CheckCircle size={26} color="white" />
                }
                height={62}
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
                  <Spinner color="white" size="large" />
                ) : (
                  <Text
                    color="white"
                    fontWeight="900"
                    fontSize={19}
                    letterSpacing={-0.3}
                  >
                    Complete Delivery
                  </Text>
                )}
              </Button>
            </YStack>
          </YStack>
        </ScrollView>
      )}
    </YStack>
  );
}
