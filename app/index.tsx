import { useState, useEffect, useCallback } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import {
  Input,
  Button,
  Text,
  YStack,
  XStack,
  Spinner,
  Theme,
  Separator
} from 'tamagui';
import {
  Rocket,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  XCircle
} from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../lib/supabase';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';

// Prevent splash screen from auto-hiding
SplashScreen.preventAutoHideAsync();

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  // Focus states for styling animation logic
  const [emailFocus, setEmailFocus] = useState(false);
  const [passFocus, setPassFocus] = useState(false);

  useEffect(() => {
    // Check if user is already logged in
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        router.replace('/dashboard');
      } else {
        // User is not logged in, hide splash and show login form
        setIsAuthChecking(false);
        SplashScreen.hideAsync();
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        router.replace('/dashboard');
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  // If still checking auth, don't render anything (splash screen is showing)
  if (isAuthChecking) {
    return null;
  }

  const handleLogin = async () => {
    Keyboard.dismiss();
    if (!email || !password) {
      setErrorMsg("Please enter both email and password.");
      return;
    }

    setLoading(true);
    setErrorMsg('');

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
    } 
    // If successful, the useEffect hook will handle the redirect
  };

  return (
    <Theme name="dark">
      <LinearGradient
        colors={['#0a0f0d', '#1a3a2e', '#16423c', '#0a2f26']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1 }}
      >
        <StatusBar style="light" />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <YStack flex={1} justifyContent="center" alignItems="center" padding="$5">

              {/* Animated Background Elements */}
              <YStack
                position="absolute"
                top={-100}
                right={-100}
                width={400}
                height={400}
                borderRadius={200}
                opacity={0.15}
              >
                <LinearGradient
                  colors={['#58a375', '#3a9970', 'transparent']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ width: '100%', height: '100%', borderRadius: 200 }}
                />
              </YStack>
              <YStack
                position="absolute"
                bottom={-150}
                left={-100}
                width={500}
                height={500}
                borderRadius={250}
                opacity={0.1}
              >
                <LinearGradient
                  colors={['#2b805c', '#58a375', 'transparent']}
                  start={{ x: 1, y: 1 }}
                  end={{ x: 0, y: 0 }}
                  style={{ width: '100%', height: '100%', borderRadius: 250 }}
                />
              </YStack>

              {/* Glass-morphism Login Container */}
              <YStack
                width="100%"
                maxWidth={440}
                gap="$5"
              >
                {/* Logo & Header Section */}
                <YStack alignItems="center" gap="$4" marginBottom="$2">
                  <YStack
                    width={100}
                    height={100}
                    borderRadius={30}
                    overflow="hidden"
                    borderWidth={3}
                    borderColor="rgba(88, 163, 117, 0.3)"
                  >
                    <LinearGradient
                      colors={['#58a375', '#3a9970', '#2b805c']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={{ width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' }}
                    >
                      <Rocket size={50} color="white" />
                    </LinearGradient>
                  </YStack>
                  <YStack alignItems="center" gap="$2">
                    <Text fontSize="$10" fontWeight="900" color="white" letterSpacing={-1}>
                      AgentOps
                    </Text>
                    <Text fontSize="$4" color="rgba(255,255,255,0.7)" textAlign="center" lineHeight={22}>
                      Field Sales Management System
                    </Text>
                  </YStack>
                </YStack>

                {/* Glass Form Container */}
                <YStack
                  backgroundColor="rgba(255, 255, 255, 0.05)"
                  borderRadius="$6"
                  padding="$5"
                  borderWidth={1}
                  borderColor="rgba(255, 255, 255, 0.1)"
                  gap="$5"
                  style={{
                    backdropFilter: 'blur(20px)',
                  }}
                >
                  {/* Email Input Group */}
                  <YStack gap="$2.5">
                    <Text fontSize="$2" fontWeight="700" color="rgba(255,255,255,0.6)" marginLeft="$3" letterSpacing={1.5}>
                      EMAIL
                    </Text>
                    <XStack
                      alignItems="center"
                      borderWidth={2}
                      borderColor={emailFocus ? 'rgba(88, 163, 117, 0.6)' : 'rgba(255, 255, 255, 0.15)'}
                      borderRadius="$5"
                      paddingHorizontal="$4"
                      paddingVertical="$1"
                      backgroundColor={emailFocus ? 'rgba(88, 163, 117, 0.15)' : 'rgba(255, 255, 255, 0.08)'}
                    >
                      <Mail size={22} color={emailFocus ? '#58a375' : 'rgba(255,255,255,0.5)'} />
                      <Input
                        flex={1}
                        unstyled
                        placeholder="you@company.com"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={email}
                        onChangeText={(t) => { setEmail(t); setErrorMsg(''); }}
                        onFocus={() => setEmailFocus(true)}
                        onBlur={() => setEmailFocus(false)}
                        autoCapitalize="none"
                        keyboardType="email-address"
                        paddingVertical="$4"
                        paddingLeft="$3"
                        fontSize="$5"
                        fontWeight="600"
                        color="white"
                      />
                    </XStack>
                  </YStack>

                  {/* Password Input Group */}
                  <YStack gap="$2.5">
                    <Text fontSize="$2" fontWeight="700" color="rgba(255,255,255,0.6)" marginLeft="$3" letterSpacing={1.5}>
                      PASSWORD
                    </Text>
                    <XStack
                      alignItems="center"
                      borderWidth={2}
                      borderColor={passFocus ? 'rgba(88, 163, 117, 0.6)' : 'rgba(255, 255, 255, 0.15)'}
                      borderRadius="$5"
                      paddingHorizontal="$4"
                      paddingVertical="$1"
                      backgroundColor={passFocus ? 'rgba(88, 163, 117, 0.15)' : 'rgba(255, 255, 255, 0.08)'}
                    >
                      <Lock size={22} color={passFocus ? '#58a375' : 'rgba(255,255,255,0.5)'} />
                      <Input
                        flex={1}
                        unstyled
                        placeholder="••••••••"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={password}
                        onChangeText={(t) => { setPassword(t); setErrorMsg(''); }}
                        onFocus={() => setPassFocus(true)}
                        onBlur={() => setPassFocus(false)}
                        secureTextEntry={!showPassword}
                        paddingVertical="$4"
                        paddingLeft="$3"
                        fontSize="$5"
                        fontWeight="600"
                        color="white"
                      />
                      <TouchableWithoutFeedback onPress={() => setShowPassword(!showPassword)}>
                        <YStack padding="$2">
                          {showPassword ? (
                            <Eye size={22} color={passFocus ? '#58a375' : 'rgba(255,255,255,0.5)'} />
                          ) : (
                            <EyeOff size={22} color={passFocus ? '#58a375' : 'rgba(255,255,255,0.5)'} />
                          )}
                        </YStack>
                      </TouchableWithoutFeedback>
                    </XStack>
                  </YStack>

                  {/* Error Message */}
                  {errorMsg ? (
                    <XStack
                      backgroundColor="rgba(239, 68, 68, 0.15)"
                      padding="$4"
                      borderRadius="$5"
                      alignItems="center"
                      borderWidth={1.5}
                      borderColor="rgba(239, 68, 68, 0.4)"
                      gap="$3"
                    >
                      <XCircle size={20} color="#ef4444" />
                      <Text color="#fca5a5" fontSize="$3" fontWeight="700" flex={1}>
                        {errorMsg}
                      </Text>
                    </XStack>
                  ) : null}

                  {/* Submit Button */}
                  <YStack borderRadius="$6" overflow="hidden" marginTop="$2">
                    <LinearGradient
                      colors={['#58a375', '#3a9970', '#2b805c']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={{ borderRadius: 16 }}
                    >
                      <Button
                        onPress={handleLogin}
                        disabled={loading}
                        backgroundColor="transparent"
                        borderRadius="$6"
                        height={60}
                        pressStyle={{ opacity: 0.85, scale: 0.98 }}
                      >
                        {loading ? (
                          <XStack gap="$3" alignItems="center">
                            <Spinner color="white" size="small" />
                            <Text color="white" fontWeight="900" fontSize="$6" letterSpacing={1}>
                              Signing In...
                            </Text>
                          </XStack>
                        ) : (
                          <XStack gap="$3" alignItems="center">
                            <Text color="white" fontWeight="900" fontSize="$6" letterSpacing={1}>
                              Sign In
                            </Text>
                            <Sparkles size={22} color="white" />
                          </XStack>
                        )}
                      </Button>
                    </LinearGradient>
                  </YStack>
                </YStack>

                {/* Help Section */}
                <YStack
                  alignItems="center"
                  gap="$2"
                  padding="$4"
                  backgroundColor="rgba(255, 255, 255, 0.03)"
                  borderRadius="$5"
                  borderWidth={1}
                  borderColor="rgba(255, 255, 255, 0.08)"
                >
                  <Text fontSize="$3" color="rgba(255,255,255,0.5)" textAlign="center" lineHeight={20}>
                    Need help logging in?
                  </Text>
                  <Text fontSize="$3" color="#58a375" fontWeight="800" letterSpacing={0.5}>
                    Contact IT Support
                  </Text>
                </YStack>
              </YStack>

              {/* Footer */}
              <YStack alignItems="center" marginTop="$5" gap="$3">
                <YStack height={1} width={100} backgroundColor="rgba(255, 255, 255, 0.1)" />
                <Text color="rgba(255,255,255,0.4)" fontSize="$2" letterSpacing={1}>
                  FIELD SALES SYSTEM v1.0
                </Text>
              </YStack>
            </YStack>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </LinearGradient>
    </Theme>
  );
}