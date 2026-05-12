import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ArrowLeft,
  Briefcase,
  LogOut,
  Mail,
  Phone,
  Shield,
  User,
} from "@tamagui/lucide-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Separator, Text, XStack, YStack } from "tamagui";
import { useNetworkStatus } from "../hooks/useNetworkStatus";
import { offlineStorage } from "../lib/offlineStorage";
import { offlineSyncService } from "../lib/offlineSync";
import { supabase } from "../lib/supabase";
import { Profile } from "../lib/types";

const THEME = {
  primary: "#58a375",
  primaryDark: "#1a1817",
  gradientStart: "#1a1817",
  gradientMiddle: "#2d4a3e",
  gradientEnd: "#58a375",
  iconBg: "#e8f5ed",
  textPrimary: "#0F172A",
  textSecondary: "#64748B",
  background: "#F8FAFC",
  cardBg: "#FFFFFF",
};

// Helper function to convert text to Title Case
const toTitleCase = (str: string) => {
  if (!str) return "";
  return str
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

export default function AccountScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState<Profile | null>(null);
  const [email, setEmail] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [initializing, setInitializing] = useState(true);
  const isOnline = useNetworkStatus();

  useEffect(() => {
    fetchUserData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const fetchUserData = async () => {
    setInitializing(true);

    // Check network status FIRST before any Supabase calls
    if (!isOnline) {
      // Load from cache when offline (no error logging - this is expected)
      try {
        const cachedUser = await AsyncStorage.getItem("cached_user_profile");
        const cachedEmail = await AsyncStorage.getItem("cached_user_email");

        if (cachedUser) {
          setUser(JSON.parse(cachedUser));
        }
        if (cachedEmail) {
          setEmail(cachedEmail);
        }
      } catch {
        // Silent failure - expected when offline
      }
      setLoading(false);
      setInitializing(false);
      return;
    }

    // Only proceed with network calls if online
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        setLoading(false);
        setInitializing(false);
        return;
      }

      setEmail(session.user.email || "");

      // Try profiles table first (correct table for mobile users)
      let { data: userData, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .single();

      // Fallback to users table if profiles has no data
      if (!userData || !userData.role) {
        const { data: fallbackData } = await supabase
          .from("users")
          .select("*")
          .eq("email", session.user.email)
          .single();

        if (fallbackData) {
          userData = fallbackData;
        }
      }

      // Third fallback: use auth user_metadata (always set by admin panel at creation)
      if (!userData || (!userData.full_name && !userData.name)) {
        const meta = session.user.user_metadata;
        if (meta?.name || meta?.role) {
          userData = {
            id: session.user.id,
            email: session.user.email,
            full_name: meta.name ?? null,
            name: meta.name ?? null,
            role: meta.role ?? null,
            avatar_url: null,
            phone_number: null,
            assigned_territory: null,
          };
        }
      }

      if (error && !userData) {
        // Load from cache on error
        try {
          const cachedUser = await AsyncStorage.getItem("cached_user_profile");
          const cachedEmail = await AsyncStorage.getItem("cached_user_email");

          if (cachedUser) {
            setUser(JSON.parse(cachedUser));
          }
          if (cachedEmail) {
            setEmail(cachedEmail);
          }
        } catch {
          // Silent - cache may not exist yet
        }
      } else if (userData) {
        // Map table fields to Profile format (profiles uses full_name/avatar_url, users uses name/avatar)
        const profileData: Profile = {
          id: userData.id,
          email: userData.email ?? session.user.email,
          full_name: userData.full_name ?? userData.name ?? null,
          role: (userData.role || "").toLowerCase() as Profile["role"],
          avatar_url: userData.avatar_url ?? userData.avatar ?? null,
          phone_number: userData.phone_number ?? null,
          assigned_territory: userData.assigned_territory ?? null,
        };
        setUser(profileData);
        // Cache user data
        try {
          await AsyncStorage.setItem(
            "cached_user_profile",
            JSON.stringify(profileData),
          );
          await AsyncStorage.setItem(
            "cached_user_email",
            session.user.email || "",
          );
        } catch {
          // Silent - caching is optional
        }
      }
    } catch {
      // Load from cache on error
      try {
        const cachedUser = await AsyncStorage.getItem("cached_user_profile");
        const cachedEmail = await AsyncStorage.getItem("cached_user_email");

        if (cachedUser) {
          setUser(JSON.parse(cachedUser));
        }
        if (cachedEmail) {
          setEmail(cachedEmail);
        }
      } catch {
        // Silent - cache may not exist yet
      }
    } finally {
      setLoading(false);
      setInitializing(false);
    }
  };

  const handleLogout = async () => {
    if (!isOnline) {
      Alert.alert(
        "Offline",
        "You cannot logout while offline. Please connect to the internet and try again.",
      );
      return;
    }

    Alert.alert("Logout", "Are you sure you want to logout?", [
      {
        text: "Cancel",
        style: "cancel",
      },
      {
        text: "Logout",
        style: "destructive",
        onPress: async () => {
          setLoading(true);
          try {
            // Clear all offline data before signing out
            console.log("Clearing all offline data on logout...");

            // IMPORTANT: Sign out from Supabase FIRST to clear auth tokens
            const { error } = await supabase.auth.signOut();
            if (error) {
              throw error;
            }

            // Clear offline sync service data (SQLite)
            await offlineSyncService.clearAllData();

            // Clear offline storage data (AsyncStorage)
            await offlineStorage.clearAllOfflineData();

            // Clear all user-specific AsyncStorage data
            await AsyncStorage.multiRemove([
              "cached_user_profile",
              "cached_user_email",
              "cached_user_id",
              "cached_user_info",
              "cached_map_stores",
              "cached_map_surveys",
              "cached_announcements",
              "cached_assigned_stores",
              "read_announcements",
              "announcements_last_read",
              "tracking_user_id",
              "tracking_attendance_id",
              "tracking_active",
              "supabase_session",
              "@update_banner_dismissed",
            ]);

            // Clear ALL Supabase auth tokens (in case there are project-specific keys)
            const allKeys = await AsyncStorage.getAllKeys();
            const supabaseKeys = allKeys.filter(key => key.startsWith("sb-") || key.includes("supabase"));
            if (supabaseKeys.length > 0) {
              await AsyncStorage.multiRemove(supabaseKeys);
            }

            console.log("All offline data and auth tokens cleared");

            router.replace("/");
          } catch (error: any) {
            console.error("Logout error:", error);
            Alert.alert("Error", error.message || "Failed to logout");
            setLoading(false);
          }
        },
      },
    ]);
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case "admin":
        return "Administrator";
      case "sub_admin":
        return "Sub Admin";
      case "surveyor":
        return "Surveyor";
      case "sales":
        return "Sales Agent";
      case "delivery":
        return "Delivery Driver";
      case "collector":
        return "Collector";
      default:
        return role;
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case "admin":
        return "#9333EA";
      case "sub_admin":
        return "#3B82F6";
      case "surveyor":
        return "#06B6D4";
      case "sales":
        return THEME.primary;
      case "delivery":
        return "#F97316";
      case "collector":
        return "#EAB308";
      default:
        return "#6B7280";
    }
  };

  // Initial loading screen
  if (initializing) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <YStack
          flex={1}
          justifyContent="center"
          alignItems="center"
          backgroundColor={THEME.background}
        >
          <Text color={THEME.textSecondary} fontSize="$5" fontWeight="600">
            Loading Account...
          </Text>
        </YStack>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.container}>
        {/* Header with Modern Gradient */}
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
          {/* Back Button */}
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.8}
          >
            <ArrowLeft size={24} color="#FFFFFF" />
          </TouchableOpacity>

          {/* Profile Header */}
          <View style={styles.headerContent}>
            {/* Avatar */}
            {user?.avatar_url ? (
              <Image
                source={{ uri: user.avatar_url }}
                style={styles.avatarLarge}
              />
            ) : (
              <View style={styles.avatarLarge}>
                <Text fontSize={36} fontWeight="800" color="#FFFFFF">
                  {user?.full_name
                    ? toTitleCase(user.full_name).charAt(0)
                    : "U"}
                </Text>
              </View>
            )}

            <Text
              fontSize={28}
              fontWeight="800"
              color="#FFFFFF"
              marginTop={16}
              textAlign="center"
              numberOfLines={2}
              style={{ maxWidth: "90%" }}
            >
              {user?.full_name ? toTitleCase(user.full_name) : "Unknown"}
            </Text>

            {user?.role && (
              <View
                style={[
                  styles.roleBadge,
                  { backgroundColor: getRoleBadgeColor(user.role) },
                ]}
              >
                <Shield size={14} color="#FFFFFF" />
                <Text fontSize={13} fontWeight="700" color="#FFFFFF">
                  {getRoleLabel(user.role)}
                </Text>
              </View>
            )}
          </View>
        </LinearGradient>

        {/* Content */}
        <ScrollView
          style={styles.contentContainer}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            {/* Contact Information Card */}
            <View style={styles.card}>
              <Text
                fontSize={18}
                fontWeight="800"
                color={THEME.textPrimary}
                marginBottom={20}
              >
                Contact Information
              </Text>

              <YStack gap="$4">
                {/* Email */}
                <XStack gap="$3" alignItems="center">
                  <View
                    style={[
                      styles.iconCircle,
                      { backgroundColor: THEME.iconBg },
                    ]}
                  >
                    <Mail size={22} color={THEME.primary} />
                  </View>
                  <YStack flex={1}>
                    <Text
                      fontSize={12}
                      color={THEME.textSecondary}
                      marginBottom={4}
                      fontWeight="600"
                    >
                      EMAIL ADDRESS
                    </Text>
                    <Text
                      fontSize={16}
                      fontWeight="600"
                      color={THEME.textPrimary}
                    >
                      {email || "N/A"}
                    </Text>
                  </YStack>
                </XStack>

                {user?.phone_number && (
                  <>
                    <Separator borderColor="#E2E8F0" />

                    {/* Phone */}
                    <XStack gap="$3" alignItems="center">
                      <View
                        style={[
                          styles.iconCircle,
                          { backgroundColor: THEME.iconBg },
                        ]}
                      >
                        <Phone size={22} color={THEME.primary} />
                      </View>
                      <YStack flex={1}>
                        <Text
                          fontSize={12}
                          color={THEME.textSecondary}
                          marginBottom={4}
                          fontWeight="600"
                        >
                          PHONE NUMBER
                        </Text>
                        <Text
                          fontSize={16}
                          fontWeight="600"
                          color={THEME.textPrimary}
                        >
                          {user.phone_number}
                        </Text>
                      </YStack>
                    </XStack>
                  </>
                )}
              </YStack>
            </View>

            {/* Account Details Card */}
            <View style={styles.card}>
              <Text
                fontSize={18}
                fontWeight="800"
                color={THEME.textPrimary}
                marginBottom={20}
              >
                Account Details
              </Text>

              <YStack gap="$4">
                {/* Full Name */}
                <XStack gap="$3" alignItems="center">
                  <View
                    style={[
                      styles.iconCircle,
                      { backgroundColor: THEME.iconBg },
                    ]}
                  >
                    <User size={22} color={THEME.primary} />
                  </View>
                  <YStack flex={1}>
                    <Text
                      fontSize={12}
                      color={THEME.textSecondary}
                      marginBottom={4}
                      fontWeight="600"
                    >
                      FULL NAME
                    </Text>
                    <Text
                      fontSize={16}
                      fontWeight="600"
                      color={THEME.textPrimary}
                      numberOfLines={2}
                    >
                      {user?.full_name ? toTitleCase(user.full_name) : "N/A"}
                    </Text>
                  </YStack>
                </XStack>

                <Separator borderColor="#E2E8F0" />

                {/* Role */}
                <XStack gap="$3" alignItems="center">
                  <View
                    style={[
                      styles.iconCircle,
                      { backgroundColor: THEME.iconBg },
                    ]}
                  >
                    <Briefcase size={22} color={THEME.primary} />
                  </View>
                  <YStack flex={1}>
                    <Text
                      fontSize={12}
                      color={THEME.textSecondary}
                      marginBottom={4}
                      fontWeight="600"
                    >
                      ROLE & POSITION
                    </Text>
                    <Text
                      fontSize={16}
                      fontWeight="600"
                      color={THEME.textPrimary}
                    >
                      {user?.role ? getRoleLabel(user.role) : "N/A"}
                    </Text>
                  </YStack>
                </XStack>
              </YStack>
            </View>

            {/* Logout Button */}
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={handleLogout}
              disabled={loading}
              activeOpacity={0.8}
            >
              <View style={styles.logoutContent}>
                <LogOut size={22} color="#EF4444" />
                <Text fontSize={17} fontWeight="700" color="#EF4444">
                  {loading ? "Logging out..." : "Logout"}
                </Text>
              </View>
            </TouchableOpacity>

          </View>
        </ScrollView>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.background,
  },
  header: {
    paddingBottom: 20,
  },
  backButton: {
    position: "absolute",
    top: 60,
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
  },
  headerContent: {
    alignItems: "center",
    paddingTop: 60,
  },
  avatarLarge: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 4,
    borderColor: "rgba(255, 255, 255, 0.3)",
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 12,
  },
  contentContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: 20,
    paddingBottom: 20,
  },
  content: {
    paddingHorizontal: 16,
    backgroundColor: THEME.background,
  },
  card: {
    backgroundColor: THEME.cardBg,
    borderRadius: 20,
    padding: 24,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  logoutButton: {
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#FEE2E2",
    backgroundColor: "#FEF2F2",
    marginTop: 8,
    overflow: "hidden",
  },
  logoutContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingVertical: 18,
    paddingHorizontal: 24,
  },
});
