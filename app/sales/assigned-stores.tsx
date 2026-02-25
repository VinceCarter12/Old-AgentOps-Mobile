import { useState, useEffect } from "react";
import {
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { YStack, XStack, Text, Card, Spinner } from "tamagui";
import { useRouter, Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  Store,
  Phone,
  MapPin,
  Calendar,
  CheckCircle2,
} from "@tamagui/lucide-icons";
import { LinearGradient } from "expo-linear-gradient";
import { supabase } from "../../lib/supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNetworkStatus } from "../../hooks/useNetworkStatus";

const THEME = {
  primary: "#58a375",
  primaryDark: "#3d6b4f",
  background: "#F8FAFC",
  cardBg: "#FFFFFF",
  text: {
    primary: "#0F172A",
    secondary: "#64748B",
    tertiary: "#94A3B8",
  },
  status: {
    pending: "#F59E0B",
    visited: "#10B981",
    cancelled: "#EF4444",
  },
};

interface AssignedStore {
  id: string;
  survey_id: string;
  store_name: string;
  contact_number: string;
  address: string;
  gps_latitude: number;
  gps_longitude: number;
  assigned_at: string;
  notes: string | null;
}

export default function AssignedStoresScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isOnline = useNetworkStatus();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [assignedStores, setAssignedStores] = useState<AssignedStore[]>([]);

  useEffect(() => {
    fetchAssignedStores();
  }, [isOnline]);

  const fetchAssignedStores = async () => {
    // Check network status FIRST before any Supabase calls
    if (!isOnline) {
      // Load from cache when offline
      try {
        const cachedStores = await AsyncStorage.getItem(
          "cached_assigned_stores",
        );
        if (cachedStores) {
          const parsedStores = JSON.parse(cachedStores);
          setAssignedStores(parsedStores);
        } else {
          setAssignedStores([]);
        }
      } catch (cacheError) {
        setAssignedStores([]);
      }
      setLoading(false);
      setRefreshing(false);
      return;
    }

    // Only proceed with network calls if online
    try {
      // Get current user session (always fetch fresh, don't use cache)
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      // Get user's integer ID
      const { data: userData, error: userError } = await supabase
        .from("users")
        .select("id, email, name")
        .eq("email", session.user.email)
        .single();

      if (userError) throw userError;
      if (!userData) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      console.log("User data for assignments:", userData);

      // Fetch assigned stores (surveys) for this sales agent
      const { data, error } = await supabase
        .from("surveys")
        .select(
          `
          id,
          store_name,
          contact_number,
          address,
          gps_latitude,
          gps_longitude,
          assigned_at,
          assigned_to_name
        `,
        )
        .eq("assigned_to_id", userData.id)
        .order("assigned_at", { ascending: false });

      console.log("Query result - error:", error);
      console.log("Query result - data:", data);

      if (error) throw error;

      // Transform the data
      const transformedStores =
        data?.map((survey: any) => ({
          id: survey.id.toString(),
          survey_id: survey.id.toString(),
          store_name: survey.store_name,
          contact_number: survey.contact_number,
          address: survey.address,
          gps_latitude: survey.gps_latitude,
          gps_longitude: survey.gps_longitude,
          assigned_at: survey.assigned_at || new Date().toISOString(),
          notes: null,
        })) || [];

      setAssignedStores(transformedStores);

      // Cache stores data
      try {
        await AsyncStorage.setItem(
          "cached_assigned_stores",
          JSON.stringify(transformedStores),
        );
      } catch (cacheError) {
        // Silent - caching is optional
      }
    } catch (error: any) {
      console.error("Error fetching assigned stores:", error);
      // Load from cache on error
      try {
        const cachedStores = await AsyncStorage.getItem(
          "cached_assigned_stores",
        );
        if (cachedStores) {
          const parsedStores = JSON.parse(cachedStores);
          setAssignedStores(parsedStores);
        } else {
          setAssignedStores([]);
        }
      } catch (cacheError) {
        setAssignedStores([]);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    if (!isOnline) {
      setRefreshing(false);
      return;
    }
    setRefreshing(true);
    fetchAssignedStores();
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const handleStorePress = (store: AssignedStore) => {
    // Navigate to store details screen
    router.push({
      pathname: "/sales/store-details",
      params: {
        assignmentId: store.id,
        surveyId: store.survey_id,
      },
    });
  };

  if (loading) {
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
          color={THEME.text.secondary}
          fontSize="$5"
          fontWeight="600"
        >
          Loading Assigned Stores...
        </Text>
      </YStack>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <YStack flex={1} backgroundColor={THEME.background} position="relative">
        {/* Header with Gradient */}
        <LinearGradient
          colors={["#1a1817", "#2d4a3e", "#58a375"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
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

          <YStack alignItems="center" marginBottom="$3">
            <Text color="#ffffff" fontSize="$7" fontWeight="700">
              Assigned Stores
            </Text>
            <Text
              color="rgba(255,255,255,0.8)"
              fontSize="$3"
              marginTop="$1"
            >
              {assignedStores.length} store
              {assignedStores.length !== 1 ? "s" : ""} assigned to you
            </Text>
          </YStack>
        </LinearGradient>

        {/* Store List */}
        <ScrollView
          contentContainerStyle={{ padding: 16 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[THEME.primary]}
              tintColor={THEME.primary}
            />
          }
        >
          {assignedStores.length === 0 ? (
            <Card
              backgroundColor={THEME.cardBg}
              padding="$6"
              marginTop="$8"
              borderRadius="$5"
              alignItems="center"
            >
              <Store size={64} color={THEME.text.tertiary} strokeWidth={1.5} />
              <Text
                fontSize="$6"
                fontWeight="700"
                color={THEME.text.primary}
                marginTop="$4"
                textAlign="center"
              >
                No Stores Assigned
              </Text>
              <Text
                fontSize="$3"
                color={THEME.text.secondary}
                marginTop="$2"
                textAlign="center"
              >
                You don&apos;t have any assigned stores yet. Check back later or
                contact your admin.
              </Text>
            </Card>
          ) : (
            <YStack gap="$3">
              {assignedStores.map((store) => (
                <TouchableOpacity
                  key={store.id}
                  onPress={() => handleStorePress(store)}
                  activeOpacity={0.8}
                >
                  <Card
                    backgroundColor={THEME.cardBg}
                    padding="$4"
                    borderRadius="$4"
                    borderLeftWidth={4}
                    borderLeftColor={THEME.primary}
                  >
                    <YStack gap="$3">
                      {/* Store Name */}
                      <YStack gap="$1">
                        <Text
                          fontSize="$5"
                          fontWeight="700"
                          color={THEME.text.primary}
                        >
                          {store.store_name}
                        </Text>
                        {store.address && (
                          <Text
                            fontSize="$2"
                            color={THEME.text.secondary}
                            numberOfLines={2}
                          >
                            {store.address}
                          </Text>
                        )}
                      </YStack>

                      {/* Contact Info */}
                      {store.contact_number && (
                        <XStack alignItems="center" gap="$2">
                          <Phone size={16} color={THEME.text.secondary} />
                          <Text
                            fontSize="$3"
                            color={THEME.text.secondary}
                            fontWeight="500"
                          >
                            {store.contact_number}
                          </Text>
                        </XStack>
                      )}

                      {/* Assignment Date */}
                      <XStack
                        paddingTop="$2"
                        borderTopWidth={1}
                        borderTopColor="$gray4"
                        alignItems="center"
                        gap="$2"
                      >
                        <Calendar size={14} color={THEME.text.tertiary} />
                        <Text fontSize="$2" color={THEME.text.tertiary}>
                          Assigned: {formatDate(store.assigned_at)}
                        </Text>
                      </XStack>
                    </YStack>
                  </Card>
                </TouchableOpacity>
              ))}
            </YStack>
          )}
        </ScrollView>
      </YStack>
    </>
  );
}

const styles = StyleSheet.create({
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
