import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import {
  ArrowLeft,
  CheckCircle2,
  CircleCheckBig,
  Clock,
  Fingerprint,
  LogIn,
  LogOut,
  MapPin,
  Wifi,
  WifiOff,
} from "@tamagui/lucide-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as LocalAuthentication from "expo-local-authentication";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Card, Spinner, Text, XStack, YStack } from "tamagui";
import { supabase } from "../../lib/supabase";
import {
  checkAndAutoClockOut,
  startAutoClockOutMonitoring,
  stopAutoClockOutMonitoring,
} from "../../services/autoClockOut";
import {
  forceSyncNow,
  getQueueSize,
  startGPSTracking,
  startPeriodicSync,
  stopGPSTracking,
  stopPeriodicSync,
} from "../../services/gpsTracking";

const THEME = {
  primary: "#58a375",
  primaryDark: "#3d6b4f",
  primaryLight: "#7bc59d",
  secondary: "#1a1817",
  success: "#10b981",
  error: "#ef4444",
  warning: "#f59e0b",
  background: "#f8f9fa",
  cardBg: "#ffffff",
  textPrimary: "#1f2937",
  textSecondary: "#6b7280",
};

interface AttendanceRecord {
  id?: string;
  user_id: string;
  work_date: string;
  clock_in_time: string;
  clock_out_time?: string;
  clock_in_lat?: number;
  clock_in_long?: number;
  clock_out_lat?: number;
  clock_out_long?: number;
  selfie_url?: string;
  updated_at?: string;
}

