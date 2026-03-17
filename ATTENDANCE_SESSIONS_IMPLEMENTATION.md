# Mobile App - Attendance Sessions Implementation Guide

## Overview

This document provides the implementation details for updating the mobile app to support multiple clock-in/clock-out sessions per day with automatic total hours calculation.

## Changes Summary

### 1. Database Tables Used

- **`attendance_sessions`**: Stores each clock-in/out session
- **`attendance_summary`**: Stores daily totals (auto-updated)
- **`gps_tracking_session_points`**: GPS points linked to sessions

### 2. Key Features

- ✅ Unlimited clock-in/out throughout the day
- ✅ Automatic calculation of total hours
- ✅ Session history display
- ✅ Real-time hour tracking
- ✅ Offline support with sync
- ✅ GPS tracking per session

## Implementation Steps

### Step 1: Update Interfaces (`/app/shift-hours/index.tsx`)

```typescript
interface AttendanceSession {
  id?: number;
  user_id: number;
  work_date: string;
  clock_in_time: string;
  clock_out_time?: string;
  clock_in_lat?: number;
  clock_in_long?: number;
  clock_out_lat?: number;
  clock_out_long?: number;
  duration_minutes?: number;
  auto_clocked_out?: boolean;
  updated_at?: string;
}

interface AttendanceSummary {
  id?: number;
  user_id: number;
  work_date: string;
  total_hours: number;  // Decimal (e.g., 8.50 for 8.5 hours)
  total_sessions: number;
  first_clock_in: string;
  last_clock_out?: string;
}
```

### Step 2: Update State Variables

```typescript
const [currentSession, setCurrentSession] = useState<AttendanceSession | null>(null);
const [todaySessions, setTodaySessions] = useState<AttendanceSession[]>([]);
const [todaySummary, setTodaySummary] = useState<AttendanceSummary | null>(null);
```

### Step 3: Update `executeClockIn` Function

