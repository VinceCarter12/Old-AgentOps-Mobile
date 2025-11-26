import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, Image, Alert, RefreshControl, ActivityIndicator, TouchableOpacity } from 'react-native';
import { Text } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { Store, Profile } from '../../lib/types';

export default function SurveyorDashboard() {
  const router = useRouter();
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [user, setUser] = useState<Profile | null>(null);

  useEffect(() => {
    checkUserRole();
    fetchStores();
  }, []);

  const checkUserRole = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.replace('/');
      return;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .single();

    if (profile && profile.role !== 'surveyor') {
      Alert.alert('Access Denied', 'This section is only for surveyors.');
      router.replace('/');
      return;
    }

    setUser(profile);
  };

  const fetchStores = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data, error } = await supabase
        .from('stores')
        .select('*')
        .eq('created_by', session.user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setStores(data || []);
    } catch (error: any) {
      console.error('Error fetching stores:', error.message);
      Alert.alert('Error', 'Failed to load surveys');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchStores();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PENDING_SALES':
        return '#F59E0B'; // Orange
      case 'ACTIVE':
        return '#10B981'; // Green
      case 'INACTIVE':
        return '#6B7280'; // Gray
      case 'BLACKLISTED':
        return '#EF4444'; // Red
      default:
        return '#64748B';
    }
  };

  const getStatusLabel = (status: string) => {
    return status.replace('_', ' ');
  };

  const renderStoreCard = ({ item }: { item: Store }) => (
    <View style={styles.card}>
      <View style={styles.cardContent}>
        {/* Thumbnail */}
        <View style={styles.thumbnail}>
          {item.store_photo_url ? (
            <Image source={{ uri: item.store_photo_url }} style={styles.thumbnailImage} />
          ) : (
            <View style={styles.placeholderIcon}>
              <Text style={{ fontSize: 32, color: '#64748B' }}>🏪</Text>
            </View>
          )}
        </View>

        {/* Details */}
        <View style={styles.details}>
          <Text fontSize={16} fontWeight="bold" style={styles.storeName}>
            {item.store_name}
          </Text>
          {item.owner_name && (
            <Text fontSize={13} style={styles.ownerName}>
              Owner: {item.owner_name}
            </Text>
          )}
          {item.address && (
            <Text fontSize={12} style={styles.address} numberOfLines={1}>
              {item.address}
            </Text>
          )}
          <View style={styles.badgeRow}>
            <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
              <Text fontSize={11} fontWeight="bold" color="#FFFFFF">{getStatusLabel(item.status)}</Text>
            </View>
            {item.is_platinum_client && (
              <View style={styles.platinumBadge}>
                <Text fontSize={11} fontWeight="bold" color="#78350F">PLATINUM</Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.mainContainer}>
        <LinearGradient colors={['#0F172A', '#1E293B', '#334155']} style={styles.gradient}>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#38BDF8" />
          </View>
        </LinearGradient>
      </View>
    );
  }

  return (
    <View style={styles.mainContainer}>
      {/* 1. Gradient Header (Top 20%) */}
      <LinearGradient colors={['#0F172A', '#1E293B', '#334155']} style={styles.header}>
        <View style={styles.headerContent}>
          <View style={styles.avatar}>
            <Text style={{ fontSize: 40, color: '#FFFFFF' }}>👤</Text>
          </View>
          <Text fontSize={24} fontWeight="bold" style={styles.headerTitle}>
            My Surveys
          </Text>
          <Text fontSize={16} style={styles.headerSubtitle}>
            Total: {stores.length} {stores.length === 1 ? 'store' : 'stores'}
          </Text>
        </View>
      </LinearGradient>

      {/* 2. List Container (Bottom 80%) - Bottom Sheet Effect */}
      <View style={styles.listContainer}>
        {stores.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Text style={{ fontSize: 48, color: '#64748B' }}>📍</Text>
            </View>
            <Text fontSize={20} fontWeight="bold" style={styles.emptyTitle}>
              No Surveys Yet
            </Text>
            <Text fontSize={16} style={styles.emptySubtitle}>
              Tap the + button to start surveying stores
            </Text>
          </View>
        ) : (
          <FlatList
            data={stores}
            renderItem={renderStoreCard}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#0F172A']} />
            }
          />
        )}
      </View>

      {/* 3. FAB Button (Action Button) */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push('/survey/add')}
        activeOpacity={0.8}
      >
        <Text style={{ fontSize: 32, color: '#FFFFFF', fontWeight: 'bold' }}>+</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  gradient: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Header Styles (Top 20%)
  header: {
    height: '20%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 50,
    paddingBottom: 20,
  },
  headerContent: {
    alignItems: 'center',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#38BDF8',
    marginBottom: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    marginBottom: 4,
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.8)',
  },
  // List Container (Bottom 80% with rounded top)
  listContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    marginTop: -30, // Overlap effect
    paddingTop: 20,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 100, // Space for FAB
  },
  // Card Styles
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  cardContent: {
    flexDirection: 'row',
    padding: 12,
    alignItems: 'center',
  },
  thumbnail: {
    marginRight: 12,
  },
  thumbnailImage: {
    width: 64,
    height: 64,
    borderRadius: 12,
  },
  placeholderIcon: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  details: {
    flex: 1,
  },
  storeName: {
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 4,
  },
  ownerName: {
    color: '#64748B',
    marginBottom: 2,
  },
  address: {
    color: '#94A3B8',
    fontSize: 12,
    marginBottom: 6,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  platinumBadge: {
    backgroundColor: '#FCD34D',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  // Empty State
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#F1F5F9',
    marginBottom: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#0F172A',
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    color: '#64748B',
    textAlign: 'center',
  },
  // FAB
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#38BDF8',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
});
