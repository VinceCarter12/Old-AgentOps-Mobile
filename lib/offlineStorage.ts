import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { supabase } from './supabase';
import { pushNotificationService } from './pushNotifications';

const OFFLINE_COLLECTIONS_KEY = '@offline_collections';
const SYNC_STATUS_KEY = '@sync_status';

export interface OfflineCollection {
  id: string; // Temporary local ID
  transaction_id?: string; // Optional - for old transaction-based system
  store_name?: string; // Optional - for new daily collection system
  collected_by: string;
  amount_paid?: number; // Optional - for old system
  amount_collected?: number; // Optional - for new daily collection system
  payment_method: string;
  receipt_photo_uri: string; // Local file URI
  receiver_signature_data?: string | null; // Optional - for old system
  receiver_name?: string | null; // Optional - for old system
  collection_notes: string | null;
  gps_latitude: number | null;
  gps_longitude: number | null;
  distance_from_store_meters?: number | null; // Optional - for old system
  collected_at: string;
  captured_at?: string; // Optional - for old system
  is_offline_entry: boolean;
  sync_status: 'pending' | 'syncing' | 'synced' | 'failed';
  sync_error?: string;
}

export interface SyncStatus {
  lastSyncAttempt: string | null;
  pendingCount: number;
  failedCount: number;
}

class OfflineStorageService {
  private syncInProgress = false;

  /**
   * Save a collection record offline
   */
  async saveOfflineCollection(collection: Omit<OfflineCollection, 'id' | 'sync_status' | 'is_offline_entry'>): Promise<string> {
    try {
      const collections = await this.getOfflineCollections();

      const offlineCollection: OfflineCollection = {
        ...collection,
        id: `offline_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        is_offline_entry: true,
        sync_status: 'pending',
      };

      collections.push(offlineCollection);
      await AsyncStorage.setItem(OFFLINE_COLLECTIONS_KEY, JSON.stringify(collections));

      await this.updateSyncStatus();

      return offlineCollection.id;
    } catch (error) {
      console.error('Error saving offline collection:', error);
      throw error;
    }
  }

  /**
   * Get all offline collections
   */
  async getOfflineCollections(): Promise<OfflineCollection[]> {
    try {
      const data = await AsyncStorage.getItem(OFFLINE_COLLECTIONS_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error('Error getting offline collections:', error);
      return [];
    }
  }

  /**
   * Get pending collections (not yet synced)
   */
  async getPendingCollections(): Promise<OfflineCollection[]> {
    const collections = await this.getOfflineCollections();
    return collections.filter(c => c.sync_status === 'pending' || c.sync_status === 'failed');
  }

  /**
   * Delete a specific offline collection
   */
  async deleteOfflineCollection(id: string): Promise<void> {
    try {
      const collections = await this.getOfflineCollections();
      const filtered = collections.filter(c => c.id !== id);
      await AsyncStorage.setItem(OFFLINE_COLLECTIONS_KEY, JSON.stringify(filtered));
      await this.updateSyncStatus();
    } catch (error) {
      console.error('Error deleting offline collection:', error);
      throw error;
    }
  }

  /**
   * Update sync status for a specific collection
   */
  async updateCollectionSyncStatus(
    id: string,
    status: OfflineCollection['sync_status'],
    error?: string
  ): Promise<void> {
    try {
      const collections = await this.getOfflineCollections();
      const index = collections.findIndex(c => c.id === id);

      if (index !== -1) {
        collections[index].sync_status = status;
        if (error) {
          collections[index].sync_error = error;
        }
        await AsyncStorage.setItem(OFFLINE_COLLECTIONS_KEY, JSON.stringify(collections));
        await this.updateSyncStatus();
      }
    } catch (error) {
      console.error('Error updating collection sync status:', error);
    }
  }

  /**
   * Get overall sync status
   */
  async getSyncStatus(): Promise<SyncStatus> {
    try {
      const data = await AsyncStorage.getItem(SYNC_STATUS_KEY);
      if (data) {
        return JSON.parse(data);
      }
      return {
        lastSyncAttempt: null,
        pendingCount: 0,
        failedCount: 0,
      };
    } catch (error) {
      console.error('Error getting sync status:', error);
      return {
        lastSyncAttempt: null,
        pendingCount: 0,
        failedCount: 0,
      };
    }
  }

  /**
   * Update overall sync status
   */
  private async updateSyncStatus(): Promise<void> {
    try {
      const collections = await this.getOfflineCollections();
      const pendingCount = collections.filter(c => c.sync_status === 'pending').length;
      const failedCount = collections.filter(c => c.sync_status === 'failed').length;

      const status: SyncStatus = {
        lastSyncAttempt: new Date().toISOString(),
        pendingCount,
        failedCount,
      };

      await AsyncStorage.setItem(SYNC_STATUS_KEY, JSON.stringify(status));
    } catch (error) {
      console.error('Error updating sync status:', error);
    }
  }

  /**
   * Check if device is online
   */
  async isOnline(): Promise<boolean> {
    const state = await NetInfo.fetch();
    return state.isConnected === true && state.isInternetReachable === true;
  }

  /**
   * Upload local file to Supabase storage
   */
  private async uploadLocalFile(uri: string, type: 'receipt' | 'signature'): Promise<string | null> {
    try {
      const response = await fetch(uri);
      const blob = await response.blob();

      const fileExt = uri.split('.').pop() || 'png';
      const fileName = `${type}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}.${fileExt}`;
      const filePath = `${type}s/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('collection-receipts')
        .upload(filePath, blob);

      if (uploadError) {
        console.error('Upload error:', uploadError);
        return null;
      }

      const { data: urlData } = supabase.storage
        .from('collection-receipts')
        .getPublicUrl(filePath);

      return urlData.publicUrl;
    } catch (error) {
      console.error('Error uploading local file:', error);
      return null;
    }
  }

