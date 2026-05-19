import * as SQLite from 'expo-sqlite';
import NetInfo from '@react-native-community/netinfo';
import { supabase } from './supabase';

const DB_NAME = 'offline_data.db';

export interface PendingSalesVisit {
  id: string;
  type: 'sales_visit';
  timestamp: number;
  assignment_id: string;
  sales_agent_id: string;
  store_id: string;
  store_name: string;
  check_in_time: string;
  check_out_time: string;
  gps_latitude: number;
  gps_longitude: number;
  distance_from_store: number;
  visit_photo_base64: string;
  contact_person: string;
  contact_number: string;
  notes: string;
  status: string;
  // Store update data
  store_contact_person: string;
  store_contact_number: string;
  store_remarks: string;
  sync_status: 'pending' | 'syncing' | 'failed' | 'synced';
  error_message?: string;
}

export interface PendingSurvey {
  id: string;
  type: 'survey';
  timestamp: number;
  surveyor_id: number;
  surveyor_name: string;
  store_name: string;
  owner_name: string | null;
  address: string | null;
  address_line1: string | null;
  address_line2: string | null;
  address_line3: string | null;
  city: string | null;
  province: string | null;
  landmark: string | null;
  gps_latitude: number;
  gps_longitude: number;
  contact_person: string | null;
  contact_number: string | null;
  current_supplier: string | null;
  remarks: string | null;
  store_photo_base64: string | null;
  is_platinum_client: boolean;
  customer_status?: string | null;
  assigned_to_id?: number | null;
  assigned_to_name?: string | null;
  sync_status: 'pending' | 'syncing' | 'failed' | 'synced';
  error_message?: string;
}

export type PendingItem = PendingSalesVisit | PendingSurvey;

export interface SyncStatus {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  lastSyncTime: number | null;
}

class OfflineSyncService {
  private db: SQLite.SQLiteDatabase | null = null;
  private listeners: Array<(status: SyncStatus) => void> = [];
  private isInitialized = false;
  private isSyncing = false;