export default function ShiftHoursScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [todayAttendance, setTodayAttendance] =
    useState<AttendanceRecord | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [location, setLocation] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
  } | null>(null);
  const [locationAddress, setLocationAddress] = useState<string>("");
  const [isOnline, setIsOnline] = useState(true);
  const [userId, setUserId] = useState<string>("");
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [gpsQueueSize, setGpsQueueSize] = useState(0);
  const [lastOnlineState, setLastOnlineState] = useState(true);
  const [initializing, setInitializing] = useState(true);
  const [autoClockOutInterval, setAutoClockOutInterval] =
    useState<NodeJS.Timeout | null>(null);

  useEffect(() => {
    initialize();
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);

    // Update GPS queue size every 5 seconds
    const queueTimer = setInterval(async () => {
      const size = await getQueueSize();
      setGpsQueueSize(size);
    }, 5000);

    // Start periodic sync for GPS points
    startPeriodicSync();

    // Listen for network changes and auto-sync when internet returns
    const unsubscribe = NetInfo.addEventListener((state) => {
      const isOnlineNow = state.isConnected ?? false;

      // If we just came back online and have queued GPS points, sync them
      if (!lastOnlineState && isOnlineNow && gpsQueueSize > 0) {
        console.log("🌐 Internet restored! Auto-syncing GPS points...");
        forceSyncNow().then((success) => {
          if (success) {
            console.log("✅ Auto-sync completed");
          }
        });
      }

      setLastOnlineState(isOnlineNow);
      setIsOnline(isOnlineNow);
    });

    return () => {
      clearInterval(timer);
      clearInterval(queueTimer);
      stopPeriodicSync();
      unsubscribe();
      if (autoClockOutInterval) {
        stopAutoClockOutMonitoring(autoClockOutInterval);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initialize = async () => {
    try {
      setInitializing(true);
      setLoading(true);

      // STEP 1: Load user ID from cache
      const cachedUserId = await AsyncStorage.getItem("cached_user_id");
      const today = new Date().toISOString().split("T")[0];

      let userIntId: string | null = cachedUserId;

      // STEP 2: Run independent operations in parallel
      const [netInfo] = await Promise.all([
        NetInfo.fetch(),
        Promise.all([
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
        ])
          .then(([compatible, enrolled]) => {
            setBiometricAvailable(compatible && enrolled);
            return true;
          })
          .catch(() => false),
        // Start location and permissions in background
        requestPermissions().catch(() => {}),
        getCurrentLocation().catch(() => {}),
      ]);

      const isConnected = netInfo.isConnected;

      // STEP 3: Try to sync with server if online
      if (isConnected) {
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();

          if (session?.user) {
            const { data: profile } = await supabase
              .from("users")
              .select("id")
              .eq("email", session.user.email)
              .single();

            if (profile) {
              const newUserId = profile.id.toString();
              userIntId = newUserId;
              setUserId(newUserId);
              await AsyncStorage.setItem("cached_user_id", newUserId);
              setIsOnline(true);

              // Load fresh attendance data
              await loadTodayAttendance(newUserId);

              // Check for auto clock-out at 5:30 PM
              const autoClockOutResult = await checkAndAutoClockOut(newUserId);
              if (autoClockOutResult.clockedOut) {
                console.log("⏰ User was auto-clocked out at 5:30 PM");
                // Reload attendance to show the updated status
                await loadTodayAttendance(newUserId);
              }
            }
          }
        } catch (err) {
          // Load from cache if online fetch fails
          console.log("Error fetching session:", err);
          setIsOnline(false);
          if (cachedUserId && cachedUserId !== null) {
            setUserId(cachedUserId);
            userIntId = cachedUserId;
            const cachedAttendance = await AsyncStorage.getItem(
              `attendance_${today}`,
            );
            if (cachedAttendance) {
              setTodayAttendance(JSON.parse(cachedAttendance));
            }
          }
        }
      } else {
        // Load from cache when offline
        setIsOnline(false);
        if (cachedUserId && cachedUserId !== null) {
          setUserId(cachedUserId);
          userIntId = cachedUserId;
          const cachedAttendance = await AsyncStorage.getItem(
            `attendance_${today}`,
          );
          if (cachedAttendance) {
            setTodayAttendance(JSON.parse(cachedAttendance));
          }
        }
      }

      // Validate we have user ID
      if (!userIntId) {
        Alert.alert("Error", "Please login first");
        router.replace("/");
      }
    } catch (error) {
      console.error("Initialization error:", error);
      setIsOnline(false);
    } finally {
      setLoading(false);
      setInitializing(false);
    }
  };

  // Calculate distance between two GPS coordinates (in kilometers)
  const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number => {
    const R = 6371; // Radius of Earth in kilometers
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const requestPermissions = async () => {
    try {
      const { status: locationStatus } =
        await Location.requestForegroundPermissionsAsync();

      if (locationStatus !== "granted") {
        Alert.alert(
          "Permissions Required",
          "Please enable Location permissions for shift hours tracking.",
        );
      }
    } catch (error) {
      console.error("Permission error:", error);
    }
  };

  const getCurrentLocation = async () => {
    try {
      const { coords, mocked } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      // ANTI-CHEAT: Check for mock location (GPS spoofing)
      if (Platform.OS === "android" && mocked) {
        Alert.alert(
          "Mock Location Detected",
          "Please disable mock location/GPS spoofing apps to use shift hours. This is required for accurate attendance tracking.",
          [{ text: "OK" }],
        );
        return;
      }

      // ANTI-CHEAT: Check location accuracy (must be within 50 meters)
      if (coords.accuracy && coords.accuracy > 50) {
        Alert.alert(
          "Poor GPS Accuracy",
          `GPS accuracy is ${coords.accuracy.toFixed(0)}m. Please move to an area with better GPS signal (accuracy should be under 50m).`,
          [{ text: "OK" }],
        );
        return;
      }

      setLocation({
        lat: coords.latitude,
        lng: coords.longitude,
        accuracy: coords.accuracy ?? undefined,
      });

      // Get human-readable address
      try {
        const addressResult = await Location.reverseGeocodeAsync({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });

        if (addressResult && addressResult.length > 0) {
          const addr = addressResult[0];
          const addressParts = [
            addr.name,
            addr.street,
            addr.district,
            addr.city,
            addr.region,
          ].filter(Boolean);

          setLocationAddress(addressParts.join(", ") || "Location detected");
        } else {
          setLocationAddress("Location detected");
        }
      } catch (geoError) {
        console.log("Geocoding error:", geoError);
        setLocationAddress(
          `${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}`,
        );
      }
    } catch (error) {
      console.error("Location error:", error);
      Alert.alert("Error", "Unable to get your location. Please enable GPS.");
    }
  };

  const loadTodayAttendance = async (uid: string) => {
    try {
      const today = new Date().toISOString().split("T")[0];

      // Always try to load from cache first
      const localData = await AsyncStorage.getItem(`attendance_${today}`);
      if (localData) {
        setTodayAttendance(JSON.parse(localData));
      }

      // Check network connectivity before attempting online query
      const netInfo = await NetInfo.fetch();

      if (!netInfo.isConnected) {
        // Offline - use cached data only
        setIsOnline(false);
        return;
      }

      // Online - try to fetch fresh data from Supabase
      try {
        const { data, error } = await supabase
          .from("attendance")
          .select("*")
          .eq("user_id", uid)
          .eq("work_date", today)
          .single();

        if (error && error.code !== "PGRST116") {
          // Error but not "no rows" - stay with cached data
          console.error("Error loading attendance:", error);
          setIsOnline(false);
        } else {
          // Successfully loaded from server
          setTodayAttendance(data);
          setIsOnline(true);

          // Update cache with fresh data
          if (data) {
            await AsyncStorage.setItem(
              `attendance_${today}`,
              JSON.stringify(data),
            );
          }
        }
      } catch (error) {
        // Network error - stay with cached data
        console.log("Network error, using cached data:", error);
        setIsOnline(false);
      }
    } catch (error) {
      console.error("Load attendance error:", error);
      setIsOnline(false);
    }
  };

  const authenticateUser = async (): Promise<boolean> => {
    try {
      if (!biometricAvailable) {
        return true; // Skip if biometric not available
      }

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Authenticate to record shift hours",
        fallbackLabel: "Use Passcode",
        disableDeviceFallback: false,
      });

      if (result.success) {
        return true;
      } else {
        Alert.alert("Authentication Failed", "Please try again.");
        return false;
      }
    } catch (error) {
      console.error("Authentication error:", error);
      return false;
    }
  };

  const handleClockIn = async () => {
    if (!location) {
      Alert.alert("Error", "Please wait for GPS location...");
      return;
    }

    if (todayAttendance?.clock_in_time) {
      Alert.alert("Already Clocked In", "You have already clocked in today.");
      return;
    }

    // Authenticate before clock in
    const authenticated = await authenticateUser();
    if (!authenticated) return;

    executeClockIn();
  };

  const executeClockIn = async () => {
    console.log("⏰ Execute Clock In called");
    setLoading(true);
    try {
      const today = new Date().toISOString().split("T")[0];
      const now = new Date().toISOString();
      console.log(
        "📅 Clock in - Date:",
        today,
        "Time:",
        now,
        "User ID:",
        userId,
      );

      const attendanceRecord: AttendanceRecord = {
        user_id: userId,
        work_date: today,
        clock_in_time: now,
        clock_in_lat: location?.lat,
        clock_in_long: location?.lng,
        updated_at: now,
      };

      console.log("📝 Inserting attendance record to Supabase...");
      const { data, error } = await supabase
        .from("attendance")
        .insert([attendanceRecord])
        .select()
        .single();

      console.log(
        "📊 Supabase response - Error:",
        error ? "YES" : "NO",
        "Data:",
        data ? "YES" : "NO",
      );

      if (error) {
        console.error("❌ Clock in error:", error);
        await AsyncStorage.setItem(
          `attendance_${today}`,
          JSON.stringify(attendanceRecord),
        );
        await AsyncStorage.setItem(
          "pending_clock_in",
          JSON.stringify(attendanceRecord),
        );
        setIsOnline(false);
        setTodayAttendance(attendanceRecord);
        Alert.alert(
          "Success (Offline)",
          "Clocked in successfully! Will sync when online.",
        );

        // Start GPS tracking even if offline
        const gpsStarted = await startGPSTracking(parseInt(userId), 0); // Use temp ID 0 for offline
        if (!gpsStarted) {
          Alert.alert(
            "Warning",
            "GPS tracking could not start. Please check permissions.",
          );
        }
      } else {
        setTodayAttendance(data);
        setIsOnline(true);

        // Start GPS tracking with actual attendance ID
        const attendanceId =
          typeof data.id === "string" ? parseInt(data.id) : data.id;
        console.log(
          "Starting GPS tracking - User ID:",
          userId,
          "Attendance ID:",
          attendanceId,
        );
        const gpsStarted = await startGPSTracking(
          parseInt(userId),
          attendanceId,
        );

        // Start auto clock-out monitoring at 5:30 PM
        const autoClockOutTimer = startAutoClockOutMonitoring(userId);
        setAutoClockOutInterval(autoClockOutTimer);
        console.log(
          "🕐 Auto clock-out monitoring started - will auto clock-out at 5:30 PM if forgotten",
        );

        if (gpsStarted) {
          Alert.alert(
            "Success",
            "Clocked in successfully! GPS tracking started.",
          );
        } else {
          Alert.alert(
            "Partial Success",
            "Clocked in but GPS tracking failed. Please check permissions.",
          );
        }
      }
    } catch (error) {
      console.error("Clock in error:", error);
      Alert.alert("Error", "Failed to clock in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleClockOut = async () => {
    if (!location) {
      Alert.alert("Error", "Please wait for GPS location...");
      return;
    }

    if (!todayAttendance?.clock_in_time) {
      Alert.alert("Not Clocked In", "You need to clock in first.");
      return;
    }

    if (todayAttendance?.clock_out_time) {
      Alert.alert("Already Clocked Out", "You have already clocked out today.");
      return;
    }

    // ANTI-CHEAT: Validate distance between clock-in and clock-out locations
    if (todayAttendance.clock_in_lat && todayAttendance.clock_in_long) {
      const distance = calculateDistance(
        todayAttendance.clock_in_lat,
        todayAttendance.clock_in_long,
        location.lat,
        location.lng,
      );

      // If moved more than 100km, show warning (possible location spoofing)
      if (distance > 100) {
        Alert.alert(
          "Unusual Location Change",
          `You've moved ${distance.toFixed(1)}km from your clock-in location. This seems unusual. Are you sure you want to clock out from this location?`,
          [
            { text: "Cancel", style: "cancel" },
            { text: "Continue", onPress: () => proceedWithClockOut() },
          ],
        );
        return;
      }
    }

    proceedWithClockOut();
  };

  const proceedWithClockOut = async () => {
    // Authenticate before clock out
    const authenticated = await authenticateUser();
    if (!authenticated) return;

    Alert.alert("Clock Out", "Are you sure you want to end your work day?", [
      { text: "Cancel", style: "cancel" },
      { text: "Clock Out", onPress: executeClockOut, style: "destructive" },
    ]);
  };

  const executeClockOut = async () => {
    setLoading(true);
    try {
      const now = new Date().toISOString();
      const today = new Date().toISOString().split("T")[0];

      const updateData = {
        clock_out_time: now,
        clock_out_lat: location?.lat,
        clock_out_long: location?.lng,
        updated_at: now,
      };

      if (todayAttendance?.id) {
        const { data, error } = await supabase
          .from("attendance")
          .update(updateData)
          .eq("id", todayAttendance.id)
          .select()
          .single();

        if (error) {
          console.error("Clock out error:", error);
          const updatedRecord = { ...todayAttendance, ...updateData };
          await AsyncStorage.setItem(
            `attendance_${today}`,
            JSON.stringify(updatedRecord),
          );
          await AsyncStorage.setItem(
            "pending_clock_out",
            JSON.stringify(updatedRecord),
          );
          setTodayAttendance(updatedRecord);
          setIsOnline(false);

          // Stop GPS tracking
          await stopGPSTracking();
          Alert.alert(
            "Success (Offline)",
            "Clocked out successfully! GPS tracking stopped. Will sync when online.",
          );
        } else {
          setTodayAttendance(data);
          setIsOnline(true);

          // Stop GPS tracking
          await stopGPSTracking();
          Alert.alert(
            "Success",
            "Clocked out successfully! GPS tracking stopped.",
          );
        }
      } else {
        const updatedRecord = {
          ...todayAttendance,
          ...updateData,
        } as AttendanceRecord;
        await AsyncStorage.setItem(
          `attendance_${today}`,
          JSON.stringify(updatedRecord),
        );
        setTodayAttendance(updatedRecord);
        Alert.alert(
          "Success (Offline)",
          "Clocked out successfully! Will sync when online.",
        );
      }
    } catch (error) {
      console.error("Clock out error:", error);
      Alert.alert("Error", "Failed to clock out. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const getWorkDuration = () => {
    if (!todayAttendance?.clock_in_time) return "0h 0m";

    const startTime = new Date(todayAttendance.clock_in_time);
    const endTime = todayAttendance.clock_out_time
      ? new Date(todayAttendance.clock_out_time)
      : currentTime;

    const diff = endTime.getTime() - startTime.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    // Debug logging
    console.log('⏱️ Duration Calculation:');
    console.log('  Clock In (stored):', todayAttendance.clock_in_time);
    console.log('  Clock In (parsed):', startTime.toISOString(), '/', startTime.toLocaleTimeString());
    console.log('  Clock Out (stored):', todayAttendance.clock_out_time || 'Not clocked out');
    console.log('  End Time (parsed):', endTime.toISOString(), '/', endTime.toLocaleTimeString());
    console.log('  Current Time:', currentTime.toISOString(), '/', currentTime.toLocaleTimeString());
    console.log('  Difference (ms):', diff);
    console.log('  Duration:', `${hours}h ${minutes}m`);

    return `${hours}h ${minutes}m`;
  };

  // Initial loading screen - show while app is initializing
  if (initializing) {
    return (
      <YStack
        flex={1}
        justifyContent="center"
        alignItems="center"
        backgroundColor={THEME.background}
      >
        <LinearGradient
          colors={[THEME.primary, THEME.primaryDark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: 100,
            height: 100,
            borderRadius: 50,
            justifyContent: "center",
            alignItems: "center",
            marginBottom: 20,
          }}
        >
          <Clock size={48} color="#ffffff" />
        </LinearGradient>
        <Spinner size="large" color={THEME.primary} />
        <Text
          marginTop="$4"
          color={THEME.textSecondary}
          fontSize="$5"
          fontWeight="600"
        >
          Loading Shift Hours...
        </Text>
        <Text
          marginTop="$2"
          color={THEME.textSecondary}
          fontSize="$3"
          opacity={0.7}
        >
          Please wait
        </Text>
      </YStack>
    );
  }

  // Action loading (clock in/out) - overlay on existing UI
  if (loading) {
    return (
      <YStack
        flex={1}
        justifyContent="center"
        alignItems="center"
        backgroundColor={THEME.background}
      >
        <Spinner size="large" color={THEME.primary} />
        <Text marginTop="$4" color={THEME.textSecondary} fontSize="$5">
          Processing...
        </Text>
      </YStack>
    );
  }

  const isClockedIn =
    todayAttendance?.clock_in_time && !todayAttendance?.clock_out_time;
  const isClockedOut = todayAttendance?.clock_out_time;

  return (
    <YStack flex={1} backgroundColor={THEME.background}>
      {/* Header with Gradient */}
      <LinearGradient
        colors={[THEME.primary, THEME.primaryDark]}
        style={{
          paddingTop: insets.top + 16,
          paddingHorizontal: 16,
          paddingBottom: 20,
        }}
      >
        {/* Back Button */}
        <TouchableOpacity
          style={[styles.backButton, { top: insets.top + 16 }]}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <ArrowLeft size={24} color="#ffffff" />
        </TouchableOpacity>

        <XStack alignItems="center" justifyContent="center" marginBottom="$4">
          <Text color="#ffffff" fontSize="$7" fontWeight="700">
            Shift Hours
          </Text>
        </XStack>

        {/* Connection Status */}
        <XStack
          alignItems="center"
          justifyContent="center"
          gap="$2"
          marginBottom="$2"
        >
          {isOnline ? (
            <>
              <Wifi size={18} color="#10b981" />
              <Text color="rgba(255,255,255,0.8)" fontSize="$2">
                Online
              </Text>
            </>
          ) : (
            <>
              <WifiOff size={18} color="#ef4444" />
              <Text color="rgba(255,255,255,0.8)" fontSize="$2">
                Offline
              </Text>
            </>
          )}
        </XStack>

        {/* Current Time in Header */}
        <YStack alignItems="center" paddingVertical="$3">
          <Text color="rgba(255,255,255,0.8)" fontSize="$3" marginBottom="$1">
            {currentTime.toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </Text>
          <Text
            color="#ffffff"
            fontSize="$9"
            fontWeight="900"
            letterSpacing={1}
          >
            {currentTime.toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
            })}
          </Text>
        </YStack>
      </LinearGradient>

      <ScrollView contentContainerStyle={{ padding: 16 }}>
        {/* Status Card with Enhanced Design */}
        <Card
          backgroundColor={
            isClockedIn
              ? THEME.success
              : isClockedOut
                ? THEME.primary
                : THEME.cardBg
          }
          padding="$5"
          marginBottom="$4"
          borderRadius="$5"
          borderWidth={isClockedIn || isClockedOut ? 0 : 1}
          borderColor="$gray4"
        >
          <YStack alignItems="center" gap="$3">
            {isClockedIn ? (
              <>
                <CheckCircle2 size={56} color="#ffffff" strokeWidth={2.5} />
                <Text
                  fontSize="$6"
                  fontWeight="800"
                  color="#ffffff"
                  textAlign="center"
                >
                  Currently Working
                </Text>
                <Text
                  fontSize="$4"
                  color="rgba(255,255,255,0.9)"
                  textAlign="center"
                >
                  You&apos;re clocked in for the day
                </Text>
              </>
            ) : isClockedOut ? (
              <>
                <CircleCheckBig size={56} color="#ffffff" strokeWidth={2.5} />
                <Text
                  fontSize="$6"
                  fontWeight="800"
                  color="#ffffff"
                  textAlign="center"
                >
                  Work Day Completed
                </Text>
                <Text
                  fontSize="$4"
                  color="rgba(255,255,255,0.9)"
                  textAlign="center"
                >
                  Great job today!
                </Text>
              </>
            ) : (
              <>
                <Clock size={56} color={THEME.primary} strokeWidth={2.5} />
                <Text
                  fontSize="$6"
                  fontWeight="800"
                  color={THEME.textPrimary}
                  textAlign="center"
                >
                  Ready to Start
                </Text>
                <Text
                  fontSize="$4"
                  color={THEME.textSecondary}
                  textAlign="center"
                >
                  Clock in when you&apos;re ready
                </Text>
              </>
            )}
          </YStack>
        </Card>

        {/* Today's Summary - Enhanced Design */}
        {todayAttendance?.clock_in_time && (
          <Card
            backgroundColor={THEME.cardBg}
            padding="$5"
            marginBottom="$4"
            borderRadius="$5"
            borderWidth={1}
            borderColor="$gray4"
          >
            <Text
              fontSize="$6"
              fontWeight="700"
              marginBottom="$4"
              color={THEME.textPrimary}
            >
              Today&apos;s Summary
            </Text>

            <YStack gap="$4">
              <XStack justifyContent="space-between" alignItems="center">
                <XStack alignItems="center" gap="$2">
                  <LogIn size={20} color={THEME.success} />
                  <Text
                    color={THEME.textSecondary}
                    fontSize="$4"
                    fontWeight="500"
                  >
                    Clock In
                  </Text>
                </XStack>
                <Text fontWeight="700" color={THEME.textPrimary} fontSize="$5">
                  {new Date(todayAttendance.clock_in_time).toLocaleTimeString(
                    [],
                    {
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                    },
                  )}
                </Text>
              </XStack>

              {todayAttendance.clock_out_time && (
                <XStack justifyContent="space-between" alignItems="center">
                  <XStack alignItems="center" gap="$2">
                    <LogOut size={20} color={THEME.error} />
                    <Text
                      color={THEME.textSecondary}
                      fontSize="$4"
                      fontWeight="500"
                    >
                      Clock Out
                    </Text>
                  </XStack>
                  <Text
                    fontWeight="700"
                    color={THEME.textPrimary}
                    fontSize="$5"
                  >
                    {new Date(
                      todayAttendance.clock_out_time,
                    ).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                    })}
                  </Text>
                </XStack>
              )}

              <Card
                backgroundColor={THEME.primary}
                padding="$3"
                borderRadius="$3"
              >
                <XStack justifyContent="space-between" alignItems="center">
                  <XStack alignItems="center" gap="$2">
                    <Clock size={20} color="#ffffff" />
                    <Text color="#ffffff" fontSize="$4" fontWeight="600">
                      Duration
                    </Text>
                  </XStack>
                  <Text fontWeight="800" color="#ffffff" fontSize="$6">
                    {getWorkDuration()}
                  </Text>
                </XStack>
              </Card>

              {location && (
                <YStack gap="$1" paddingTop="$2">
                  <XStack alignItems="center" gap="$2">
                    <MapPin size={18} color={THEME.primary} />
                    <Text
                      color={THEME.textSecondary}
                      fontSize="$3"
                      fontWeight="500"
                    >
                      Location
                    </Text>
                  </XStack>
                  <Text
                    fontWeight="600"
                    color={THEME.textPrimary}
                    fontSize="$3"
                    paddingLeft="$6"
                  >
                    {locationAddress ||
                      `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`}
                  </Text>
                </YStack>
              )}
            </YStack>
          </Card>
        )}

        {/* Biometric Info Card */}
        {biometricAvailable && !isClockedOut && (
          <Card
            backgroundColor="rgba(88,163,117,0.1)"
            borderColor={THEME.primary}
            borderWidth={1}
            padding="$4"
            marginBottom="$4"
            borderRadius="$4"
          >
            <XStack alignItems="center" gap="$3">
              <Fingerprint size={24} color={THEME.primary} />
              <YStack flex={1}>
                <Text fontSize="$4" fontWeight="600" color={THEME.primary}>
                  Biometric Security Enabled
                </Text>
                <Text fontSize="$2" color={THEME.textSecondary} marginTop="$1">
                  You&apos;ll be asked to authenticate before recording shift
                  hours
                </Text>
              </YStack>
            </XStack>
          </Card>
        )}

        {/* Enhanced Action Buttons */}
        {!isClockedOut && (
          <YStack gap="$3">
            {!isClockedIn ? (
              <Button
                size="$6"
                backgroundColor={THEME.primary}
                hoverStyle={{ backgroundColor: THEME.primaryDark }}
                pressStyle={{ backgroundColor: THEME.primaryDark, scale: 0.98 }}
                onPress={handleClockIn}
                disabled={loading || !location}
                borderRadius="$5"
                fontWeight="700"
                fontSize="$6"
                height={64}
                icon={<LogIn size={24} color="#ffffff" />}
              >
                <Text color="#ffffff" fontSize="$6" fontWeight="700">
                  {loading ? "Processing..." : "Clock In"}
                </Text>
              </Button>
            ) : (
              <Button
                size="$6"
                backgroundColor={THEME.error}
                hoverStyle={{ backgroundColor: "#dc2626" }}
                pressStyle={{ backgroundColor: "#dc2626", scale: 0.98 }}
                onPress={handleClockOut}
                disabled={loading || !location}
                borderRadius="$5"
                fontWeight="700"
                fontSize="$6"
                height={64}
                icon={<LogOut size={24} color="#ffffff" />}
              >
                <Text color="#ffffff" fontSize="$6" fontWeight="700">
                  {loading ? "Processing..." : "Clock Out"}
                </Text>
              </Button>
            )}

            {!location && (
              <Card
                backgroundColor={THEME.warning}
                padding="$3"
                borderRadius="$4"
              >
                <XStack alignItems="center" justifyContent="center" gap="$2">
                  <MapPin size={16} color="#ffffff" />
                  <Text color="#ffffff" fontSize="$3" fontWeight="600">
                    Waiting for GPS location...
                  </Text>
                </XStack>
              </Card>
            )}

            {!isOnline && (
              <Card
                backgroundColor={THEME.warning}
                padding="$3"
                borderRadius="$4"
              >
                <XStack alignItems="center" gap="$2" justifyContent="center">
                  <WifiOff size={16} color="#ffffff" />
                  <Text color="#ffffff" fontSize="$3" fontWeight="600">
                    Offline Mode - Will sync when online
                  </Text>
                </XStack>
              </Card>
            )}

            {/* GPS Status Info - Show queue status */}
            {isClockedIn && (
              <Card
                backgroundColor="#e0f2fe"
                padding="$3"
                borderRadius="$4"
                marginTop="$2"
              >
                <YStack gap="$2">
                  <XStack alignItems="center" justifyContent="space-between">
                    <Text color="#0369a1" fontSize="$3" fontWeight="600">
                      GPS Tracking: Active
                    </Text>
                    <Text color="#0369a1" fontSize="$2" fontWeight="600">
                      {gpsQueueSize} queued
                    </Text>
                  </XStack>
                  <Text color="#0369a1" fontSize="$1">
                    {gpsQueueSize > 0
                      ? isOnline
                        ? "🌐 Syncing GPS points automatically..."
                        : "📵 Offline - GPS points will sync when internet returns"
                      : "✓ All GPS points synced"}
                  </Text>
                </YStack>
              </Card>
            )}
          </YStack>
        )}
      </ScrollView>
    </YStack>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backButton: {
    position: "absolute",
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
});
