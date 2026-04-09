import { useState, useEffect, useCallback } from 'react';
import { View, FlatList, TouchableOpacity, RefreshControl, Alert, StyleSheet } from 'react-native';
import { Text, YStack, XStack, Spinner } from 'tamagui';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'expo-router';
import { Package, MapPin, Calendar, CheckCircle, ChevronRight, Clock, Plus, Users, TrendingUp, Building2, ClipboardList } from '@tamagui/lucide-icons';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type StoreCategory = 'PROSPECT' | 'NEW' | 'EXISTING';

interface AssignedStore {
  id: string;
  store_id: string;
  assigned_at: string;
  notes: string | null;
  store: {
    store_name: string;
    address: string | null;
    city: string | null;
    gps_latitude: number;
    gps_longitude: number;
    store_category: StoreCategory;
    first_purchase_date: string | null;
  };
  today_visit: {
    id: string;
    status: string;
  } | null;
}

export default function SalesHomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [assignments, setAssignments] = useState<AssignedStore[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<StoreCategory>('PROSPECT');

  const requestLocationPermission = useCallback(async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Location permission is required to complete visits.');
    }
  }, []);

  useEffect(() => {
    requestLocationPermission();
    fetchAssignments();
  }, [requestLocationPermission]);

  const getCurrentLocation = async () => {
    try {
      await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      // Location permission refreshed
    } catch (error) {
      console.error('Error getting location:', error);
    }
  };

  const fetchAssignments = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const today = new Date().toISOString().split('T')[0];

      const { data, error } = await supabase
        .from('store_assignments')
        .select(`
          id,
          store_id,
          assigned_at,
          notes,
          store:stores (
            store_name,
            address,
            city,
            gps_latitude,
            gps_longitude,
            store_category,
            first_purchase_date
          ),
          today_visit:sales_visits!assignment_id (
            id,
            status,
            visit_date
          )
        `)
        .eq('sales_agent_id', user.id)
        .eq('status', 'ACTIVE')
        .order('assigned_at', { ascending: false });

      if (error) throw error;

      const transformedData = (data || [])
        .filter((assignment: any) => assignment.store !== null && assignment.store !== undefined)
        .map((assignment: any) => {
          const todayVisit = assignment.today_visit?.find(
            (visit: any) => visit.visit_date === today
          );

          return {
            ...assignment,
            today_visit: todayVisit || null,
          };
        });

      setAssignments(transformedData);
    } catch (error: any) {
      console.error('Error fetching assignments:', error);
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    getCurrentLocation();
    fetchAssignments();
  }, []);

  const handleStorePress = (assignment: AssignedStore) => {
    if (!assignment.store) return;
    router.push({
      pathname: '/sales/visit',
      params: {
        assignmentId: assignment.id,
        storeId: assignment.store_id,
        storeName: assignment.store.store_name,
        storeLatitude: assignment.store.gps_latitude,
        storeLongitude: assignment.store.gps_longitude,
        hasVisit: assignment.today_visit ? 'true' : 'false',
        visitStatus: assignment.today_visit?.status || '',
      },
    });
  };

  const getVisitStatus = (assignment: AssignedStore) => {
    if (!assignment.today_visit) {
      return { text: 'Not Visited', color: '#f59e0b', bgColor: '#fef3c7', icon: Clock };
    }
    if (assignment.today_visit.status === 'COMPLETED') {
      return { text: 'Visited Today', color: '#2b805c', bgColor: '#dcfce7', icon: CheckCircle };
    }
    return { text: 'In Progress', color: '#2b805c', bgColor: '#dcfce7', icon: Package };
  };

  const getCategoryInfo = (category: StoreCategory) => {
    switch (category) {
      case 'PROSPECT':
        return { label: 'Prospects', icon: Users, color: '#3b82f6', bgColor: '#dbeafe' };
      case 'NEW':
        return { label: 'New', icon: TrendingUp, color: '#10b981', bgColor: '#d1fae5' };
      case 'EXISTING':
        return { label: 'Existing', icon: Building2, color: '#8b5cf6', bgColor: '#ede9fe' };
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const completedCount = assignments.filter(a => a.today_visit?.status === 'COMPLETED').length;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const pendingCount = assignments.filter(a => !a.today_visit).length;

  // Filter assignments by selected category
  const filteredAssignments = assignments.filter(
    a => a.store.store_category === selectedCategory
  );

  // Category counts
  const prospectCount = assignments.filter(a => a.store.store_category === 'PROSPECT').length;
  const newCount = assignments.filter(a => a.store.store_category === 'NEW').length;
  const existingCount = assignments.filter(a => a.store.store_category === 'EXISTING').length;

  const StoreCard = ({ item }: { item: AssignedStore }) => {
    const visitStatus = getVisitStatus(item);
    const StatusIcon = visitStatus.icon;
    const isCompleted = item.today_visit?.status === 'COMPLETED';
    const categoryInfo = getCategoryInfo(item.store.store_category);
    const CategoryIcon = categoryInfo.icon;

    return (
      <TouchableOpacity
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          handleStorePress(item);
        }}
        activeOpacity={0.7}
        style={styles.storeCard}
      >
        <View style={[
          styles.cardContent,
          isCompleted && styles.cardContentCompleted
        ]}>
          {/* Status indicator bar */}
          <View style={[styles.statusBar, { backgroundColor: categoryInfo.color }]} />

          <View style={styles.cardInner}>
            {/* Header */}
            <XStack justifyContent="space-between" alignItems="flex-start">
              <XStack alignItems="center" gap="$3" flex={1}>
                <View style={[
                  styles.storeIcon,
                  { backgroundColor: categoryInfo.color }
                ]}>
                  <CategoryIcon size={22} color="white" />
                </View>
                <YStack flex={1}>
                  <Text
                    fontSize={17}
                    fontWeight="700"
                    color="#1e293b"
                    numberOfLines={1}
                  >
                    {item.store.store_name}
                  </Text>
                  <XStack alignItems="center" gap="$1.5" marginTop="$1">
                    <MapPin size={13} color="#64748b" />
                    <Text fontSize={13} color="#64748b" numberOfLines={1} flex={1}>
                      {item.store.city || 'No location'}
                    </Text>
                  </XStack>
                </YStack>
              </XStack>

              <YStack gap="$1.5" alignItems="flex-end">
                <View style={[styles.statusBadge, { backgroundColor: categoryInfo.bgColor }]}>
                  <Text fontSize={11} fontWeight="700" color={categoryInfo.color}>
                    {categoryInfo.label}
                  </Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: visitStatus.bgColor }]}>
                  <StatusIcon size={12} color={visitStatus.color} />
                  <Text fontSize={11} fontWeight="700" color={visitStatus.color}>
                    {visitStatus.text}
                  </Text>
                </View>
              </YStack>
            </XStack>

            {/* Address */}
            {item.store.address && (
              <View style={styles.addressContainer}>
                <Text fontSize={14} color="#64748b" numberOfLines={2}>
                  {item.store.address}
                </Text>
              </View>
            )}

            {/* Notes */}
            {item.notes && (
              <View style={styles.noteContainer}>
                <Text fontSize={13} color="#166534" fontWeight="500">
                  📝 {item.notes}
                </Text>
              </View>
            )}

            {/* Footer */}
            <XStack
              justifyContent="space-between"
              alignItems="center"
              marginTop="$3"
              paddingTop="$3"
              borderTopWidth={1}
              borderTopColor="#f1f5f9"
            >
              <XStack alignItems="center" gap="$1.5">
                <Calendar size={14} color="#94a3b8" />
                <Text fontSize={13} color="#94a3b8">
                  Assigned: {new Date(item.assigned_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric'
                  })}
                </Text>
              </XStack>

              <XStack alignItems="center" gap="$1">
                <Text fontSize={14} fontWeight="600" color="#2b805c">
                  {isCompleted ? 'View Details' : 'Start Visit'}
                </Text>
                <ChevronRight size={18} color="#2b805c" />
              </XStack>
            </XStack>

            {/* Daily Reset Notice */}
            {isCompleted && (
              <View style={{
                backgroundColor: '#f0fdf4',
                padding: 8,
                borderRadius: 8,
                marginTop: 8,
              }}>
                <Text fontSize={11} color="#166534" textAlign="center">
                  Can visit again tomorrow after 12:00 AM
                </Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor="#f8fafc">
        <Spinner size="large" color="#2b805c" />
        <Text marginTop="$4" color="#64748b" fontSize={15}>Loading assignments...</Text>
      </YStack>
    );
  }

  return (
    <YStack flex={1} backgroundColor="#f8fafc" position="relative">
      {/* Header */}
      <LinearGradient
        colors={['#1e5c44', '#2b805c']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, { paddingTop: insets.top + 20 }]}
      >
        <XStack justifyContent="space-between" alignItems="flex-start">
          <YStack gap="$1">
            <Text fontSize={28} fontWeight="800" color="white">
              My Stores
            </Text>
            <Text fontSize={15} color="white" opacity={0.9}>
              {assignments.length} {assignments.length === 1 ? 'store' : 'stores'} assigned to you
            </Text>
          </YStack>

          {/* Activities Button */}
          <TouchableOpacity
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push('/sales/activities');
            }}
            style={styles.activitiesButton}
            activeOpacity={0.8}
          >
            <ClipboardList size={20} color="white" />
            <Text fontSize={13} fontWeight="700" color="white">
              Activities
            </Text>
          </TouchableOpacity>
        </XStack>

        {/* Category Tabs */}
        <XStack gap="$2" marginTop="$5">
          {(['PROSPECT', 'NEW', 'EXISTING'] as StoreCategory[]).map((category) => {
            const categoryInfo = getCategoryInfo(category);
            const CategoryIcon = categoryInfo.icon;
            const isSelected = selectedCategory === category;
            const count = category === 'PROSPECT' ? prospectCount : category === 'NEW' ? newCount : existingCount;

            return (
              <TouchableOpacity
                key={category}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedCategory(category);
                }}
                style={[
                  styles.categoryTab,
                  isSelected && styles.categoryTabActive
                ]}
                activeOpacity={0.7}
              >
                <View style={[
                  styles.categoryIconContainer,
                  { backgroundColor: isSelected ? 'white' : 'rgba(255, 255, 255, 0.2)' }
                ]}>
                  <CategoryIcon size={16} color={isSelected ? categoryInfo.color : 'white'} />
                </View>
                <YStack>
                  <Text fontSize={18} fontWeight="800" color="white">
                    {count}
                  </Text>
                  <Text fontSize={11} color="white" opacity={isSelected ? 1 : 0.8}>
                    {categoryInfo.label}
                  </Text>
                </YStack>
              </TouchableOpacity>
            );
          })}
        </XStack>
      </LinearGradient>

      {/* Store List */}
      <FlatList
        data={filteredAssignments}
        renderItem={({ item }) => <StoreCard item={item} />}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#2b805c"
          />
        }
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIconContainer}>
              <Package size={40} color="#2b805c" />
            </View>
            <Text fontSize={20} fontWeight="700" color="#1e293b" marginTop="$4">
              No {getCategoryInfo(selectedCategory).label} Stores
            </Text>
            <Text fontSize={15} color="#64748b" textAlign="center" marginTop="$2">
              {selectedCategory === 'PROSPECT'
                ? 'Start courting stores and add them as prospects.'
                : selectedCategory === 'NEW'
                  ? 'When prospects make their first purchase, they will appear here.'
                  : 'After 1 year, new customers will move to existing customers.'}
            </Text>
          </View>
        }
      />

      {/* Floating Action Button - Only show in PROSPECT view */}
      {selectedCategory === 'PROSPECT' && (
        <View style={[styles.fabContainer, { bottom: insets.bottom + 20 }]}>
          <TouchableOpacity
            style={styles.fab}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.push('/survey/add');
            }}
            activeOpacity={0.8}
          >
            <Plus size={28} color="white" />
            <Text fontSize={16} fontWeight="700" color="white">
              Add Prospect
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </YStack>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingBottom: 24,
    paddingHorizontal: 20,
  },
  activitiesButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  categoryTab: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  categoryTabActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  categoryIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 14,
    padding: 14,
  },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    padding: 16,
    paddingTop: 20,
  },
  storeCard: {
    marginBottom: 14,
    borderRadius: 16,
    overflow: 'hidden',
  },
  cardContent: {
    backgroundColor: 'white',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    overflow: 'hidden',
  },
  cardContentCompleted: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  statusBar: {
    width: 4,
  },
  cardInner: {
    flex: 1,
    padding: 16,
  },
  storeIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  addressContainer: {
    marginTop: 12,
    paddingLeft: 58,
  },
  noteContainer: {
    marginTop: 12,
    backgroundColor: '#ecfdf5',
    padding: 12,
    borderRadius: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#2b805c',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fabContainer: {
    position: 'absolute',
    right: 20,
    zIndex: 1000,
  },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2b805c',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 50,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
});