  async initialize() {
    if (this.isInitialized) return;

    try {
      // Open database
      this.db = await SQLite.openDatabaseAsync(DB_NAME);

      // Create tables
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS pending_visits (
          id TEXT PRIMARY KEY,
          timestamp INTEGER NOT NULL,
          assignment_id TEXT NOT NULL,
          sales_agent_id TEXT NOT NULL,
          store_id TEXT NOT NULL,
          store_name TEXT NOT NULL,
          check_in_time TEXT NOT NULL,
          check_out_time TEXT NOT NULL,
          gps_latitude REAL NOT NULL,
          gps_longitude REAL NOT NULL,
          distance_from_store REAL NOT NULL,
          visit_photo_base64 TEXT NOT NULL,
          contact_person TEXT NOT NULL,
          contact_number TEXT NOT NULL,
          notes TEXT,
          status TEXT NOT NULL,
          store_contact_person TEXT NOT NULL,
          store_contact_number TEXT NOT NULL,
          store_remarks TEXT,
          sync_status TEXT DEFAULT 'pending',
          error_message TEXT
        );

        CREATE TABLE IF NOT EXISTS pending_surveys (
          id TEXT PRIMARY KEY,
          timestamp INTEGER NOT NULL,
          surveyor_id INTEGER NOT NULL,
          surveyor_name TEXT NOT NULL,
          store_name TEXT NOT NULL,
          owner_name TEXT,
          address TEXT,
          address_line1 TEXT,
          address_line2 TEXT,
          address_line3 TEXT,
          city TEXT,
          province TEXT,
          landmark TEXT,
          gps_latitude REAL NOT NULL,
          gps_longitude REAL NOT NULL,
          contact_person TEXT,
          contact_number TEXT,
          current_supplier TEXT,
          remarks TEXT,
          store_photo_base64 TEXT,
          is_platinum_client INTEGER NOT NULL DEFAULT 0,
          customer_status TEXT,
          assigned_to_id INTEGER,
          assigned_to_name TEXT,
          sync_status TEXT DEFAULT 'pending',
          error_message TEXT
        );

        CREATE TABLE IF NOT EXISTS sync_metadata (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);

      // Migration: Check schema version and recreate table if needed
      const schemaVersion = await this.db.getAllAsync<{ value: string }>(
        `SELECT value FROM sync_metadata WHERE key = 'schema_version' LIMIT 1`
      );

      const currentVersion = schemaVersion[0]?.value || '0';
      const targetVersion = '5'; // Increment when schema changes

      if (currentVersion !== targetVersion) {
        console.log(`Migrating database from v${currentVersion} to v${targetVersion}`);

        // Drop and recreate pending_surveys with new schema
        await this.db.execAsync(`
          DROP TABLE IF EXISTS pending_surveys;

          CREATE TABLE pending_surveys (
            id TEXT PRIMARY KEY,
            timestamp INTEGER NOT NULL,
            surveyor_id INTEGER NOT NULL,
            surveyor_name TEXT NOT NULL,
            store_name TEXT NOT NULL,
            owner_name TEXT,
            address TEXT,
            address_line1 TEXT,
            address_line2 TEXT,
            address_line3 TEXT,
            city TEXT,
            province TEXT,
            landmark TEXT,
            gps_latitude REAL NOT NULL,
            gps_longitude REAL NOT NULL,
            contact_person TEXT,
            contact_number TEXT,
            current_supplier TEXT,
            remarks TEXT,
            store_photo_base64 TEXT,
            is_platinum_client INTEGER NOT NULL DEFAULT 0,
            customer_status TEXT,
            assigned_to_id INTEGER,
            assigned_to_name TEXT,
            sync_status TEXT DEFAULT 'pending',
            error_message TEXT
          );
        `);

        // Update schema version
        await this.db.runAsync(
          `INSERT OR REPLACE INTO sync_metadata (key, value) VALUES ('schema_version', ?)`,
          [targetVersion]
        );

        console.log('Database migration complete');
      }

      this.isInitialized = true;

      // Listen for network changes
      NetInfo.addEventListener((state) => {
        if (state.isConnected && state.isInternetReachable) {
          console.log('Network restored, syncing...');
          this.syncPendingItems();
        }
        this.notifyStatusChange();
      });

      // Try initial sync
      const netInfo = await NetInfo.fetch();
      if (netInfo.isConnected && netInfo.isInternetReachable) {
        this.syncPendingItems();
      }

      console.log('Offline sync service initialized');
    } catch (error) {
      console.error('Failed to initialize offline sync:', error);
    }
  }

  // Add listener for status updates
  addListener(callback: (status: SyncStatus) => void) {
    this.listeners.push(callback);
    // Immediately notify with current status
    this.notifyStatusChange();
  }

  removeListener(callback: (status: SyncStatus) => void) {
    this.listeners = this.listeners.filter((cb) => cb !== callback);
  }

  private async notifyStatusChange() {
    const status = await this.getStatus();
    this.listeners.forEach((cb) => cb(status));
  }

  // Check if device is online
  async isOnline(): Promise<boolean> {
    const netInfo = await NetInfo.fetch();
    return Boolean(netInfo.isConnected && netInfo.isInternetReachable);
  }

