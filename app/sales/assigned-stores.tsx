import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronRight,
  MapPin,
  Phone,
  ShoppingCart,
  Store,
} from "@tamagui/lucide-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Spinner, Text, XStack, YStack } from "tamagui";
import { useNetworkStatus } from "../../hooks/useNetworkStatus";
import { supabase } from "../../lib/supabase";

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
  visited_today?: boolean;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const fetchAssignedStores = async () => {
    if (!isOnline) {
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
      } catch {
        setAssignedStores([]);
      }
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      console.log('[AssignedStores] email:', session.user.email);
      console.log('[AssignedStores] metadata:', session.user.user_metadata);

      // Get integer user ID from public.users (assigned_to_id is an integer, not a UUID)
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id, name')
        .ilike('email', session.user.email)
        .single();

      console.log('[AssignedStores] userData:', userData, 'userError:', userError?.message);

      // Build the surveys query — prefer integer ID match, fall back to name match
      let surveysQuery = supabase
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
        .order("assigned_at", { ascending: false });

      if (userData?.id) {
        console.log('[AssignedStores] querying by assigned_to_id:', userData.id);
        surveysQuery = surveysQuery.eq("assigned_to_id", userData.id);
      } else {
        // Fallback: match by name from auth metadata
        const metaName = session.user.user_metadata?.name;
        console.log('[AssignedStores] fallback query by name:', metaName);
        if (!metaName) {
          setLoading(false);
          setRefreshing(false);
          return;
        }
        surveysQuery = surveysQuery.eq("assigned_to_name", metaName);
      }

      const { data, error } = await surveysQuery;
      console.log('[AssignedStores] surveys result:', data?.length, 'rows, error:', error?.message);

      if (error) throw error;

      // Get today's start date
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Fetch today's visit logs for this user
      const { data: visitLogs } = userData?.id
        ? await supabase
            .from("visit_logs")
            .select("store_id")
            .eq("user_id", userData.id)
            .gte("timestamp", today.toISOString())
        : { data: null };

      const visitedStoreIds = new Set(
        visitLogs?.map((v: any) => v.store_id.toString()) || [],
      );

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
          visited_today: visitedStoreIds.has(survey.id.toString()),
        })) || [];

      setAssignedStores(transformedStores);

      try {
        await AsyncStorage.setItem(
          "cached_assigned_stores",
          JSON.stringify(transformedStores),
        );
      } catch {
        // Silent
      }
    } catch (error: any) {
      console.error("Error fetching assigned stores:", error);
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
      } catch {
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: "/sales/store-details",
      params: {
        assignmentId: store.id,
        surveyId: store.survey_id,
      },
    });
  };

  const handleRecordPurchase = (store: AssignedStore, e: any) => {
    e.stopPropagation();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: "/sales/record-purchase",
      params: {
        surveyId: store.survey_id,
        storeName: store.store_name,
        contactNumber: store.contact_number,
        address: store.address,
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
      <YStack flex={1} backgroundColor={THEME.background}>
        {/* Header with Gradient */}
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
          <XStack alignItems="center" gap="$3" marginBottom="$3">
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.backButton}
            >
              <ArrowLeft size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <YStack flex={1}>
              <Text color="#FFFFFF" fontSize="$8" fontWeight="900">
                Assigned Stores
              </Text>
              <Text color="rgba(255,255,255,0.9)" fontSize="$3">
                {assignedStores.length} store
                {assignedStores.length !== 1 ? "s" : ""} assigned
              </Text>
            </YStack>
          </XStack>
        </LinearGradient>

        {/* Store List */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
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
            <YStack
              backgroundColor={THEME.cardBg}
              borderRadius="$4"
              padding="$6"
              marginTop="$8"
              alignItems="center"
              borderWidth={1}
              borderColor="#E2E8F0"
            >
              <YStack
                width={80}
                height={80}
                borderRadius={40}
                backgroundColor={`${THEME.primary}15`}
                justifyContent="center"
                alignItems="center"
              >
                <Store size={40} color={THEME.primary} />
              </YStack>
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
                maxWidth={280}
              >
                You don&#39;t have any assigned stores yet. Check back later or
                contact your admin.
              </Text>
            </YStack>
          ) : (
            <YStack gap="$3">
              {assignedStores.map((store, index) => (
                <TouchableOpacity
                  key={store.id}
                  onPress={() => handleStorePress(store)}
                  activeOpacity={0.7}
                >
                  <YStack style={styles.card}>
                    {/* Header Row */}
                    <XStack
                      justifyContent="space-between"
                      alignItems="flex-start"
                      marginBottom="$2"
                    >
                      <XStack alignItems="center" gap="$2" flex={1}>
                        <YStack
                          width={36}
                          height={36}
                          borderRadius={18}
                          backgroundColor={THEME.primary}
                          justifyContent="center"
                          alignItems="center"
                        >
                          <Text fontSize="$4" fontWeight="900" color="#FFFFFF">
                            {index + 1}
                          </Text>
                        </YStack>
                        <YStack flex={1}>
                          <Text
                            fontSize="$6"
                            fontWeight="800"
                            color={THEME.text.primary}
                            numberOfLines={1}
                          >
                            {store.store_name}
                          </Text>
                          {store.visited_today && (
                            <XStack alignItems="center" gap="$2" marginTop="$2">
                              <CheckCircle2 size={14} color="#10B981" />
                              <Text
                                fontSize="$3"
                                fontWeight="700"
                                color="#10B981"
                              >
                                Visited Today
                              </Text>
                            </XStack>
                          )}
                        </YStack>
                      </XStack>
                      <ChevronRight size={20} color={THEME.text.tertiary} />
                    </XStack>

                    {/* Info Row */}
                    <YStack gap="$2" marginBottom="$3">
                      {store.address && (
                        <XStack alignItems="flex-start" gap="$2">
                          <MapPin
                            size={16}
                            color={THEME.text.secondary}
                            style={{ marginTop: 2 }}
                          />
                          <Text
                            fontSize="$3"
                            color={THEME.text.secondary}
                            flex={1}
                            numberOfLines={1}
                          >
                            {store.address}
                          </Text>
                        </XStack>
                      )}
                      {store.contact_number && (
                        <XStack alignItems="center" gap="$2">
                          <Phone size={16} color={THEME.text.secondary} />
                          <Text fontSize="$3" color={THEME.text.secondary}>
                            {store.contact_number}
                          </Text>
                        </XStack>
                      )}
                      <XStack alignItems="center" gap="$2">
                        <Calendar size={16} color={THEME.text.tertiary} />
                        <Text fontSize="$3" color={THEME.text.tertiary}>
                          Assigned: {formatDate(store.assigned_at)}
                        </Text>
                      </XStack>
                    </YStack>

                    {/* Action Button */}
                    <TouchableOpacity
                      onPress={(e) => handleRecordPurchase(store, e)}
                      style={styles.actionButton}
                    >
                      <ShoppingCart size={16} color="#FFFFFF" />
                      <Text fontSize="$3" fontWeight="700" color="#FFFFFF">
                        Record Purchase
                      </Text>
                    </TouchableOpacity>
                  </YStack>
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
  card: {
    backgroundColor: THEME.cardBg,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  actionButton: {
    backgroundColor: THEME.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
});
