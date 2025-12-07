import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, StyleSheet, Alert, Platform } from 'react-native';
import { YStack, XStack, Text, Spinner, Button, Card } from 'tamagui';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Clock,
  MapPin,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  WifiOff,
  Wifi,
  Fingerprint,
  LogIn,
  LogOut,
} from '@tamagui/lucide-icons';
import * as Location from 'expo-location';
import * as LocalAuthentication from 'expo-local-authentication';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';

const THEME = {
  primary: '#58a375',
  primaryDark: '#3d6b4f',
  primaryLight: '#7bc59d',
  secondary: '#1a1817',
  success: '#10b981',
  error: '#ef4444',
  warning: '#f59e0b',
  background: '#f8f9fa',
  cardBg: '#ffffff',
  textPrimary: '#1f2937',
  textSecondary: '#6b7280',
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
}

export default function ShiftHoursScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [location, setLocation] = useState<{lat: number; lng: number} | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [userId, setUserId] = useState<string>('');
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  useEffect(() => {
    initialize();
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const initialize = async () => {
    try {
      // Get user ID
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'Please login first');
        router.replace('/');
        return;
      }
      setUserId(user.id);

      // Check biometric availability
      const compatible = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      setBiometricAvailable(compatible && enrolled);

      // Request permissions
      await requestPermissions();

      // Get current location
      await getCurrentLocation();

      // Load today's attendance
      await loadTodayAttendance(user.id);
    } catch (error) {
      console.error('Initialization error:', error);
    } finally {
      setLoading(false);
    }
  };

  const requestPermissions = async () => {
    try {
      const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();

      if (locationStatus !== 'granted') {
        Alert.alert(
          'Permissions Required',
          'Please enable Location permissions for shift hours tracking.'
        );
      }
    } catch (error) {
      console.error('Permission error:', error);
    }
  };

  const getCurrentLocation = async () => {
    try {
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setLocation({ lat: coords.latitude, lng: coords.longitude });
    } catch (error) {
      console.error('Location error:', error);
      Alert.alert('Error', 'Unable to get your location. Please enable GPS.');
    }
  };

  const loadTodayAttendance = async (uid: string) => {
    try {
      const today = new Date().toISOString().split('T')[0];

      const { data, error } = await supabase
        .from('daily_attendance')
        .select('*')
        .eq('user_id', uid)
        .eq('work_date', today)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Error loading attendance:', error);
        setIsOnline(false);
        const localData = await AsyncStorage.getItem(`attendance_${today}`);
        if (localData) {
          setTodayAttendance(JSON.parse(localData));
        }
      } else {
        setTodayAttendance(data);
        setIsOnline(true);
      }
    } catch (error) {
      console.error('Load attendance error:', error);
      setIsOnline(false);
    }
  };

  const authenticateUser = async (): Promise<boolean> => {
    try {
      if (!biometricAvailable) {
        return true; // Skip if biometric not available
      }

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Authenticate to record shift hours',
        fallbackLabel: 'Use Passcode',
        disableDeviceFallback: false,
      });

      if (result.success) {
        return true;
      } else {
        Alert.alert('Authentication Failed', 'Please try again.');
        return false;
      }
    } catch (error) {
      console.error('Authentication error:', error);
      return false;
    }
  };

  const handleClockIn = async () => {
    if (!location) {
      Alert.alert('Error', 'Please wait for GPS location...');
      return;
    }

    if (todayAttendance?.clock_in_time) {
      Alert.alert('Already Clocked In', 'You have already clocked in today.');
      return;
    }

    // Authenticate before clock in
    const authenticated = await authenticateUser();
    if (!authenticated) return;

    executeClockIn();
  };

  const executeClockIn = async () => {
    setLoading(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const now = new Date().toISOString();

      const attendanceRecord: AttendanceRecord = {
        user_id: userId,
        work_date: today,
        clock_in_time: now,
        clock_in_lat: location?.lat,
        clock_in_long: location?.lng,
      };

      const { data, error } = await supabase
        .from('daily_attendance')
        .insert([attendanceRecord])
        .select()
        .single();

      if (error) {
        console.error('Clock in error:', error);
        await AsyncStorage.setItem(`attendance_${today}`, JSON.stringify(attendanceRecord));
        await AsyncStorage.setItem('pending_clock_in', JSON.stringify(attendanceRecord));
        setIsOnline(false);
        setTodayAttendance(attendanceRecord);
        Alert.alert('Success (Offline)', 'Clocked in successfully! Will sync when online.');
      } else {
        setTodayAttendance(data);
        setIsOnline(true);
        Alert.alert('Success', 'Clocked in successfully!');
      }
    } catch (error) {
      console.error('Clock in error:', error);
      Alert.alert('Error', 'Failed to clock in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleClockOut = async () => {
    if (!location) {
      Alert.alert('Error', 'Please wait for GPS location...');
      return;
    }

    if (!todayAttendance?.clock_in_time) {
      Alert.alert('Not Clocked In', 'You need to clock in first.');
      return;
    }

    if (todayAttendance?.clock_out_time) {
      Alert.alert('Already Clocked Out', 'You have already clocked out today.');
      return;
    }

    // Authenticate before clock out
    const authenticated = await authenticateUser();
    if (!authenticated) return;

    Alert.alert(
      'Clock Out',
      'Are you sure you want to end your work day?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clock Out', onPress: executeClockOut, style: 'destructive' }
      ]
    );
  };

  const executeClockOut = async () => {
    setLoading(true);
    try {
      const now = new Date().toISOString();
      const today = new Date().toISOString().split('T')[0];

      const updateData = {
        clock_out_time: now,
        clock_out_lat: location?.lat,
        clock_out_long: location?.lng,
      };

      if (todayAttendance?.id) {
        const { data, error } = await supabase
          .from('daily_attendance')
          .update(updateData)
          .eq('id', todayAttendance.id)
          .select()
          .single();

        if (error) {
          console.error('Clock out error:', error);
          const updatedRecord = { ...todayAttendance, ...updateData };
          await AsyncStorage.setItem(`attendance_${today}`, JSON.stringify(updatedRecord));
          await AsyncStorage.setItem('pending_clock_out', JSON.stringify(updatedRecord));
          setTodayAttendance(updatedRecord);
          setIsOnline(false);
          Alert.alert('Success (Offline)', 'Clocked out successfully! Will sync when online.');
        } else {
          setTodayAttendance(data);
          setIsOnline(true);
          Alert.alert('Success', 'Clocked out successfully!');
        }
      } else {
        const updatedRecord = { ...todayAttendance, ...updateData };
        await AsyncStorage.setItem(`attendance_${today}`, JSON.stringify(updatedRecord));
        setTodayAttendance(updatedRecord);
        Alert.alert('Success (Offline)', 'Clocked out successfully! Will sync when online.');
      }
    } catch (error) {
      console.error('Clock out error:', error);
      Alert.alert('Error', 'Failed to clock out. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const getWorkDuration = () => {
    if (!todayAttendance?.clock_in_time) return '0h 0m';

    const startTime = new Date(todayAttendance.clock_in_time);
    const endTime = todayAttendance.clock_out_time
      ? new Date(todayAttendance.clock_out_time)
      : currentTime;

    const diff = endTime.getTime() - startTime.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    return `${hours}h ${minutes}m`;
  };

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
        <Spinner size="large" color={THEME.primary} />
        <Text marginTop="$4" color={THEME.textSecondary} fontSize="$5">Loading shift hours...</Text>
      </YStack>
    );
  }

  const isClockedIn = todayAttendance?.clock_in_time && !todayAttendance?.clock_out_time;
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
        <XStack alignItems="center" justifyContent="center" gap="$2" marginBottom="$2">
          {isOnline ? (
            <>
              <Wifi size={18} color="#10b981" />
              <Text color="rgba(255,255,255,0.8)" fontSize="$2">Online</Text>
            </>
          ) : (
            <>
              <WifiOff size={18} color="#ef4444" />
              <Text color="rgba(255,255,255,0.8)" fontSize="$2">Offline</Text>
            </>
          )}
        </XStack>

        {/* Current Time in Header */}
        <YStack alignItems="center" paddingVertical="$3">
          <Text color="rgba(255,255,255,0.8)" fontSize="$3" marginBottom="$1">
            {currentTime.toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric'
            })}
          </Text>
          <Text color="#ffffff" fontSize="$9" fontWeight="900" letterSpacing={1}>
            {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </YStack>
      </LinearGradient>

      <ScrollView contentContainerStyle={{ padding: 16 }}>
        {/* Status Card with Enhanced Design */}
        <Card
          backgroundColor={isClockedIn ? THEME.success : isClockedOut ? THEME.primary : THEME.cardBg}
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
                <Text fontSize="$6" fontWeight="800" color="#ffffff" textAlign="center">
                  Currently Working
                </Text>
                <Text fontSize="$4" color="rgba(255,255,255,0.9)" textAlign="center">
                  You're clocked in for the day
                </Text>
              </>
            ) : isClockedOut ? (
              <>
                <XCircle size={56} color="#ffffff" strokeWidth={2.5} />
                <Text fontSize="$6" fontWeight="800" color="#ffffff" textAlign="center">
                  Work Day Completed
                </Text>
                <Text fontSize="$4" color="rgba(255,255,255,0.9)" textAlign="center">
                  Great job today!
                </Text>
              </>
            ) : (
              <>
                <Clock size={56} color={THEME.primary} strokeWidth={2.5} />
                <Text fontSize="$6" fontWeight="800" color={THEME.textPrimary} textAlign="center">
                  Ready to Start
                </Text>
                <Text fontSize="$4" color={THEME.textSecondary} textAlign="center">
                  Clock in when you're ready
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
            <Text fontSize="$6" fontWeight="700" marginBottom="$4" color={THEME.textPrimary}>
              Today's Summary
            </Text>

            <YStack gap="$4">
              <XStack justifyContent="space-between" alignItems="center">
                <XStack alignItems="center" gap="$2">
                  <LogIn size={20} color={THEME.success} />
                  <Text color={THEME.textSecondary} fontSize="$4" fontWeight="500">
                    Clock In
                  </Text>
                </XStack>
                <Text fontWeight="700" color={THEME.textPrimary} fontSize="$5">
                  {new Date(todayAttendance.clock_in_time).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </Text>
              </XStack>

              {todayAttendance.clock_out_time && (
                <XStack justifyContent="space-between" alignItems="center">
                  <XStack alignItems="center" gap="$2">
                    <LogOut size={20} color={THEME.error} />
                    <Text color={THEME.textSecondary} fontSize="$4" fontWeight="500">
                      Clock Out
                    </Text>
                  </XStack>
                  <Text fontWeight="700" color={THEME.textPrimary} fontSize="$5">
                    {new Date(todayAttendance.clock_out_time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </Text>
                </XStack>
              )}

              <Card backgroundColor={THEME.primary} padding="$3" borderRadius="$3">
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
                <XStack justifyContent="space-between" alignItems="center" paddingTop="$2">
                  <XStack alignItems="center" gap="$2">
                    <MapPin size={18} color={THEME.primary} />
                    <Text color={THEME.textSecondary} fontSize="$3" fontWeight="500">
                      Location
                    </Text>
                  </XStack>
                  <Text fontWeight="600" color={THEME.textPrimary} fontSize="$3">
                    {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
                  </Text>
                </XStack>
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
                  You'll be asked to authenticate before recording shift hours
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
                  {loading ? 'Processing...' : 'Clock In'}
                </Text>
              </Button>
            ) : (
              <Button
                size="$6"
                backgroundColor={THEME.error}
                hoverStyle={{ backgroundColor: '#dc2626' }}
                pressStyle={{ backgroundColor: '#dc2626', scale: 0.98 }}
                onPress={handleClockOut}
                disabled={loading || !location}
                borderRadius="$5"
                fontWeight="700"
                fontSize="$6"
                height={64}
                icon={<LogOut size={24} color="#ffffff" />}
              >
                <Text color="#ffffff" fontSize="$6" fontWeight="700">
                  {loading ? 'Processing...' : 'Clock Out'}
                </Text>
              </Button>
            )}

            {!location && (
              <Card backgroundColor={THEME.warning} padding="$3" borderRadius="$4">
                <XStack alignItems="center" justifyContent="center" gap="$2">
                  <MapPin size={16} color="#ffffff" />
                  <Text color="#ffffff" fontSize="$3" fontWeight="600">
                    Waiting for GPS location...
                  </Text>
                </XStack>
              </Card>
            )}

            {!isOnline && (
              <Card backgroundColor={THEME.warning} padding="$3" borderRadius="$4">
                <XStack alignItems="center" gap="$2" justifyContent="center">
                  <WifiOff size={16} color="#ffffff" />
                  <Text color="#ffffff" fontSize="$3" fontWeight="600">
                    Offline Mode - Will sync when online
                  </Text>
                </XStack>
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
    position: 'absolute',
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
});
