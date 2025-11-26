# INSTRUCTIONS_SURVEYOR.md

## 1. Role Overview: Surveyor
**Goal:** The Surveyor's primary responsibility is to scout new locations, capture their **GPS coordinates** and **Store Photo**, and register them into the system.
**Key Constraint:** This role must function **OFFLINE-FIRST**. Surveyors often work in dead zones.
**Design Goal:** Modern, "Eye-Catching" UI using Gradients, Cards, and high-contrast elements for outdoor visibility.

---

## 2. Database Schema Reference
*Use this exact schema for writing queries and inserts.*

### Table: `stores`
| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID | Primary Key (Auto-generated) |
| `created_by` | UUID | Foreign Key to `auth.users.id` |
| `store_name` | TEXT | **Required** |
| `owner_name` | TEXT | Optional |
| `contact_number` | TEXT | Optional |
| `address` | TEXT | Optional (Text description) |
| `gps_latitude` | FLOAT | **Required** (Captured via Hardware) |
| `gps_longitude` | FLOAT | **Required** (Captured via Hardware) |
| `is_platinum_client` | BOOLEAN | Default: `false` |
| `store_photo_url` | TEXT | URL from Supabase Storage |
| `status` | ENUM | Default: `'PENDING_SALES'` |
| `captured_at` | TIMESTAMPTZ | The actual time the survey happened |
| `is_offline_entry` | BOOLEAN | `true` if saved via SQLite |

---

## 3. UI Implementation Guide (Modern UX)

### Global Design System
* **Background:** Use `expo-linear-gradient` with colors `['#0F172A', '#1E293B', '#334155']` (Deep Navy).
* **Cards:** Use White (`#FFFFFF`) backgrounds with `borderRadius: 20` and `elevation: 5` (Shadows).
* **Typography:** Use `react-native-paper` Text variants. Headings should be Bold/Heavy.
* **Brand Color:** `#0F172A` (Primary), `#38BDF8` (Accents/Icons).

### A. Surveyor Dashboard
**File:** `app/(tabs)/index.tsx`
* **Condition:** Only render this view if `user.role === 'surveyor'`.
* **Layout Structure:**
    1.  **Gradient Header (Top 20%):**
        * Contains Title "My Surveys", User Avatar, and "Total Count" subtitle.
        * *Do NOT use the default white Appbar.*
    2.  **List Container (Bottom 80%):**
        * White View with `borderTopLeftRadius: 30`, `borderTopRightRadius: 30`.
        * This creates a "Bottom Sheet" visual effect on top of the gradient.
* **List Item (Card):**
    * **Component:** `Surface` or `Card` with `elevation: 2`.
    * **Content:** Row layout. Thumbnail image on left, Details on right.
    * **Status Badge:** Use a "Pill" shape (e.g., Orange background for "Pending").
* **FAB (Action Button):**
    * **Color:** `#38BDF8` (Sky Blue) for high contrast against the list.
    * **Icon:** `plus`. -> Navigates to `/survey/add`.
* **Data Fetching:**
    * Query: `SELECT * FROM stores WHERE created_by = [current_user_id] ORDER BY created_at DESC`.

### B. New Survey Form
**File:** `app/survey/add.tsx`
* **Layout:** Full Screen `LinearGradient` background. wrapped in `KeyboardAvoidingView` and `ScrollView`.
* **Form Container:**
    * A floating "Glass" or White Card centered on the screen.
    * Padding: 24, Radius: 24.
* **Form Inputs (React Native Paper):**
    * **Style:** `mode="outlined"`.
    * **Colors:** `activeOutlineColor="#0F172A"`.
    * **Icons:** Use `left={<TextInput.Icon .../>}` for every field.
    1.  **Store Name:** `TextInput` (Icon: `store`, Required).
    2.  **Owner Name:** `TextInput` (Icon: `account`).
    3.  **Contact Number:** `TextInput` (Icon: `phone`, keyboardType="phone-pad").
    4.  **Address:** `TextInput` (Icon: `map-marker`, multiline).
    5.  **Platinum Status:** `Switch` component with Label.
* **Hardware Controls (The "Wow" Factor):**
    1.  **GPS Button:** Large, full-width touchable area.
        * *Default:* "Tap to Capture Location" (Icon: `crosshairs-gps`).
        * *Success:* Turn Green. Show Map Pin Icon + Coordinates.
    2.  **Photo Button:** Large square box with dashed borders.
        * *Default:* Huge Camera Icon centered.
        * *Success:* Full-width Image Preview with a translucent "Retake" overlay.
* **Submit Action:**
    * Button "Save Survey" (Contained, Height: 56px, Bold Text).

---

## 4. Logic & Workflow Implementation

### Feature 1: Hardware Capture

**A. GPS (`expo-location`)**
* **Permission:** Request `ForegroundPermissions`.
* **Action:** Call `Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })`.
* **UX:** Show an `ActivityIndicator` inside the button while fetching.
* **State:** Save `coords.latitude` & `coords.longitude`.

**B. Camera (`expo-image-picker`)**
* **Permission:** Request Camera Permissions.
* **Action:** Call `launchCameraAsync` (NOT Gallery).
* **Config:** `allowsEditing: false`, `quality: 0.5`, `base64: true`.
* **State:** Save image `uri`.

### Feature 2: Offline-First Submission
**Function:** `handleSubmit()`

**Step 1: Network Check**
Use `NetInfo.fetch()` to check internet connection.

**Step 2: Prepare Payload**
```javascript
const payload = {
  store_name: name,
  owner_name: owner,
  gps_latitude: location.coords.latitude,
  gps_longitude: location.coords.longitude,
  created_by: user.id,
  captured_at: new Date().toISOString()
};