  // Get current sync status
  async getStatus(): Promise<SyncStatus> {
    if (!this.db) {
      return {
        isOnline: false,
        isSyncing: false,
        pendingCount: 0,
        failedCount: 0,
        lastSyncTime: null,
      };
    }

    const online = await this.isOnline();

    const pendingVisits = await this.db.getAllAsync<{ count: number }>(
      `SELECT COUNT(*) as count FROM pending_visits WHERE sync_status = 'pending'`
    );
    const pendingSurveys = await this.db.getAllAsync<{ count: number }>(
      `SELECT COUNT(*) as count FROM pending_surveys WHERE sync_status = 'pending'`
    );

    const failedVisits = await this.db.getAllAsync<{ count: number }>(
      `SELECT COUNT(*) as count FROM pending_visits WHERE sync_status = 'failed'`
    );
    const failedSurveys = await this.db.getAllAsync<{ count: number }>(
      `SELECT COUNT(*) as count FROM pending_surveys WHERE sync_status = 'failed'`
    );

    const lastSyncResult = await this.db.getAllAsync<{ value: string }>(
      `SELECT value FROM sync_metadata WHERE key = 'last_sync_time' LIMIT 1`
    );

    return {
      isOnline: online,
      isSyncing: this.isSyncing,
      pendingCount: (pendingVisits[0]?.count || 0) + (pendingSurveys[0]?.count || 0),
      failedCount: (failedVisits[0]?.count || 0) + (failedSurveys[0]?.count || 0),
      lastSyncTime: lastSyncResult[0]?.value ? parseInt(lastSyncResult[0].value) : null,
    };
  }

  // Add sales visit to offline queue
  async queueSalesVisit(visit: Omit<PendingSalesVisit, 'id' | 'type' | 'sync_status'>): Promise<string> {
    if (!this.db) throw new Error('Database not initialized');

    const id = `visit_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;

    await this.db.runAsync(
      `INSERT INTO pending_visits (
        id, timestamp, assignment_id, sales_agent_id, store_id, store_name,
        check_in_time, check_out_time, gps_latitude, gps_longitude,
        distance_from_store, visit_photo_base64, contact_person, contact_number,
        notes, status, store_contact_person, store_contact_number, store_remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, visit.timestamp, visit.assignment_id, visit.sales_agent_id,
        visit.store_id, visit.store_name, visit.check_in_time, visit.check_out_time,
        visit.gps_latitude, visit.gps_longitude, visit.distance_from_store,
        visit.visit_photo_base64, visit.contact_person, visit.contact_number,
        visit.notes || '', visit.status, visit.store_contact_person,
        visit.store_contact_number, visit.store_remarks || ''
      ]
    );

    console.log(`Sales visit queued for offline sync: ${id}`);
    this.notifyStatusChange();

    // Try to sync if online
    if (await this.isOnline()) {
      this.syncPendingItems();
    }