```typescript
const executeClockIn = async () => {
  console.log("⏰ Execute Clock In called");
  setLoading(true);
  try {
    const nowDate = new Date();
    const today = nowDate.toISOString().split("T")[0];

    // Format timestamp
    const year = nowDate.getFullYear();
    const month = String(nowDate.getMonth() + 1).padStart(2, '0');
    const day = String(nowDate.getDate()).padStart(2, '0');
    const hours = String(nowDate.getHours()).padStart(2, '0');
    const minutes = String(nowDate.getMinutes()).padStart(2, '0');
    const seconds = String(nowDate.getSeconds()).padStart(2, '0');
    const milliseconds = String(nowDate.getMilliseconds()).padStart(3, '0');

    const now = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${milliseconds}`;

    const sessionRecord: Partial<AttendanceSession> = {
      user_id: parseInt(userId),
      work_date: today,
      clock_in_time: now,
      clock_in_lat: location?.lat,
      clock_in_long: location?.lng,
    };

    console.log("📝 Inserting attendance session to Supabase...");
    const { data, error } = await supabase
      .from("attendance_sessions")
      .insert([sessionRecord])
      .select()
      .single();

    if (error) {
      console.error("❌ Clock in error:", error);
      // Handle offline mode (similar to before)
      await AsyncStorage.setItem(
        `pending_session_${Date.now()}`,
        JSON.stringify(sessionRecord),
      );
      setCurrentSession(sessionRecord as AttendanceSession);
      Alert.alert(
        "Success (Offline)",
        "Clocked in successfully! Will sync when online.",
      );

      // Start GPS tracking even if offline
      const gpsStarted = await startGPSTracking(parseInt(userId), 0);
    } else {
      setCurrentSession(data);
      setIsOnline(true);

      // Update sessions list
      setTodaySessions([...todaySessions, data]);

      // Update or create summary
      await updateAttendanceSummary(parseInt(userId), today);

      // Start GPS tracking
      const sessionId = data.id;
      console.log("Starting GPS tracking - Session ID:", sessionId);
      const gpsStarted = await startGPSTracking(parseInt(userId), sessionId);

      Alert.alert("Success", "Clocked in successfully! GPS tracking started.");
    }
  } catch (error) {
    console.error("Clock in error:", error);
    Alert.alert("Error", "Failed to clock in. Please try again.");
  } finally {
    setLoading(false);
  }
};
```

### Step 4: Update `executeClockOut` Function

```typescript
const executeClockOut = async () => {
  setLoading(true);
  try {
    const nowDate = new Date();
    const today = nowDate.toISOString().split("T")[0];

    // Format timestamp
    const year = nowDate.getFullYear();
    const month = String(nowDate.getMonth() + 1).padStart(2, '0');
    const day = String(nowDate.getDate()).padStart(2, '0');
    const hours = String(nowDate.getHours()).padStart(2, '0');
    const minutes = String(nowDate.getMinutes()).padStart(2, '0');
    const seconds = String(nowDate.getSeconds()).padStart(2, '0');
    const milliseconds = String(nowDate.getMilliseconds()).padStart(3, '0');

    const now = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${milliseconds}`;

    // Calculate duration in minutes
    const clockInTime = new Date(currentSession!.clock_in_time.replace(' ', 'T'));
    const clockOutTime = nowDate;
    const durationMs = clockOutTime.getTime() - clockInTime.getTime();
    const durationMinutes = Math.floor(durationMs / (1000 * 60));

    const updateData = {
      clock_out_time: now,
      clock_out_lat: location?.lat,
      clock_out_long: location?.lng,
      duration_minutes: durationMinutes,
    };

    if (currentSession?.id) {
      const { data, error } = await supabase
        .from("attendance_sessions")
        .update(updateData)
        .eq("id", currentSession.id)
        .select()
        .single();

      if (error) {
        console.error("Clock out error:", error);
        // Handle offline mode
      } else {
        setCurrentSession(null);

        // Update sessions list
        const updatedSessions = todaySessions.map(s =>
          s.id === data.id ? data : s
        );
        setTodaySessions(updatedSessions);

        // Update summary
        await updateAttendanceSummary(parseInt(userId), today);

        // Stop GPS tracking
        await stopGPSTracking();

        Alert.alert("Success", "Clocked out successfully! GPS tracking stopped.");
      }
    }
  } catch (error) {
    console.error("Clock out error:", error);
    Alert.alert("Error", "Failed to clock out. Please try again.");
  } finally {
    setLoading(false);
  }
};
```

### Step 5: Add Helper Function - Update Summary

```typescript
const updateAttendanceSummary = async (userId: number, workDate: string) => {
  try {
    // Fetch all completed sessions for today
    const { data: sessions, error } = await supabase
      .from("attendance_sessions")
      .select("*")
      .eq("user_id", userId)
      .eq("work_date", workDate)
      .order("clock_in_time", { ascending: true });

    if (error || !sessions || sessions.length === 0) {
      console.error("Error fetching sessions for summary:", error);
      return;
    }

    // Calculate totals
    const completedSessions = sessions.filter(s => s.clock_out_time);
    const totalMinutes = completedSessions.reduce((sum, s) => sum + (s.duration_minutes || 0), 0);
    const totalHours = (totalMinutes / 60).toFixed(2);

    const firstClockIn = sessions[0].clock_in_time;
    const lastSession = sessions[sessions.length - 1];
    const lastClockOut = lastSession.clock_out_time;

    // Upsert summary
    const summaryData = {
      user_id: userId,
      work_date: workDate,
      total_hours: parseFloat(totalHours),
      total_sessions: sessions.length,
      first_clock_in: firstClockIn,
      last_clock_out: lastClockOut,
    };

    const { data: updatedSummary, error: summaryError } = await supabase
      .from("attendance_summary")
      .upsert(summaryData, {
        onConflict: 'user_id,work_date'
      })
      .select()
      .single();

    if (summaryError) {
      console.error("Error updating summary:", summaryError);
    } else {
      setTodaySummary(updatedSummary);

      // Cache summary
      await AsyncStorage.setItem(
        `attendance_summary_${workDate}`,
        JSON.stringify(updatedSummary),
      );
    }
  } catch (error) {
    console.error("Error in updateAttendanceSummary:", error);
  }
};
```

### Step 6: Update `getWorkDuration` Function

```typescript
const getWorkDuration = () => {
  // If we have a summary with completed sessions, show that
  if (todaySummary && todaySummary.total_hours > 0) {
    const hours = Math.floor(todaySummary.total_hours);
    const minutes = Math.round((todaySummary.total_hours - hours) * 60);
    return `${hours}h ${minutes}m`;
  }

  // If there's a current active session, calculate live time
  if (currentSession?.clock_in_time) {
    const parseTimestamp = (timeStr: string) => {
      if (timeStr.includes('T') || timeStr.includes('Z')) {
        return new Date(timeStr);
      } else {
        return new Date(timeStr.replace(' ', 'T'));
      }
    };

    const startTime = parseTimestamp(currentSession.clock_in_time);
    const endTime = new Date();

    const diff = endTime.getTime() - startTime.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    return `${hours}h ${minutes}m`;
  }

  return "0h 0m";
};
```

### Step 7: Update UI to Show Total Hours

Update the UI section that displays the duration:

```tsx
{/* Duration Card */}
<LinearGradient
  colors={[THEME.primary, THEME.primaryDark]}
  start={{ x: 0, y: 0 }}
  end={{ x: 1, y: 1 }}
  style={{
    padding: 16,
    borderRadius: 12,
  }}
>
  <XStack justifyContent="space-between" alignItems="center">
    <XStack alignItems="center" gap="$2">
      <YStack
        width={36}
        height={36}
        borderRadius={18}
        backgroundColor="rgba(255, 255, 255, 0.2)"
        justifyContent="center"
        alignItems="center"
      >
        <Clock size={18} color="#ffffff" />
      </YStack>
      <YStack>
        <Text color="#ffffff" fontSize="$4" fontWeight="700">
          Total Hours Today
        </Text>
        {currentSession && (
          <Text color="rgba(255,255,255,0.8)" fontSize="$2">
            Currently working...
          </Text>
        )}
      </YStack>
    </XStack>
    <YStack alignItems="flex-end">
      <Text fontWeight="900" color="#ffffff" fontSize="$7">
        {todaySummary?.total_hours?.toFixed(2) || "0.00"} hrs
      </Text>
      <Text color="rgba(255,255,255,0.8)" fontSize="$2">
        {todaySessions.length} session{todaySessions.length !== 1 ? 's' : ''}
      </Text>
    </YStack>
  </XStack>
</LinearGradient>
```

### Step 8: Add Session History Display (Optional)

Add a section to show all sessions for the day:

```tsx
{/* Session History */}
{todaySessions.length > 0 && (
  <Card
    backgroundColor={THEME.cardBg}
    padding="$4"
    marginBottom="$4"
    borderRadius="$4"
    borderWidth={1}
    borderColor="#E5E7EB"
  >
    <Text
      fontSize="$5"
      fontWeight="700"
      marginBottom="$3"
      color={THEME.textPrimary}
    >
      Today's Sessions ({todaySessions.length})
    </Text>

    <YStack gap="$3">
      {todaySessions.map((session, index) => (
        <XStack
          key={session.id || index}
          backgroundColor="rgba(88, 163, 117, 0.06)"
          padding="$3"
          borderRadius="$3"
          borderWidth={1}
          borderColor="rgba(88, 163, 117, 0.2)"
          justifyContent="space-between"
          alignItems="center"
        >
          <YStack flex={1}>
            <Text fontSize="$3" fontWeight="700" color={THEME.textPrimary}>
              Session {index + 1}
            </Text>
            <Text fontSize="$2" color={THEME.textSecondary}>
              {new Date(session.clock_in_time.replace(' ', 'T')).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
                hour12: true
              })}
              {' - '}
              {session.clock_out_time
                ? new Date(session.clock_out_time.replace(' ', 'T')).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true
                  })
                : 'Active'}
            </Text>
          </YStack>
          <YStack alignItems="flex-end">
            <Text fontSize="$4" fontWeight="800" color={THEME.primary}>
              {session.duration_minutes
                ? `${Math.floor(session.duration_minutes / 60)}h ${session.duration_minutes % 60}m`
                : 'Active'}
            </Text>
          </YStack>
        </XStack>
      ))}
    </YStack>
  </Card>
)}
```

### Step 9: Update Check Logic

Update the condition checks:

```typescript
const isClockedIn = currentSession !== null;
const hasWorkedToday = todaySessions.length > 0;
```

## Testing Checklist

- [ ] Clock in - creates new session
- [ ] Clock out - closes session and updates duration
- [ ] Clock in again - creates another session
- [ ] Total hours updates correctly after each session
- [ ] Session history displays all sessions
- [ ] Real-time hour tracking works during active session
- [ ] Offline mode works and syncs when back online
- [ ] GPS tracking starts/stops with each session
- [ ] Auto clock-out at 5:30 PM works
- [ ] Cache persists across app restarts

## Migration Notes

1. **Run Prisma migration first** in the web dashboard
2. **Test thoroughly** with one user before rolling out
3. **Old `attendance` table** is kept for backward compatibility
4. **Gradual rollout**: Can keep both systems running initially

## Web Dashboard Updates Needed

The web admin dashboard will need updates to:

1. Display session history for each day
2. Show total hours from `attendance_summary`
3. Allow editing individual sessions
4. Generate reports from session data
5. Calculate payroll based on total hours

## Support

For questions or issues, refer to:
- Migration guide: `/agentops-nextjs/MIGRATION_ATTENDANCE_SESSIONS.md`
- Prisma schema: `/agentops-nextjs/prisma/schema.prisma`