  /**
   * Sync a single offline collection to server
   */
  private async syncSingleCollection(collection: OfflineCollection): Promise<boolean> {
    try {
      // Update status to syncing
      await this.updateCollectionSyncStatus(collection.id, 'syncing');

      // Upload receipt photo
      let receiptUrl: string | null = null;
      if (collection.receipt_photo_uri) {
        receiptUrl = await this.uploadLocalFile(collection.receipt_photo_uri, 'receipt');
        if (!receiptUrl) {
          throw new Error('Failed to upload receipt photo');
        }
      }

      // Upload signature if exists
      let signatureUrl: string | null = null;
      if (collection.receiver_signature_data) {
        signatureUrl = await this.uploadLocalFile(collection.receiver_signature_data, 'signature');
      }

      // Insert collection record
      const { error: insertError } = await supabase
        .from('collection_records')
        .insert({
          transaction_id: collection.transaction_id,
          collected_by: collection.collected_by,
          amount_paid: collection.amount_paid,
          payment_method: collection.payment_method,
          receipt_photo_url: receiptUrl,
          receiver_signature_url: signatureUrl,
          receiver_name: collection.receiver_name,
          collection_notes: collection.collection_notes,
          gps_latitude: collection.gps_latitude,
          gps_longitude: collection.gps_longitude,
          distance_from_store_meters: collection.distance_from_store_meters,
          collected_at: collection.collected_at,
          captured_at: collection.captured_at,
          is_offline_entry: true,
        });

      if (insertError) {
        throw insertError;
      }

      // Mark as synced
      await this.updateCollectionSyncStatus(collection.id, 'synced');

      // Delete from offline storage after successful sync
      setTimeout(() => {
        this.deleteOfflineCollection(collection.id);
      }, 5000); // Keep for 5 seconds to show success

      return true;
    } catch (error: any) {
      console.error('Error syncing collection:', error);
      await this.updateCollectionSyncStatus(collection.id, 'failed', error.message);
      return false;
    }
  }

  /**
   * Sync all pending offline collections
   */
  async syncAllPendingCollections(): Promise<{ success: number; failed: number }> {
    if (this.syncInProgress) {
      console.log('Sync already in progress');
      return { success: 0, failed: 0 };
    }

    const isOnline = await this.isOnline();
    if (!isOnline) {
      console.log('Device is offline, skipping sync');
      return { success: 0, failed: 0 };
    }

    this.syncInProgress = true;
    let successCount = 0;
    let failedCount = 0;

    try {
      const pending = await this.getPendingCollections();
      console.log(`Syncing ${pending.length} pending collections`);

      for (const collection of pending) {
        const success = await this.syncSingleCollection(collection);
        if (success) {
          successCount++;
        } else {
          failedCount++;
        }
      }

      await this.updateSyncStatus();

      // Send notification about sync results
      if (successCount > 0 || failedCount > 0) {
        await pushNotificationService.notifySyncComplete(successCount, failedCount);
      }
    } catch (error) {
      console.error('Error during sync:', error);
    } finally {
      this.syncInProgress = false;
    }

    return { success: successCount, failed: failedCount };
  }

  /**
   * Clear all offline data (use with caution)
   */
  async clearAllOfflineData(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([OFFLINE_COLLECTIONS_KEY, SYNC_STATUS_KEY]);
    } catch (error) {
      console.error('Error clearing offline data:', error);
    }
  }
}

export const offlineStorage = new OfflineStorageService();