    return id;
  }

  // Add survey to offline queue
  async queueSurvey(survey: Omit<PendingSurvey, 'id' | 'type' | 'sync_status'>): Promise<string> {
    if (!this.db) throw new Error('Database not initialized');

    const id = `survey_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;

    await this.db.runAsync(
      `INSERT INTO pending_surveys (
        id, timestamp, surveyor_id, surveyor_name, store_name, owner_name, address,
        address_line1, address_line2, address_line3, city, province, landmark,
        gps_latitude, gps_longitude, contact_person, contact_number, current_supplier,
        remarks, store_photo_base64, is_platinum_client, customer_status,
        assigned_to_id, assigned_to_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, survey.timestamp, survey.surveyor_id, survey.surveyor_name, survey.store_name,
        survey.owner_name, survey.address, survey.address_line1, survey.address_line2,
        survey.address_line3, survey.city, survey.province, survey.landmark,
        survey.gps_latitude, survey.gps_longitude, survey.contact_person,
        survey.contact_number, survey.current_supplier, survey.remarks,
        survey.store_photo_base64, survey.is_platinum_client ? 1 : 0,
        survey.customer_status || 'PROSPECT',
        survey.assigned_to_id ?? null, survey.assigned_to_name ?? null
      ]
    );

    console.log(`Survey queued for offline sync: ${id}`);
    this.notifyStatusChange();

    // Try to sync if online
    if (await this.isOnline()) {
      this.syncPendingItems();
    }

    return id;
  }

  // Upload base64 photo to Supabase storage
  private async uploadBase64Photo(base64: string, type: 'visit' | 'survey'): Promise<string> {
    const base64Data = base64.replace(/^data:image\/\w+;base64,/, '');
    const binaryString = atob(base64Data);
    const bytes = new Uint8Array(binaryString.length);

    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 11)}.jpg`;
    const bucket = type === 'survey' ? 'survey-photos' : 'store-photos';
    const filePath = type === 'visit' ? `sales_visits/${fileName}` : fileName;

    const { error } = await supabase.storage
      .from(bucket)
      .upload(filePath, bytes.buffer, {
        contentType: 'image/jpeg',
        upsert: false,
      });

    if (error) throw error;

    const { data: urlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(filePath);

    return urlData.publicUrl;
  }

  // Sync a single sales visit
  private async syncVisit(visit: PendingSalesVisit): Promise<void> {
    // Upload photo
    const photoUrl = await this.uploadBase64Photo(visit.visit_photo_base64, 'visit');

    // Insert visit
    const { error: visitError } = await supabase
      .from('sales_visits')
      .insert({
        assignment_id: visit.assignment_id,
        sales_agent_id: visit.sales_agent_id,
        store_id: visit.store_id,
        check_in_time: visit.check_in_time,
        check_out_time: visit.check_out_time,
        gps_latitude: visit.gps_latitude,
        gps_longitude: visit.gps_longitude,
        distance_from_store: visit.distance_from_store,
        visit_photo_url: photoUrl,
        contact_person: visit.contact_person,
        contact_number: visit.contact_number,
        notes: visit.notes,
        status: visit.status,
      });

    if (visitError) throw visitError;

    // Update store
    await supabase
      .from('stores')
      .update({
        contact_person: visit.store_contact_person,
        contact_number: visit.store_contact_number,
        remarks: visit.store_remarks,
        store_photo_url: photoUrl,
      })
      .eq('id', visit.store_id);
  }

  // Sync a single survey
  private async syncSurvey(survey: PendingSurvey): Promise<void> {
    let photoUrl: string | null = null;

    if (survey.store_photo_base64) {
      photoUrl = await this.uploadBase64Photo(survey.store_photo_base64, 'survey');
    }

    const { error } = await supabase
      .from('surveys')
      .insert({
        surveyor_id: survey.surveyor_id,
        surveyor_name: survey.surveyor_name,
        store_name: survey.store_name,
        owner_name: survey.owner_name,
        address: survey.address,
        address_line1: survey.address_line1,
        address_line2: survey.address_line2,
        address_line3: survey.address_line3,
        city: survey.city,
        province: survey.province,
        landmark: survey.landmark,
        gps_latitude: survey.gps_latitude,
        gps_longitude: survey.gps_longitude,
        contact_person: survey.contact_person,
        contact_number: survey.contact_number,
        current_supplier: survey.current_supplier,
        remarks: survey.remarks,
        store_photo_url: photoUrl,
        is_platinum_client: survey.is_platinum_client,
        customer_status: survey.customer_status || 'PROSPECT',
        assigned_to_id: survey.assigned_to_id ?? null,
        assigned_to_name: survey.assigned_to_name ?? null,
        assigned_at: new Date(survey.timestamp).toISOString(),
        captured_at: new Date(survey.timestamp).toISOString(),
        updated_at: new Date().toISOString(),
      });

    if (error) throw error;
  }

  // Sync all pending items
  async syncPendingItems(): Promise<void> {
    if (!this.db || this.isSyncing) return;

    // Claim the lock immediately before any await — prevents race condition
    // where two concurrent callers both pass the guard before either sets the flag
    this.isSyncing = true;
    this.notifyStatusChange();

    const online = await this.isOnline();
    if (!online) {
      console.log('Device offline, skipping sync');
      this.isSyncing = false;
      this.notifyStatusChange();
      return;
    }

    try {
      // Get pending visits
      const visits = await this.db.getAllAsync<PendingSalesVisit>(
        `SELECT * FROM pending_visits WHERE sync_status IN ('pending', 'failed') ORDER BY timestamp ASC`
      );

      // Get pending surveys
      const surveys = await this.db.getAllAsync<PendingSurvey>(
        `SELECT * FROM pending_surveys WHERE sync_status IN ('pending', 'failed') ORDER BY timestamp ASC`
      );

      console.log(`Syncing ${visits.length} visits and ${surveys.length} surveys`);

      // Sync visits
      for (const visit of visits) {
        try {
          await this.db.runAsync(
            `UPDATE pending_visits SET sync_status = 'syncing' WHERE id = ?`,
            [visit.id]
          );

          await this.syncVisit(visit);

          await this.db.runAsync(
            `DELETE FROM pending_visits WHERE id = ?`,
            [visit.id]
          );

          console.log(`Synced visit: ${visit.id}`);
        } catch (error: any) {
          console.error(`Failed to sync visit ${visit.id}:`, error);
          await this.db.runAsync(
            `UPDATE pending_visits SET sync_status = 'failed', error_message = ? WHERE id = ?`,
            [error.message, visit.id]
          );
        }
      }

      // Sync surveys
      for (const survey of surveys) {
        try {
          await this.db.runAsync(
            `UPDATE pending_surveys SET sync_status = 'syncing' WHERE id = ?`,
            [survey.id]
          );

          await this.syncSurvey(survey);

          await this.db.runAsync(
            `DELETE FROM pending_surveys WHERE id = ?`,
            [survey.id]
          );

          console.log(`Synced survey: ${survey.id}`);
        } catch (error: any) {
          console.error(`Failed to sync survey ${survey.id}:`, error);
          await this.db.runAsync(
            `UPDATE pending_surveys SET sync_status = 'failed', error_message = ? WHERE id = ?`,
            [error.message, survey.id]
          );
        }
      }

      // Update last sync time
      await this.db.runAsync(
        `INSERT OR REPLACE INTO sync_metadata (key, value) VALUES ('last_sync_time', ?)`,
        [Date.now().toString()]
      );

      console.log('Sync complete');
    } catch (error) {
      console.error('Sync error:', error);
    } finally {
      this.isSyncing = false;
      this.notifyStatusChange();
    }
  }

  // Get all pending items (for debugging/UI)
  async getPendingItems(): Promise<{ visits: PendingSalesVisit[]; surveys: PendingSurvey[] }> {
    if (!this.db) {
      return { visits: [], surveys: [] };
    }

    const visits = await this.db.getAllAsync<PendingSalesVisit>(
      `SELECT * FROM pending_visits ORDER BY timestamp DESC`
    );

    const surveys = await this.db.getAllAsync<PendingSurvey>(
      `SELECT * FROM pending_surveys ORDER BY timestamp DESC`
    );

    return { visits, surveys };
  }

  // Clear failed items
  async clearFailedItems(): Promise<void> {
    if (!this.db) return;

    await this.db.runAsync(`DELETE FROM pending_visits WHERE sync_status = 'failed'`);
    await this.db.runAsync(`DELETE FROM pending_surveys WHERE sync_status = 'failed'`);

    this.notifyStatusChange();
  }

  // Clear all data (called on logout to prevent data leakage between users)
  async clearAllData(): Promise<void> {
    if (!this.db) return;

    try {
      console.log('Clearing all offline sync data...');

      // Delete all pending visits and surveys
      await this.db.runAsync(`DELETE FROM pending_visits`);
      await this.db.runAsync(`DELETE FROM pending_surveys`);

      // Clear sync metadata
      await this.db.runAsync(`DELETE FROM sync_metadata`);

      // Reset state
      this.isSyncing = false;

      this.notifyStatusChange();

      console.log('Offline sync data cleared successfully');
    } catch (error) {
      console.error('Error clearing offline sync data:', error);
      throw error;
    }
  }
}

export const offlineSyncService = new OfflineSyncService();
