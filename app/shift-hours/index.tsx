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

interface AttendanceSession {
  id?: number;
  user_id: number;
  work_date: string;
  clock_in_time: string;
  clock_out_time?: string;
  clock_in_lat?: number;
  clock_in_long?: number;
  clock_out_lat?: number;
  clock_out_long?: number;
  duration_minutes?: number;
  auto_clocked_out?: boolean;
  updated_at?: string;
  is_offline?: boolean;
}

interface AttendanceSummary {
  id?: number;
  user_id: number;
  work_date: string;
  total_hours: number;
  total_sessions: number;
  first_clock_in: string;
  last_clock_out?: string;
}

export default function ShiftHoursScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [currentSession, setCurrentSession] = useState<AttendanceSession | null>(null);
  const [todaySessions, setTodaySessions] = useState<AttendanceSession[]>([]);
  const [todaySummary, setTodaySummary] = useState<AttendanceSummary | null>(null);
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

      // When coming back online: sync pending attendance then GPS points
      if (!lastOnlineState && isOnlineNow) {
        AsyncStorage.getItem("cached_user_id").then((cachedUid) => {
          if (cachedUid) syncPendingAttendance(cachedUid);
        });
        if (gpsQueueSize > 0) {
          console.log("🌐 Internet restored! Auto-syncing GPS points...");
          forceSyncNow().then((success) => {
            if (success) console.log("✅ GPS auto-sync completed");
          });
        }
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

              // Sync any pending offline attendance before loading fresh state
              await syncPendingAttendance(newUserId);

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
          }
        }
      } else {
        // Load from cache when offline
        setIsOnline(false);
        if (cachedUserId && cachedUserId !== null) {
          setUserId(cachedUserId);
          userIntId = cachedUserId;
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
      const phDateString = new Date().toLocaleString('en-US', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const [phMonth, phDay, phYear] = phDateString.split('/');
    const today = `${phYear}-${phMonth}-${phDay}`;

      // Always try to load from cache first
      const cachedSessions = await AsyncStorage.getItem(`attendance_sessions_${today}`);
      const cachedSummary = await AsyncStorage.getItem(`attendance_summary_${today}`);

      if (cachedSessions) {
        try {
          const sessions = JSON.parse(cachedSessions);
          setTodaySessions(sessions);
          // Use the most recent active session (sessions ordered ASC, so last = newest)
          const activeSessions = sessions.filter((s: AttendanceSession) => !s.clock_out_time);
          setCurrentSession(activeSessions.length > 0 ? activeSessions[activeSessions.length - 1] : null);
        } catch { /* corrupted cache — skip */ }
      }

      if (cachedSummary) {
        try { setTodaySummary(JSON.parse(cachedSummary)); } catch { /* corrupted cache */ }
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
        // Load all sessions for today
        const { data: sessionsData, error: sessionsError } = await supabase
          .from("attendance_sessions")
          .select("*")
          .eq("user_id", uid)
          .eq("work_date", today)
          .order("clock_in_time", { ascending: true });

        if (sessionsError && sessionsError.code !== "PGRST116") {
          console.error("Error loading sessions:", sessionsError);
          setIsOnline(false);
        } else if (sessionsData) {
          setIsOnline(true);

          // If there's an unsynced offline clock-in, merge it with server data
          // so it isn't silently discarded by this server fetch.
          const pendingClockInRaw = await AsyncStorage.getItem(`pending_clock_in_${uid}`);
          if (pendingClockInRaw) {
            try {
              const pendingSession: AttendanceSession = JSON.parse(pendingClockInRaw);
              const mergedSessions = [...sessionsData, pendingSession];
              setTodaySessions(mergedSessions);
              setCurrentSession(pendingSession);
            } catch { /* corrupted pending entry — ignore */ }
          } else {
            setTodaySessions(sessionsData);
            const activeSessions = sessionsData.filter((s) => !s.clock_out_time);
            setCurrentSession(activeSessions.length > 0 ? activeSessions[activeSessions.length - 1] : null);
            // Cache sessions only when there's no pending offline session
            await AsyncStorage.setItem(
              `attendance_sessions_${today}`,
              JSON.stringify(sessionsData),
            );
          }
        }

        // Load summary
        const { data: summaryData, error: summaryError } = await supabase
          .from("attendance_summary")
          .select("*")
          .eq("user_id", uid)
          .eq("work_date", today)
          .single();

        if (summaryError && summaryError.code !== "PGRST116") {
          console.error("Error loading summary:", summaryError);
        } else if (summaryData) {
          setTodaySummary(summaryData);

          // Cache summary
          await AsyncStorage.setItem(
            `attendance_summary_${today}`,
            JSON.stringify(summaryData),
          );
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

  const syncPendingAttendance = async (uid: string): Promise<void> => {
    const pendingClockInRaw = await AsyncStorage.getItem(`pending_clock_in_${uid}`);
    const pendingClockOutRaw = await AsyncStorage.getItem(`pending_clock_out_${uid}`);
    if (!pendingClockInRaw && !pendingClockOutRaw) return;

    console.log('🔄 Syncing pending offline attendance...');
    let realSessionId: number | null = null;

    if (pendingClockInRaw) {
      try {
        const { id: fakeId, is_offline, ...insertData } = JSON.parse(pendingClockInRaw);

        const { data, error } = await supabase
          .from('attendance_sessions')
          .insert([insertData])
          .select()
          .single();

        if (error) {
          console.error('❌ Failed to sync pending clock-in:', error);
          // Keep pending state — retry next time we come online
          return;
        }

        realSessionId = data.id;
        await AsyncStorage.removeItem(`pending_clock_in_${uid}`);
        console.log('✅ Pending clock-in synced, real ID:', realSessionId);

        // Replace the fake-ID entry in cache with the real session
        const phDateString = new Date().toLocaleString('en-US', {
          timeZone: 'Asia/Manila',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        });
        const [m, d, y] = phDateString.split('/');
        const cacheKey = `attendance_sessions_${y}-${m}-${d}`;
        const cached = await AsyncStorage.getItem(cacheKey);
        if (cached) {
          const sessions = JSON.parse(cached);
          const updated = sessions.map((s: AttendanceSession) =>
            s.id === fakeId ? data : s,
          );
          await AsyncStorage.setItem(cacheKey, JSON.stringify(updated));
        }
      } catch (err) {
        console.error('Error syncing pending clock-in:', err);
        return;
      }
    }

    if (pendingClockOutRaw) {
      try {
        const { session_id, is_session_offline, ...updateData } = JSON.parse(pendingClockOutRaw);
        // If the session was also offline, use the real ID we just synced above
        const idToUpdate = is_session_offline && realSessionId ? realSessionId : session_id;

        if (idToUpdate) {
          const { error } = await supabase
            .from('attendance_sessions')
            .update(updateData)
            .eq('id', idToUpdate);

          if (error) {
            console.error('❌ Failed to sync pending clock-out:', error);
          } else {
            await AsyncStorage.removeItem(`pending_clock_out_${uid}`);
            console.log('✅ Pending clock-out synced');
          }
        }
      } catch (err) {
        console.error('Error syncing pending clock-out:', err);
      }
    }

    // Reload fresh state from server now that pending items are synced
    await loadTodayAttendance(uid);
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

    if (currentSession) {
      Alert.alert("Already Clocked In", "You have an active session. Please clock out first.");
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
      const nowDate = new Date();

      // Get Philippine time (UTC+8) by adding 8 hours offset to UTC
      const phTimeString = nowDate.toLocaleString('en-US', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });

      // Parse the formatted string (e.g., "03/18/2026, 22:02:15")
      const [datePart, timePart] = phTimeString.split(', ');
      const [month, day, year] = datePart.split('/');
      const [hours, minutes, seconds] = timePart.split(':');
      const milliseconds = String(nowDate.getMilliseconds()).padStart(3, '0');

      const today = `${year}-${month}-${day}`;
      const now = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${milliseconds}`;

      console.log(
        "📅 Clock in - Date:",
        today,
        "Time:",
        now,
        "User ID:",
        userId,
      );

      const parsedUserId = parseInt(userId);
      if (isNaN(parsedUserId)) throw new Error('Invalid user ID — please log in again');

      const sessionRecord: Partial<AttendanceSession> = {
        user_id: parsedUserId,
        work_date: today,
        clock_in_time: now,
        clock_in_lat: location?.lat,
        clock_in_long: location?.lng,
      };

      console.log("📝 Inserting attendance session to Supabase...");
      const { data, error } = await supabase
        .from("attendance_sessions")
        .insert([sessionRecord])
        .select()
        .single();

      console.log(
        "📊 Supabase response - Error:",
        error ? "YES" : "NO",
        "Data:",
        data ? "YES" : "NO",
      );

      if (error) {
        console.error("❌ Clock in error (saving offline):", error);

        const tempSession: AttendanceSession = {
          ...sessionRecord,
          id: Date.now(),
          is_offline: true,
        } as AttendanceSession;
        await AsyncStorage.setItem(`pending_clock_in_${userId}`, JSON.stringify(tempSession));
        const updatedSessions = [...todaySessions, tempSession];
        setCurrentSession(tempSession);
        setTodaySessions(updatedSessions);
        await AsyncStorage.setItem(`attendance_sessions_${today}`, JSON.stringify(updatedSessions));
        setIsOnline(false);
        Alert.alert(
          "Saved Offline",
          "Attendance saved locally. It will sync automatically when you reconnect.",
        );

        // Start GPS tracking even if offline
        const gpsStarted = await startGPSTracking(parsedUserId, 0);
        if (!gpsStarted) {
          Alert.alert(
            "Warning",
            "GPS tracking could not start. Please check permissions.",
          );
        }
      } else {
        setIsOnline(true);
        setCurrentSession(data as AttendanceSession);

        // Write new session into cache BEFORE loadTodayAttendance reads it,
        // so the stale cache doesn't reset currentSession back to null
        const updatedSessions = [...todaySessions, data as AttendanceSession];
        await AsyncStorage.setItem(
          `attendance_sessions_${today}`,
          JSON.stringify(updatedSessions),
        );

        // Refresh attendance data from server
        await loadTodayAttendance(userId);

        // Re-assert: if loadTodayAttendance cleared currentSession (stale DB/RLS),
        // restore it from the INSERT response we know is valid
        setCurrentSession((prev) => prev ?? (data as AttendanceSession));

        // Update or create summary
        await updateAttendanceSummary(parsedUserId, today);

        // Start GPS tracking with actual session ID
        const sessionId = data.id;
        console.log(
          "Starting GPS tracking - User ID:",
          userId,
          "Session ID:",
          sessionId,
        );
        const gpsStarted = await startGPSTracking(parsedUserId, sessionId);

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

  const updateAttendanceSummary = async (userId: number, workDate: string) => {
    try {
      // Fetch all completed sessions for today
      const { data: sessions, error } = await supabase
        .from("attendance_sessions")
        .select("*")
        .eq("user_id", userId)
        .eq("work_date", workDate)
        .order("clock_in_time", { ascending: true });

      if (error || !sessions || sessions.length === 0) {
        console.error("Error fetching sessions for summary:", error);
        return;
      }

      // Calculate totals
      const completedSessions = sessions.filter((s) => s.clock_out_time);
      const totalMinutes = completedSessions.reduce(
        (sum, s) => sum + (s.duration_minutes || 0),
        0,
      );
      const totalHours = parseFloat((totalMinutes / 60).toFixed(2));

      const firstClockIn = sessions[0].clock_in_time;
      const lastSession = sessions[sessions.length - 1];
      const lastClockOut = lastSession.clock_out_time;

      // Upsert summary
      const summaryData = {
        user_id: userId,
        work_date: workDate,
        total_hours: totalHours,
        total_sessions: sessions.length,
        first_clock_in: firstClockIn,
        last_clock_out: lastClockOut,
      };

      const { data: updatedSummary, error: summaryError } = await supabase
        .from("attendance_summary")
        .upsert(summaryData, {
          onConflict: "user_id,work_date",
        })
        .select()
        .single();

      if (summaryError) {
        console.error("Error updating summary:", summaryError);
      } else {
        setTodaySummary(updatedSummary);

        // Cache summary
        await AsyncStorage.setItem(
          `attendance_summary_${workDate}`,
          JSON.stringify(updatedSummary),
        );
      }
    } catch (error) {
      console.error("Error in updateAttendanceSummary:", error);
    }
  };

  const handleClockOut = async () => {
    if (!location) {
      Alert.alert("Error", "Please wait for GPS location...");
      return;
    }

    if (!currentSession) {
      Alert.alert("Not Clocked In", "You need to clock in first.");
      return;
    }

    // ANTI-CHEAT: Validate distance between clock-in and clock-out locations
    if (currentSession.clock_in_lat && currentSession.clock_in_long) {
      const distance = calculateDistance(
        currentSession.clock_in_lat,
        currentSession.clock_in_long,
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
      const nowDate = new Date();

      // Get Philippine time (UTC+8) by adding 8 hours offset to UTC
      const phTimeString = nowDate.toLocaleString('en-US', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });

      // Parse the formatted string (e.g., "03/18/2026, 22:02:15")
      const [datePart, timePart] = phTimeString.split(', ');
      const [month, day, year] = datePart.split('/');
      const [hours, minutes, seconds] = timePart.split(':');
      const milliseconds = String(nowDate.getMilliseconds()).padStart(3, '0');

      const today = `${year}-${month}-${day}`;
      const now = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${milliseconds}`;

      // Calculate duration in minutes
      const clockInTime = new Date(
        currentSession!.clock_in_time.replace(" ", "T"),
      );
      const clockOutTime = nowDate;
      const durationMs = clockOutTime.getTime() - clockInTime.getTime();
      const durationMinutes = Math.floor(durationMs / (1000 * 60));

      // Calculate total distance from GPS points
      let totalDistance = 0;
      try {
        if (currentSession?.id) {
          const { data: gpsPoints } = await supabase
            .from("gps_tracking_session_points")
            .select("latitude, longitude")
            .eq("session_id", currentSession.id)
            .order("timestamp", { ascending: true });

          if (gpsPoints && gpsPoints.length > 1) {
            for (let i = 1; i < gpsPoints.length; i++) {
              const dist = calculateDistance(
                gpsPoints[i - 1].latitude,
                gpsPoints[i - 1].longitude,
                gpsPoints[i].latitude,
                gpsPoints[i].longitude,
              );
              totalDistance += dist;
            }
          }
        }
      } catch (distError) {
        console.error("Error calculating distance:", distError);
      }

      const updateData = {
        clock_out_time: now,
        clock_out_lat: location?.lat,
        clock_out_long: location?.lng,
        duration_minutes: durationMinutes,
        total_distance: totalDistance > 0 ? totalDistance : null,
      };

      if (currentSession?.id) {
        // If clocked in while offline the session has a fake Date.now() ID which
        // overflows PostgreSQL's INTEGER column. Skip the DB call and queue directly.
        if (currentSession.is_offline) {
          await AsyncStorage.setItem(
            `pending_clock_out_${userId}`,
            JSON.stringify({
              session_id: currentSession.id,
              is_session_offline: true,
              ...updateData,
            }),
          );
          setCurrentSession(null);
          setIsOnline(false);

          const updatedSession = { ...currentSession, ...updateData };
          const updatedSessions = todaySessions.map((s) =>
            s.id === currentSession.id ? updatedSession : s,
          );
          setTodaySessions(updatedSessions);
          await AsyncStorage.setItem(`attendance_sessions_${today}`, JSON.stringify(updatedSessions));

          await stopGPSTracking();
          Alert.alert(
            "Saved Offline",
            "Clocked out locally. Will sync automatically when you reconnect.",
          );
        } else {
        const { error } = await supabase
          .from("attendance_sessions")
          .update(updateData)
          .eq("id", currentSession.id);

        // Close any other stray active sessions for this user (handles duplicates
        // created by previous clock-in spam before that bug was fixed)
        const parsedUserIdForCleanup = parseInt(userId);
        if (!isNaN(parsedUserIdForCleanup)) {
          await supabase
            .from("attendance_sessions")
            .update({ clock_out_time: updateData.clock_out_time })
            .eq("user_id", parsedUserIdForCleanup)
            .is("clock_out_time", null);
        }

        if (error) {
          console.error("Clock out error (saving offline):", error);
          await AsyncStorage.setItem(
            `pending_clock_out_${userId}`,
            JSON.stringify({
              session_id: currentSession.id,
              is_session_offline: false,
              ...updateData,
            }),
          );
          setCurrentSession(null);
          setIsOnline(false);

          const updatedSession = { ...currentSession, ...updateData };
          const updatedSessions = todaySessions.map((s) =>
            s.id === currentSession.id ? updatedSession : s,
          );
          setTodaySessions(updatedSessions);
          await AsyncStorage.setItem(`attendance_sessions_${today}`, JSON.stringify(updatedSessions));

          await stopGPSTracking();
          Alert.alert(
            "Saved Offline",
            "Clocked out locally. Will sync automatically when you reconnect.",
          );
        } else {
          setIsOnline(true);

          // Immediately clear active session — don't wait for loadTodayAttendance
          setCurrentSession(null);

          // Write completed session into cache so loadTodayAttendance reads fresh data
          const completedSession = { ...currentSession, ...updateData };
          const updatedSessions = todaySessions.map((s) =>
            s.id === currentSession.id ? completedSession : s,
          );
          await AsyncStorage.setItem(
            `attendance_sessions_${today}`,
            JSON.stringify(updatedSessions),
          );

          // Stop GPS tracking
          await stopGPSTracking();

          // Update summary
          const parsedId = parseInt(userId);
          if (!isNaN(parsedId)) {
            await updateAttendanceSummary(parsedId, today);
          }

          // Refresh attendance data from server
          await loadTodayAttendance(userId);

          Alert.alert(
            "Success",
            "Clocked out successfully! GPS tracking stopped.",
          );
        }
        } // closes else (online path)
      }
    } catch (error) {
      console.error("Clock out error:", error);
      Alert.alert("Error", "Failed to clock out. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const getWorkDuration = () => {
    // If we have a summary with completed sessions, show that plus current session
    let totalMinutes = 0;

    // Add completed sessions from summary
    if (todaySummary && todaySummary.total_hours > 0) {
      totalMinutes = Math.floor(todaySummary.total_hours * 60);
    }

    // If there's a current active session, add its duration
    if (currentSession?.clock_in_time) {
      const parseTimestamp = (timeStr: string) => {
        if (timeStr.includes("T") || timeStr.includes("Z")) {
          return new Date(timeStr);
        } else {
          return new Date(timeStr.replace(" ", "T"));
        }
      };

      const startTime = parseTimestamp(currentSession.clock_in_time);
      const endTime = new Date();

      const diff = endTime.getTime() - startTime.getTime();
      const currentMinutes = Math.floor(diff / (1000 * 60));
      totalMinutes += currentMinutes;
    }

    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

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

  const isClockedIn = currentSession !== null;
  const hasWorkedToday = todaySessions.length > 0;
  const hasCompletedAllSessions = todaySessions.length > 0 && !currentSession;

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
        {isClockedIn ? (
          <LinearGradient
            colors={[THEME.primary, THEME.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              padding: 16,
              marginBottom: 16,
              borderRadius: 12,
            }}
          >
            <XStack alignItems="center" gap="$3" marginBottom="$2">
              <YStack
                width={36}
                height={36}
                borderRadius={18}
                backgroundColor="rgba(255, 255, 255, 0.2)"
                justifyContent="center"
                alignItems="center"
              >
                <CheckCircle2 size={20} color="#ffffff" strokeWidth={2.5} />
              </YStack>
              <Text
                fontSize="$5"
                fontWeight="800"
                color="#ffffff"
              >
                Currently Working
              </Text>
            </XStack>
            <Text
              fontSize="$3"
              color="rgba(255,255,255,0.9)"
              marginLeft="$10"
            >
              You&apos;re clocked in for the day
            </Text>
          </LinearGradient>
        ) : hasCompletedAllSessions ? (
          <LinearGradient
            colors={['#dc2626', '#ef4444', '#f87171']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              padding: 16,
              marginBottom: 16,
              borderRadius: 12,
            }}
          >
            <XStack alignItems="center" gap="$3" marginBottom="$2">
              <YStack
                width={36}
                height={36}
                borderRadius={18}
                backgroundColor="rgba(255, 255, 255, 0.2)"
                justifyContent="center"
                alignItems="center"
              >
                <CircleCheckBig size={20} color="#ffffff" strokeWidth={2.5} />
              </YStack>
              <Text
                fontSize="$5"
                fontWeight="800"
                color="#ffffff"
              >
                Work Day Completed
              </Text>
            </XStack>
            <Text
              fontSize="$3"
              color="rgba(255,255,255,0.9)"
              marginLeft="$10"
            >
              Great job today!
            </Text>
          </LinearGradient>
        ) : (
          <Card
            backgroundColor={THEME.cardBg}
            padding="$5"
            marginBottom="$4"
            borderRadius="$5"
            borderWidth={1}
            borderColor="$gray4"
          >
            <YStack alignItems="center" gap="$3">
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
            </YStack>
          </Card>
        )}

        {/* Today's Summary - Compact Modern Design */}
        {hasWorkedToday && (
          <Card
            backgroundColor={THEME.cardBg}
            padding="$4"
            marginBottom="$4"
            borderRadius="$4"
            borderWidth={1}
            borderColor="#E5E7EB"
            shadowColor="#000"
            shadowOffset={{ width: 0, height: 1 }}
            shadowOpacity={0.05}
            shadowRadius={2}
            elevation={2}
          >
            <Text
              fontSize="$5"
              fontWeight="700"
              marginBottom="$3"
              color={THEME.textPrimary}
            >
              Today&apos;s Summary
            </Text>

            <YStack gap="$3">
              {/* Clock In & Out Times - Side by Side */}
              <XStack gap="$2">
                {/* Clock In */}
                <YStack
                  flex={1}
                  backgroundColor="rgba(16, 185, 129, 0.06)"
                  padding="$3"
                  borderRadius="$3"
                  borderWidth={1}
                  borderColor="rgba(16, 185, 129, 0.2)"
                >
                  <XStack alignItems="center" gap="$2" marginBottom="$1">
                    <LogIn size={16} color={THEME.success} />
                    <Text color={THEME.textSecondary} fontSize="$2" fontWeight="600">
                      Clock In
                    </Text>
                  </XStack>
                  <Text fontWeight="800" color={THEME.textPrimary} fontSize="$6">
                    {(() => {
                      if (!todaySessions.length) return "--:--";

                      // Show most recent session's clock-in (active or completed)
                      const sessionToShow = currentSession ?? todaySessions[todaySessions.length - 1];
                      const timeStr = sessionToShow.clock_in_time;
                      let clockInDate;

                      if (timeStr.includes('T') || timeStr.includes('Z')) {
                        clockInDate = new Date(timeStr);
                      } else {
                        clockInDate = new Date(timeStr.replace(' ', 'T'));
                      }

                      return clockInDate.toLocaleTimeString("en-US", {
                        hour: "numeric",
                        minute: "2-digit",
                        hour12: true,
                      });
                    })()}
                  </Text>
                </YStack>

                {/* Clock Out */}
                {hasCompletedAllSessions && todaySummary?.last_clock_out ? (
                  <YStack
                    flex={1}
                    backgroundColor="rgba(239, 68, 68, 0.06)"
                    padding="$3"
                    borderRadius="$3"
                    borderWidth={1}
                    borderColor="rgba(239, 68, 68, 0.2)"
                  >
                    <XStack alignItems="center" gap="$2" marginBottom="$1">
                      <LogOut size={16} color={THEME.error} />
                      <Text color={THEME.textSecondary} fontSize="$2" fontWeight="600">
                        Last Clock Out
                      </Text>
                    </XStack>
                    <Text fontWeight="800" color={THEME.textPrimary} fontSize="$6">
                      {(() => {
                        const timeStr = todaySummary.last_clock_out;
                        let clockOutDate;

                        if (timeStr.includes('T') || timeStr.includes('Z')) {
                          clockOutDate = new Date(timeStr);
                        } else {
                          clockOutDate = new Date(timeStr.replace(' ', 'T'));
                        }

                        return clockOutDate.toLocaleTimeString("en-US", {
                          hour: "numeric",
                          minute: "2-digit",
                          hour12: true,
                        });
                      })()}
                    </Text>
                  </YStack>
                ) : (
                  <YStack
                    flex={1}
                    backgroundColor="rgba(156, 163, 175, 0.06)"
                    padding="$3"
                    borderRadius="$3"
                    borderWidth={1}
                    borderColor="rgba(156, 163, 175, 0.2)"
                  >
                    <XStack alignItems="center" gap="$2" marginBottom="$1">
                      <LogOut size={16} color={THEME.textSecondary} />
                      <Text color={THEME.textSecondary} fontSize="$2" fontWeight="600">
                        Clock Out
                      </Text>
                    </XStack>
                    <Text fontWeight="800" color={THEME.textSecondary} fontSize="$6">
                      --:--
                    </Text>
                  </YStack>
                )}
              </XStack>

              {/* Duration Card - Compact */}
              <LinearGradient
                colors={[THEME.primary, THEME.primaryDark]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  padding: 16,
                  borderRadius: 12,
                }}
              >
                <XStack justifyContent="space-between" alignItems="center">
                  <XStack alignItems="center" gap="$2">
                    <YStack
                      width={36}
                      height={36}
                      borderRadius={18}
                      backgroundColor="rgba(255, 255, 255, 0.2)"
                      justifyContent="center"
                      alignItems="center"
                    >
                      <Clock size={18} color="#ffffff" />
                    </YStack>
                    <YStack>
                      <Text color="#ffffff" fontSize="$4" fontWeight="700">
                        Total Hours Today
                      </Text>
                      {currentSession && (
                        <Text color="rgba(255,255,255,0.8)" fontSize="$2">
                          Currently working...
                        </Text>
                      )}
                    </YStack>
                  </XStack>
                  <YStack alignItems="flex-end">
                    <Text fontWeight="900" color="#ffffff" fontSize="$7">
                      {getWorkDuration()}
                    </Text>
                    <Text color="rgba(255,255,255,0.8)" fontSize="$2">
                      {todaySessions.length} session{todaySessions.length !== 1 ? 's' : ''}
                    </Text>
                  </YStack>
                </XStack>
              </LinearGradient>

              {/* Location - Compact */}
              {location && (
                <XStack
                  backgroundColor="rgba(88, 163, 117, 0.06)"
                  padding="$3"
                  borderRadius="$3"
                  borderWidth={1}
                  borderColor="rgba(88, 163, 117, 0.2)"
                  gap="$2"
                  alignItems="flex-start"
                >
                  <MapPin size={16} color={THEME.primary} style={{ marginTop: 2 }} />
                  <YStack flex={1}>
                    <Text color={THEME.textSecondary} fontSize="$2" fontWeight="600" marginBottom="$1">
                      Current Location
                    </Text>
                    <Text
                      fontWeight="600"
                      color={THEME.textPrimary}
                      fontSize="$3"
                      numberOfLines={2}
                    >
                      {locationAddress ||
                        `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`}
                    </Text>
                  </YStack>
                </XStack>
              )}
            </YStack>
          </Card>
        )}

        {/* Biometric Info Card */}
        {biometricAvailable && !hasCompletedAllSessions && (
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
        {(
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
                    <Text color="#0369a1" fontSize="$4" fontWeight="700">
                      GPS Tracking: Active
                    </Text>
                    <Text color="#0369a1" fontSize="$3" fontWeight="700">
                      {gpsQueueSize} queued
                    </Text>
                  </XStack>
                  <Text color="#0369a1" fontSize="$3" fontWeight="500">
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
