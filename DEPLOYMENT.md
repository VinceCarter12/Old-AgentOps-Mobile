# AgentOps Mobile - APK Deployment Guide

This guide provides step-by-step instructions for building and deploying the AgentOps mobile app as an APK file for Android devices.

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Initial Setup](#initial-setup)
3. [Building APK](#building-apk)
4. [Testing the APK](#testing-the-apk)
5. [Distribution](#distribution)
6. [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Required Software
- **Node.js** (v18 or higher) - [Download](https://nodejs.org/)
- **npm** or **yarn** package manager
- **Expo CLI** - Will be installed automatically
- **EAS CLI** - Expo's cloud build service

### Required Accounts
- **Expo Account** - [Sign up at expo.dev](https://expo.dev/signup)
- **Google Play Console Account** (for Play Store distribution) - [Optional]

### System Requirements
- **Operating System**: Windows, macOS, or Linux
- **Internet Connection**: Required for cloud builds
- **Storage**: At least 2GB free space

---

## Initial Setup

### 1. Install EAS CLI

```bash
npm install -g eas-cli
```

### 2. Login to Expo

```bash
eas login
```

Enter your Expo account credentials when prompted.

### 3. Configure Your Project

Update the `owner` field in `app.json`:

```json
{
  "expo": {
    "owner": "your-expo-username",  // ← Change this to your Expo username
    ...
  }
}
```

### 4. Initialize EAS Build (First Time Only)

```bash
cd /Users/johnbalagtas/Desktop/agentops/mobile
eas build:configure
```

This will create/update your `eas.json` configuration file.

---

## Building APK

We have three build profiles configured: **development**, **preview**, and **production**.

### Development Build (For Testing)

Development builds include debugging tools and are larger in size.

```bash
# Build for Android
npm run build:dev:android

# Or use EAS directly
eas build --profile development --platform android
```

**Features:**
- Development client enabled
- Debugging tools included
- Faster reload times
- Larger file size (~50-100MB)

---

### Preview Build (For Internal Testing)

Preview builds are optimized but not production-ready. Use for internal team testing.

```bash
# Build for Android
npm run build:preview:android

# Or use EAS directly
eas build --profile preview --platform android
```

**Features:**
- Optimized build
- No debugging tools
- Internal distribution
- Smaller file size (~20-40MB)
- Preview channel for OTA updates

---

### Production Build (For Release)

Production builds are fully optimized for end users.

#### Build AAB (For Google Play Store)

```bash
# Build Android App Bundle (recommended for Play Store)
npm run build:prod:android

# Or use EAS directly
eas build --profile production --platform android
```

#### Build APK (For Direct Distribution)

```bash
# Build APK file
npm run build:prod:apk

# Or use EAS directly
eas build --profile production-apk --platform android
```

**Features:**
- Fully optimized
- Auto-increment version code
- Production channel for OTA updates
- Smallest file size (~15-30MB)
- Signed with release keystore

---

## Build Process

After running a build command:

1. **EAS will ask you questions** (first time only):
   ```
   ? What would you like your Android application id to be?
   › com.agentops.mobile  [Press Enter to accept]

   ? Generate a new Android Keystore?
   › Yes  [Select Yes - EAS will manage your keystore]
   ```

2. **Build starts in the cloud**:
   ```
   ✔ Build started
   ✔ Build URL: https://expo.dev/accounts/[username]/projects/agentops-mobile/builds/[build-id]
   ```

3. **Wait for build to complete** (usually 10-20 minutes):
   - You can close the terminal
   - Check build status at the provided URL
   - You'll receive an email when complete

4. **Download your APK**:
   - Click the download link in your email
   - Or download from the build URL
   - Or use: `eas build:download --platform android`

---

## Testing the APK

### 1. Install on Android Device

#### Method 1: Direct USB Installation

```bash
# Enable USB debugging on your Android device
# Connect device via USB
adb install path/to/your-app.apk
```

#### Method 2: Manual Installation

1. Download the APK to your Android device
2. Open the APK file
3. Allow installation from unknown sources if prompted
4. Tap "Install"

### 2. Test Key Features

Create a testing checklist:

- [ ] App launches successfully
- [ ] Login/authentication works
- [ ] Attendance clock in/out
- [ ] Survey creation and GPS tracking
- [ ] Photo capture and upload
- [ ] Sales visit recording
- [ ] Collection recording
- [ ] Delivery tracking
- [ ] Offline mode functionality
- [ ] Data synchronization
- [ ] Push notifications (if configured)

---

## Distribution

### Option 1: Internal Testing (TestFlight Alternative)

Use Expo's internal distribution:

```bash
# Share build URL with testers
# They can download directly from expo.dev
```

### Option 2: Direct APK Distribution

1. **Download the APK** from EAS build
2. **Host it** on your server or cloud storage
3. **Share the download link** with users
4. **Users install** by downloading and opening the APK

**Example using a simple server:**
```bash
# Users visit: https://yourserver.com/agentops-latest.apk
# Download and install
```

### Option 3: Google Play Store

#### Step 1: Prepare for Play Store

1. **Build AAB** (not APK):
   ```bash
   npm run build:prod:android
   ```

2. **Create Play Console Account**:
   - Go to [Google Play Console](https://play.google.com/console)
   - Pay one-time $25 registration fee

3. **Update `eas.json`** with your Play Store credentials:
   ```json
   {
     "submit": {
       "production": {
         "android": {
           "serviceAccountKeyPath": "./android-service-account.json",
           "track": "production"
         }
       }
     }
   }
   ```

#### Step 2: Submit to Play Store

```bash
# Submit to Play Store
npm run submit:android

# Or use EAS directly
eas submit --platform android
```

#### Step 3: Play Console Setup

1. **App Information**:
   - App name: AgentOps Mobile
   - Category: Business
   - Description: [Your app description]

2. **Screenshots** (Required):
   - At least 2 phone screenshots (16:9 ratio)
   - Optional: tablet screenshots, feature graphic

3. **Privacy Policy** (Required):
   - Must have a publicly accessible privacy policy URL

4. **Release**:
   - Choose internal testing → closed testing → production
   - Set up testing groups if needed

---

## Environment Variables

For production builds, ensure you have:

### Create `.env.production` file:

```bash
# Supabase Configuration
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# API Configuration
EXPO_PUBLIC_API_URL=https://your-api.com

# Feature Flags
EXPO_PUBLIC_ENABLE_ANALYTICS=true
EXPO_PUBLIC_ENABLE_CRASHLYTICS=true
```

**Note:** Expo automatically loads `.env` files based on the build profile.

---

## Build Optimization

### Reduce APK Size

1. **Enable Hermes** (Already configured):
   ```json
   {
     "expo": {
       "jsEngine": "hermes"
     }
   }
   ```

2. **Optimize Images**:
   ```bash
   # Install image optimization tool
   npm install -g sharp-cli

   # Optimize assets
   sharp -i ./assets -o ./assets-optimized
   ```

3. **Remove Unused Dependencies**:
   ```bash
   # Analyze bundle
   npx expo-bundle-analyzer

   # Remove unused packages
   npm uninstall <package-name>
   ```

### Improve Build Speed

1. **Use cached builds**:
   ```bash
   eas build --platform android --profile production --clear-cache=false
   ```

2. **Build locally** (requires Android Studio):
   ```bash
   eas build --platform android --local
   ```

---

## Version Management

### Update Version Number

In `app.json`:

```json
{
  "expo": {
    "version": "1.0.1",  // ← Increment for new releases
    "android": {
      "versionCode": 2   // ← Auto-increments with production builds
    }
  }
}
```

### Semantic Versioning

- **1.0.0** → **1.0.1**: Bug fixes
- **1.0.0** → **1.1.0**: New features
- **1.0.0** → **2.0.0**: Breaking changes

---

## Troubleshooting

### Build Fails

**Problem:** Build fails with "Gradle build failed"

**Solution:**
```bash
# Clear EAS cache
eas build --platform android --clear-cache

# Check build logs
eas build:list
# Click on failed build for detailed logs
```

---

### App Crashes on Launch

**Problem:** App crashes immediately after opening

**Solution:**
1. Check that all environment variables are set
2. Verify Supabase credentials
3. Check native logs:
   ```bash
   adb logcat | grep AgentOps
   ```

---

### APK Won't Install

**Problem:** "App not installed" error

**Solution:**
1. Enable "Install unknown apps" in Android settings
2. Ensure you're not installing over a different signature
3. Try uninstalling the old version first:
   ```bash
   adb uninstall com.agentops.mobile
   ```

---

### Keystore Issues

**Problem:** "Keystore was tampered with" error

**Solution:**
- EAS manages keystores automatically
- Never modify the keystore manually
- Contact Expo support if keystore is lost

---

## Best Practices

### 1. Version Control

```bash
# Always commit before building
git add .
git commit -m "Release v1.0.1"
git tag v1.0.1
git push origin main --tags
```

### 2. Testing Checklist

Before releasing to production:

- [ ] Test on multiple Android versions (8.0, 10, 11, 12, 13+)
- [ ] Test on different screen sizes
- [ ] Test offline functionality
- [ ] Test data sync after reconnecting
- [ ] Test all user roles (surveyor, sales, collector, delivery)
- [ ] Verify GPS/location features
- [ ] Test camera and photo upload
- [ ] Check performance on low-end devices

### 3. Release Notes

Create `CHANGELOG.md`:

```markdown
## [1.0.1] - 2025-12-01

### Added
- Offline sync for collections
- GPS accuracy improvements

### Fixed
- Camera permission crash on Android 13
- Collection record sync issues

### Changed
- Updated UI for delivery module
```

---

## Useful Commands Reference

```bash
# Check build status
eas build:list

# View specific build
eas build:view [build-id]

# Download latest build
eas build:download --platform android

# Cancel running build
eas build:cancel

# Check EAS configuration
eas build:configure

# Update EAS CLI
npm install -g eas-cli@latest

# Check project status
eas project:info
```

---

## Support Resources

- **Expo Documentation**: https://docs.expo.dev/
- **EAS Build**: https://docs.expo.dev/build/introduction/
- **EAS Submit**: https://docs.expo.dev/submit/introduction/
- **Community Forum**: https://forums.expo.dev/
- **GitHub Issues**: https://github.com/expo/expo/issues

---

## Quick Start Summary

For the impatient developer:

```bash
# 1. Install EAS CLI
npm install -g eas-cli

# 2. Login
eas login

# 3. Build production APK
cd /Users/johnbalagtas/Desktop/agentops/mobile
npm run build:prod:apk

# 4. Wait for build (10-20 minutes)
# 5. Download APK from the provided URL
# 6. Install on device and test
# 7. Distribute to users
```

---

## License

Copyright © 2025 AgentOps. All rights reserved.

---

**Last Updated:** December 2025
**Version:** 1.0.0
**Maintained by:** AgentOps Development Team
