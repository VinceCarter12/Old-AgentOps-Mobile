import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, StyleSheet, Alert, Platform } from 'react-native';
import { YStack, XStack, Text, Spinner, Button, Card } from 'tamagui';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Clock,
  MapPin,
  Camera,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  WifiOff,
  Wifi,
  Lock
} from '@tamagui/lucide-icons';
import * as Location from 'expo-location';
import { Camera as ExpoCamera } from 'expo-camera';
import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PinDialog } from '../../components/PinDialog';

const THEME = {
  primary: '#58a375',
  primaryDark: '#1a1817',
  success: '#10b981',
  error: '#ef4444',
  warning: '#f59e0b',
  background: '#ffffff',
  cardBg: '#f9fafb',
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
  device_id: string;
}

export default function AttendanceScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [location, setLocation] = useState<{lat: number; lng: number} | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [userId, setUserId] = useState<string>('');

  // PIN and device states
  const [userPin, setUserPin] = useState<string | null>(null);
  const [registeredDeviceId, setRegisteredDeviceId] = useState<string | null>(null);
  const [currentDeviceId, setCurrentDeviceId] = useState<string>('');
  const [showPinDialog, setShowPinDialog] = useState(false);
  const [pinAction, setPinAction] = useState<'clock_in' | 'clock_out' | null>(null);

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

      // Load user PIN
      await loadUserPin(user.id);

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

  const loadUserPin = async (uid: string) => {
    try {
      // Get current device ID
      const devId = await getDeviceId();
      setCurrentDeviceId(devId);

      // Fetch PIN from profiles
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('attendance_pin')
        .eq('id', uid)
        .single();

      // Fetch registered device for this user with this device ID
      const { data: registeredDevice, error: deviceError } = await supabase
        .from('registered_devices')
        .select('device_id, is_active')
        .eq('user_id', uid)
        .eq('device_id', devId)
        .eq('is_active', true)
        .maybeSingle();

      if (profileError) {
        console.error('Error fetching PIN from database:', profileError);
        // Fallback to cached data if offline
        const cachedPin = await AsyncStorage.getItem(`user_pin_${uid}`);
        const cachedDeviceRegistered = await AsyncStorage.getItem(`device_registered_${uid}`);
        if (cachedPin) setUserPin(cachedPin);
        if (cachedDeviceRegistered === 'true') setRegisteredDeviceId(devId);
        return;
      }

      const dbPin = profile?.attendance_pin;

      if (dbPin) {
        // Cache the PIN for offline use
        await AsyncStorage.setItem(`user_pin_${uid}`, dbPin);
        setUserPin(dbPin);
      } else {
        // No PIN in database - user needs to contact admin
        setTimeout(() => {
          Alert.alert(
            'Attendance PIN Not Set',
            'Your attendance PIN has not been configured. Please contact your administrator to set up your PIN.',
            [{ text: 'OK' }]
          );
        }, 1000);
      }

      // Check if this device is registered
      if (registeredDevice && registeredDevice.is_active) {
        // Device is registered and active
        setRegisteredDeviceId(devId);
        await AsyncStorage.setItem(`device_registered_${uid}`, 'true');
      } else {
        // Device is not registered
        setRegisteredDeviceId(null);
        await AsyncStorage.setItem(`device_registered_${uid}`, 'false');
      }
    } catch (error) {
      console.error('Error loading attendance settings:', error);
      // Fallback to cached data if available
      const cachedPin = await AsyncStorage.getItem(`user_pin_${uid}`);
      const cachedDeviceRegistered = await AsyncStorage.getItem(`device_registered_${uid}`);
      if (cachedPin) setUserPin(cachedPin);
      if (cachedDeviceRegistered === 'true') setRegisteredDeviceId(currentDeviceId);
    }
  };

  const requestPermissions = async () => {
    try {
      const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();
      const { status: cameraStatus } = await ExpoCamera.requestCameraPermissionsAsync();

      if (locationStatus !== 'granted' || cameraStatus !== 'granted') {
        Alert.alert(
          'Permissions Required',
          'Please enable Location and Camera permissions for attendance tracking.'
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

      // Try to load from database
      const { data, error } = await supabase
        .from('daily_attendance')
        .select('*')
        .eq('user_id', uid)
        .eq('work_date', today)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Error loading attendance:', error);
        setIsOnline(false);
        // Load from local storage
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

  const handlePinVerify = (pin: string) => {
    if (pin === userPin) {
      setShowPinDialog(false);

      // Execute the pending action
      if (pinAction === 'clock_in') {
        executeClockIn();
      } else if (pinAction === 'clock_out') {
        executeClockOut();
      }
    }
    // Error is handled in PinDialog component
  };

  const handleClockIn = async () => {
    if (!userPin) {
      Alert.alert('PIN Required', 'Your attendance PIN has not been configured. Please contact your administrator.');
      return;
    }

    // Check if device is registered (if device registration is required)
    if (registeredDeviceId && registeredDeviceId !== currentDeviceId) {
      Alert.alert(
        'Device Not Registered',
        `This device is not authorized for attendance.\n\nYour Device ID: ${currentDeviceId}\n\nPlease contact your administrator to register this device.`,
        [{ text: 'OK' }]
      );
      return;
    }

    if (!location) {
      Alert.alert('Error', 'Please wait for GPS location...');
      return;
    }

    if (todayAttendance?.clock_in_time) {
      Alert.alert('Already Clocked In', 'You have already clocked in today.');
      return;
    }

    // Show PIN dialog for verification
    setPinAction('clock_in');
    setShowPinDialog(true);
  };

  const executeClockIn = async () => {
    setLoading(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const now = new Date().toISOString();
      const deviceId = await getDeviceId();

      const attendanceRecord: AttendanceRecord = {
        user_id: userId,
        work_date: today,
        clock_in_time: now,
        clock_in_lat: location.lat,
        clock_in_long: location.lng,
        device_id: deviceId,
      };

      // Try to save to database
      const { data, error } = await supabase
        .from('daily_attendance')
        .insert([attendanceRecord])
        .select()
        .single();

      if (error) {
        console.error('Clock in error:', error);
        // Save locally if offline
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
    if (!userPin) {
      Alert.alert('PIN Required', 'Your attendance PIN has not been configured. Please contact your administrator.');
      return;
    }

    // Check if device is registered (if device registration is required)
    if (registeredDeviceId && registeredDeviceId !== currentDeviceId) {
      Alert.alert(
        'Device Not Registered',
        `This device is not authorized for attendance.\n\nYour Device ID: ${currentDeviceId}\n\nPlease contact your administrator to register this device.`,
        [{ text: 'OK' }]
      );
      return;
    }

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

    Alert.alert(
      'Clock Out',
      'Are you sure you want to end your work day?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clock Out',
          onPress: () => {
            // Show PIN dialog for verification
            setPinAction('clock_out');
            setShowPinDialog(true);
          }
        }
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
                clock_out_lat: location.lat,
                clock_out_long: location.lng,
              };

              if (todayAttendance.id) {
                // Update in database
                const { data, error } = await supabase
                  .from('daily_attendance')
                  .update(updateData)
                  .eq('id', todayAttendance.id)
                  .select()
                  .single();

                if (error) {
                  console.error('Clock out error:', error);
                  // Save locally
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
                // Local record only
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

  const getDeviceId = async () => {
    let deviceId = await AsyncStorage.getItem('device_id');
    if (!deviceId) {
      deviceId = `${Platform.OS}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      await AsyncStorage.setItem('device_id', deviceId);
    }
    return deviceId;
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
        <Text marginTop="$4" color="$gray10">Loading attendance...</Text>
      </YStack>
    );
  }

  const isClockedIn = todayAttendance?.clock_in_time && !todayAttendance?.clock_out_time;
  const isClockedOut = todayAttendance?.clock_out_time;

  return (
    <YStack flex={1} backgroundColor={THEME.background}>
      {/* Header */}
      <YStack
        paddingTop={insets.top}
        paddingHorizontal="$4"
        paddingBottom="$4"
        backgroundColor={THEME.primaryDark}
      >
        <XStack alignItems="center" justifyContent="space-between">
          <TouchableOpacity onPress={() => router.back()}>
            <ChevronLeft size={24} color="#ffffff" />
          </TouchableOpacity>
          <Text color="#ffffff" fontSize="$6" fontWeight="700">
            Attendance
          </Text>
          <XStack alignItems="center" gap="$2">
            {isOnline ? (
              <Wifi size={20} color="#10b981" />
            ) : (
              <WifiOff size={20} color="#ef4444" />
            )}
          </XStack>
        </XStack>
      </YStack>

      <ScrollView contentContainerStyle={{ padding: 16 }}>
        {/* Current Time Card */}
        <Card backgroundColor={THEME.cardBg} padding="$4" marginBottom="$4" borderRadius="$4" elevate>
          <YStack alignItems="center" gap="$2">
            <Clock size={48} color={THEME.primary} />
            <Text fontSize="$8" fontWeight="700" color="$gray12">
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </Text>
            <Text fontSize="$4" color="$gray10">
              {currentTime.toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              })}
            </Text>
          </YStack>
        </Card>

        {/* Status Card */}
        <Card
          backgroundColor={isClockedIn ? THEME.success : isClockedOut ? THEME.primary : THEME.cardBg}
          padding="$4"
          marginBottom="$4"
          borderRadius="$4"
          elevate
        >
          <XStack alignItems="center" justifyContent="center" gap="$2">
            {isClockedIn ? (
              <>
                <CheckCircle2 size={24} color="#ffffff" />
                <Text fontSize="$5" fontWeight="700" color="#ffffff">
                  Currently Working
                </Text>
              </>
            ) : isClockedOut ? (
              <>
                <XCircle size={24} color="#ffffff" />
                <Text fontSize="$5" fontWeight="700" color="#ffffff">
                  Work Day Completed
                </Text>
              </>
            ) : (
              <>
                <Clock size={24} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="700" color={THEME.primary}>
                  Not Clocked In
                </Text>
              </>
            )}
          </XStack>
        </Card>

        {/* Device Registration Status */}
        {currentDeviceId && (
          <Card
            backgroundColor={registeredDeviceId ? '#f0fdf4' : '#fef3c7'}
            borderColor={registeredDeviceId ? THEME.success : THEME.warning}
            borderWidth={1}
            padding="$4"
            marginBottom="$4"
            borderRadius="$4"
            elevate
          >
            <YStack gap="$2">
              <XStack alignItems="center" gap="$2" marginBottom="$2">
                <Lock size={20} color={registeredDeviceId ? THEME.success : THEME.warning} />
                <Text fontSize="$4" fontWeight="700" color={registeredDeviceId ? THEME.success : THEME.warning}>
                  {registeredDeviceId ? 'Device Registered' : 'Device Not Registered'}
                </Text>
              </XStack>

              <Text fontSize="$2" color="$gray10" marginBottom="$1">
                Your Device ID:
              </Text>
              <Text
                fontSize="$2"
                fontFamily="$mono"
                color="$gray12"
                backgroundColor="#ffffff"
                padding="$2"
                borderRadius="$2"
                style={{ letterSpacing: -0.5 }}
              >
                {currentDeviceId}
              </Text>

              {!registeredDeviceId && (
                <Text fontSize="$2" color={THEME.warning} marginTop="$2" textAlign="center">
                  ⚠️ Share this Device ID with your administrator to enable attendance
                </Text>
              )}

              {registeredDeviceId && registeredDeviceId === currentDeviceId && (
                <Text fontSize="$2" color={THEME.success} marginTop="$2" textAlign="center">
                  ✓ This device is authorized for attendance
                </Text>
              )}
            </YStack>
          </Card>
        )}

        {/* Today's Summary */}
        {todayAttendance?.clock_in_time && (
          <Card backgroundColor={THEME.cardBg} padding="$4" marginBottom="$4" borderRadius="$4" elevate>
            <Text fontSize="$5" fontWeight="700" marginBottom="$3" color="$gray12">
              Today's Summary
            </Text>

            <YStack gap="$3">
              <XStack justifyContent="space-between">
                <Text color="$gray10">Clock In:</Text>
                <Text fontWeight="600" color="$gray12">
                  {new Date(todayAttendance.clock_in_time).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </Text>
              </XStack>

              {todayAttendance.clock_out_time && (
                <XStack justifyContent="space-between">
                  <Text color="$gray10">Clock Out:</Text>
                  <Text fontWeight="600" color="$gray12">
                    {new Date(todayAttendance.clock_out_time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </Text>
                </XStack>
              )}

              <XStack justifyContent="space-between">
                <Text color="$gray10">Duration:</Text>
                <Text fontWeight="600" color={THEME.primary}>
                  {getWorkDuration()}
                </Text>
              </XStack>

              {location && (
                <XStack justifyContent="space-between">
                  <Text color="$gray10">Current Location:</Text>
                  <XStack alignItems="center" gap="$1">
                    <MapPin size={16} color={THEME.primary} />
                    <Text fontWeight="600" color="$gray12" fontSize="$2">
                      {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
                    </Text>
                  </XStack>
                </XStack>
              )}
            </YStack>
          </Card>
        )}

        {/* Action Buttons */}
        {!isClockedOut && (
          <YStack gap="$3">
            {!isClockedIn ? (
              <Button
                size="$6"
                backgroundColor={THEME.primary}
                color="#ffffff"
                onPress={handleClockIn}
                disabled={loading || !location}
                icon={CheckCircle2}
                fontWeight="700"
              >
                {loading ? 'Processing...' : 'Clock In'}
              </Button>
            ) : (
              <Button
                size="$6"
                backgroundColor={THEME.error}
                color="#ffffff"
                onPress={handleClockOut}
                disabled={loading || !location}
                icon={XCircle}
                fontWeight="700"
              >
                {loading ? 'Processing...' : 'Clock Out'}
              </Button>
            )}

            {!location && (
              <Text textAlign="center" color={THEME.warning} fontSize="$3">
                Waiting for GPS location...
              </Text>
            )}

            {!isOnline && (
              <Card backgroundColor={THEME.warning} padding="$3" borderRadius="$3">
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

      {/* PIN Verification Dialog */}
      <PinDialog
        visible={showPinDialog}
        title={pinAction === 'clock_in' ? 'Enter PIN to Clock In' : 'Enter PIN to Clock Out'}
        onConfirm={handlePinVerify}
        onCancel={() => {
          setShowPinDialog(false);
          setPinAction(null);
        }}
        correctPin={userPin || undefined}
      />
    </YStack>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
