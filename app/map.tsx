import { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Alert, ActivityIndicator, TouchableOpacity } from 'react-native';
import { Text, YStack } from 'tamagui';
import { WebView } from 'react-native-webview';
import { supabase } from '../lib/supabase';
import { Store } from '../lib/types';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';
import { ArrowLeft } from '@tamagui/lucide-icons';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface Survey {
  id: number;
  store_name: string;
  contact_number: string;
  gps_latitude: number;
  gps_longitude: number;
  created_at: string;
  status: string;
  surveyor_name: string;
}

export default function MapScreen() {
  const [stores, setStores] = useState<Store[]>([]);
  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const webViewRef = useRef<WebView>(null);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isOnline = useNetworkStatus();

  useEffect(() => {
    fetchUserLocation();
    fetchStores();
    fetchSurveys();
  }, [isOnline]);

  const fetchUserLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const location = await Location.getCurrentPositionAsync({});
        setUserLocation({
          lat: location.coords.latitude,
          lng: location.coords.longitude,
        });
      }
    } catch (error) {
      console.log('Error getting location:', error);
    }
  };

  const fetchStores = async () => {
    // Check network status FIRST before any Supabase calls
    if (!isOnline) {
      // Load from cache when offline (no error logging - this is expected)
      try {
        const cachedStores = await AsyncStorage.getItem('cached_map_stores');
        if (cachedStores) {
          const parsedStores = JSON.parse(cachedStores);
          setStores(parsedStores);
        } else {
          setStores([]);
        }
      } catch (cacheError) {
        // Silent failure - expected when offline
        setStores([]);
      }
      return;
    }

    // Only proceed with network calls if online
    try {
      // Try to get session from cache first (no network request)
      const cachedSession = await AsyncStorage.getItem('supabase_session');
      let session = null;

      if (cachedSession) {
        session = JSON.parse(cachedSession);
      } else {
        const { data: { session: fetchedSession } } = await supabase.auth.getSession();
        session = fetchedSession;
        if (session) {
          await AsyncStorage.setItem('supabase_session', JSON.stringify(session));
        }
      }

      if (!session) {
        return;
      }

      // First, get the user's integer ID from the users table by email
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id')
        .eq('email', session.user.email)
        .single();

      if (userError) throw userError;
      if (!userData) {
        return;
      }

      // Now fetch stores created by this user (using integer ID)
      const { data, error } = await supabase
        .from('stores')
        .select('*')
        .eq('created_by', userData.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setStores(data || []);
      // Cache stores data
      try {
        await AsyncStorage.setItem('cached_map_stores', JSON.stringify(data || []));
      } catch (cacheError) {
        // Silent - caching is optional
      }
    } catch (error: any) {
      // Load from cache on error (network issue)
      try {
        const cachedStores = await AsyncStorage.getItem('cached_map_stores');
        if (cachedStores) {
          const parsedStores = JSON.parse(cachedStores);
          setStores(parsedStores);
        } else {
          setStores([]);
        }
      } catch (cacheError) {
        // Silent - cache may not exist yet
        setStores([]);
      }
    }
  };

  const fetchSurveys = async () => {
    // Check network status FIRST before any Supabase calls
    if (!isOnline) {
      // Load from cache when offline
      try {
        const cachedSurveys = await AsyncStorage.getItem('cached_map_surveys');
        if (cachedSurveys) {
          const parsedSurveys = JSON.parse(cachedSurveys);
          setSurveys(parsedSurveys);
        } else {
          setSurveys([]);
        }
      } catch (cacheError) {
        setSurveys([]);
      }
      setLoading(false);
      return;
    }

    // Only proceed with network calls if online
    try {
      const cachedSession = await AsyncStorage.getItem('supabase_session');
      let session = null;

      if (cachedSession) {
        session = JSON.parse(cachedSession);
      } else {
        const { data: { session: fetchedSession } } = await supabase.auth.getSession();
        session = fetchedSession;
        if (session) {
          await AsyncStorage.setItem('supabase_session', JSON.stringify(session));
        }
      }

      if (!session) {
        setLoading(false);
        return;
      }

      // Get user ID
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id')
        .eq('email', session.user.email)
        .single();

      if (userError) throw userError;
      if (!userData) {
        setLoading(false);
        return;
      }

      // Fetch surveys created by this user
      const { data, error } = await supabase
        .from('surveys')
        .select('*')
        .eq('surveyor_id', userData.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setSurveys(data || []);

      // Cache surveys data
      try {
        await AsyncStorage.setItem('cached_map_surveys', JSON.stringify(data || []));
      } catch (cacheError) {
        // Silent - caching is optional
      }
    } catch (error: any) {
      // Load from cache on error (network issue)
      try {
        const cachedSurveys = await AsyncStorage.getItem('cached_map_surveys');
        if (cachedSurveys) {
          const parsedSurveys = JSON.parse(cachedSurveys);
          setSurveys(parsedSurveys);
        } else {
          setSurveys([]);
        }
      } catch (cacheError) {
        setSurveys([]);
      }
    } finally {
      setLoading(false);
    }
  };

  const getMarkerColor = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return '#10B981'; // Green
      case 'PENDING_SALES':
        return '#F59E0B'; // Orange
      case 'INACTIVE':
        return '#6B7280'; // Gray
      case 'BLACKLISTED':
        return '#EF4444'; // Red
      default:
        return '#38BDF8'; // Blue
    }
  };

  const getTodaySurveyCount = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const storeCount = stores.filter(store => {
      const surveyDate = new Date(store.created_at);
      surveyDate.setHours(0, 0, 0, 0);
      return surveyDate.getTime() === today.getTime();
    }).length;

    const surveyCount = surveys.filter(survey => {
      const surveyDate = new Date(survey.created_at);
      surveyDate.setHours(0, 0, 0, 0);
      return surveyDate.getTime() === today.getTime();
    }).length;

    return storeCount + surveyCount;
  };

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const generateMapHTML = () => {
    // Default center (Manila, Philippines)
    let centerLat = 14.5995;
    let centerLng = 120.9842;
    let zoom = 11;

    // If we have stores, center on the first one
    if (stores.length > 0) {
      centerLat = stores[0].gps_latitude;
      centerLng = stores[0].gps_longitude;
      zoom = 13;
    }
    // If we have surveys, center on the first one
    else if (surveys.length > 0) {
      centerLat = surveys[0].gps_latitude;
      centerLng = surveys[0].gps_longitude;
      zoom = 13;
    }
    // If we have user location, use that
    else if (userLocation) {
      centerLat = userLocation.lat;
      centerLng = userLocation.lng;
      zoom = 12;
    }

    // Generate markers for stores
    const storeMarkersJS = stores
      .map((store) => {
        const color = getMarkerColor(store.status);
        const formattedDate = formatDateTime(store.created_at);
        return `
          L.circleMarker([${store.gps_latitude}, ${store.gps_longitude}], {
            radius: 8,
            fillColor: '${color}',
            color: '#FFFFFF',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.9
          })
          .addTo(map)
          .bindPopup(\`
            <div style="font-family: system-ui; min-width: 200px; padding: 4px;">
              <div style="display: inline-block; background: #10B981; color: white; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; margin-bottom: 8px;">STORE</div>
              <strong style="font-size: 15px; color: #0F172A; display: block; margin-bottom: 8px;">${store.store_name.replace(/'/g, "\\'")}</strong>
              <div style="font-size: 13px; color: #64748B; margin-bottom: 4px;">
                <strong>Contact:</strong> ${store.contact_number}
              </div>
              <div style="font-size: 12px; color: #94A3B8;">
                <strong>Created:</strong><br/>
                ${formattedDate}
              </div>
            </div>
          \`);
        `;
      })
      .join('\n');

    // Generate markers for surveys (with different style)
    const surveyMarkersJS = surveys
      .map((survey) => {
        const color = getMarkerColor(survey.status);
        const formattedDate = formatDateTime(survey.created_at);
        return `
          L.circleMarker([${survey.gps_latitude}, ${survey.gps_longitude}], {
            radius: 8,
            fillColor: '${color}',
            color: '#FFFFFF',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.9
          })
          .addTo(map)
          .bindPopup(\`
            <div style="font-family: system-ui; min-width: 200px; padding: 4px;">
              <div style="display: inline-block; background: #F59E0B; color: white; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; margin-bottom: 8px;">SURVEY</div>
              <strong style="font-size: 15px; color: #0F172A; display: block; margin-bottom: 8px;">${survey.store_name.replace(/'/g, "\\'")}</strong>
              <div style="font-size: 13px; color: #64748B; margin-bottom: 4px;">
                <strong>Contact:</strong> ${survey.contact_number}
              </div>
              <div style="font-size: 12px; color: #94A3B8;">
                <strong>Surveyed by:</strong> ${survey.surveyor_name}<br/>
                <strong>Date:</strong> ${formattedDate}
              </div>
            </div>
          \`);
        `;
      })
      .join('\n');

    const markersJS = storeMarkersJS + '\n' + surveyMarkersJS;

    // Add user location marker if available
    const userMarkerJS = userLocation
      ? `
        L.circleMarker([${userLocation.lat}, ${userLocation.lng}], {
          radius: 10,
          fillColor: '#3B82F6',
          color: '#FFFFFF',
          weight: 3,
          opacity: 1,
          fillOpacity: 1
        })
        .addTo(map)
        .bindPopup('<strong>Your Location</strong>');
      `
      : '';

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
          <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
          <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
          <style>
            body {
              margin: 0;
              padding: 0;
            }
            #map {
              width: 100vw;
              height: 100vh;
            }
            .leaflet-popup-content-wrapper {
              border-radius: 8px;
              box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            }
            .leaflet-popup-content {
              margin: 12px;
            }
          </style>
        </head>
        <body>
          <div id="map"></div>
          <script>
            // Initialize map
            const map = L.map('map', {
              zoomControl: false,
              attributionControl: false
            }).setView([${centerLat}, ${centerLng}], ${zoom});

            // Add OpenStreetMap tile layer (free!)
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
              maxZoom: 19,
              attribution: '© OpenStreetMap contributors'
            }).addTo(map);

            // Add user location marker
            ${userMarkerJS}

            // Add store markers
            ${markersJS}

            // Fit bounds to show all markers if we have stores or surveys
            ${
              stores.length + surveys.length > 1
                ? `
              const bounds = L.latLngBounds([
                ${stores.map((s) => `[${s.gps_latitude}, ${s.gps_longitude}]`).join(',\n')}${stores.length > 0 && surveys.length > 0 ? ',' : ''}
                ${surveys.map((s) => `[${s.gps_latitude}, ${s.gps_longitude}]`).join(',\n')}
              ]);
              map.fitBounds(bounds, { padding: [50, 50] });
            `
                : ''
            }
          </script>
        </body>
      </html>
    `;
  };

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.container}>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#38BDF8" />
            <Text fontSize="$4" color="#0F172A" marginTop="$4">
              Loading map...
            </Text>
          </View>
        </View>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.container}>
        {/* Map Container - Full Screen */}
        <View style={styles.mapContainer}>
        <WebView
          ref={webViewRef}
          source={{ html: generateMapHTML() }}
          style={styles.map}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={true}
          scrollEnabled={true}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          androidLayerType="hardware"
          renderLoading={() => (
            <View style={styles.webViewLoading}>
              <ActivityIndicator size="large" color="#38BDF8" />
            </View>
          )}
        />

        {/* Back Button */}
        <TouchableOpacity
          style={[styles.backButton, { top: insets.top + 16 }]}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <ArrowLeft size={24} color="#0F172A" />
        </TouchableOpacity>

        {/* Today's Survey Count */}
        <View style={[styles.surveyCountBox, { top: insets.top + 16 }]}>
          <YStack backgroundColor="white" padding="$3" borderRadius="$3" alignItems="center">
            <Text fontSize="$7" fontWeight="800" color="#38BDF8">
              {getTodaySurveyCount()}
            </Text>
            <Text fontSize="$2" fontWeight="600" color="$gray10">
              Surveys Today
            </Text>
          </YStack>
        </View>
      </View>
    </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  map: {
    flex: 1,
  },
  webViewLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  backButton: {
    position: 'absolute',
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  surveyCountBox: {
    position: 'absolute',
    right: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
});
