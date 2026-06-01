import { useState, useEffect, useRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  ScrollView,
  TextInput,
  Animated,
} from 'react-native';
import {
  Input,
  Button,
  Text,
  YStack,
  XStack,
  Spinner,
} from 'tamagui';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  XCircle
} from '@tamagui/lucide-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../lib/supabase';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  // Focus states for styling animation logic
  const [emailFocus, setEmailFocus] = useState(false);
  const [passFocus, setPassFocus] = useState(false);
  const emailRef = useRef<TextInput | null>(null);
  const passwordRef = useRef<TextInput | null>(null);

  // Animation values for logo glow effect
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Smoothly react to keyboard visibility for layout tweaks
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false)
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    // Animate logo glow effect - gentle pulsing
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: false,
        }),
        Animated.timing(glowAnim, {
          toValue: 0,
          duration: 2000,
          useNativeDriver: false,
        }),
      ])
    ).start();
  }, [glowAnim]);

  useEffect(() => {
    // Check if user is already logged in
    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        if (session) {
          router.replace('/dashboard');
        } else {
          setInitializing(false);
        }
      })
      .catch((err) => {
        console.error('Session check failed:', err);
        setInitializing(false);
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        router.replace('/dashboard');
      } else {
        setInitializing(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  const handleLogin = async () => {
    Keyboard.dismiss();
    if (!email || !password) {
      setErrorMsg("Please enter both email and password.");
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) setErrorMsg(error.message);
      // If successful, onAuthStateChange handles redirect
    } finally {
      setLoading(false);
    }
  };

  // Loading screen while checking authentication
  if (initializing) {
    return (
      <LinearGradient
        colors={['#000000', '#0a0a0a', '#050505', '#000000']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1 }}
      >
        <StatusBar style="light" />
        <YStack flex={1} justifyContent="center" alignItems="center" gap="$4">
          <YStack alignItems="center" gap="$3">
            <Animated.View
              style={{
                shadowColor: '#FFD700',
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: glowAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.4, 0.8],
                }),
                shadowRadius: glowAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [15, 30],
                }),
                elevation: 10,
              }}
            >
              <Animated.Image
                source={require('../assets/images/logo.png')}
                style={{
                  width: 180,
                  height: 180,
                }}
                resizeMode="contain"
              />
            </Animated.View>
            <Spinner size="large" color="white" />
            <Text fontSize="$5" fontWeight="600" color="white" marginTop="$2">
              Loading...
            </Text>
            <Text fontSize="$3" color="rgba(255,255,255,0.6)" fontWeight="500">
              Please wait
            </Text>
          </YStack>
        </YStack>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient
      colors={['#000000', '#0a0a0a', '#050505', '#000000']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ flex: 1 }}
    >
        <StatusBar style="light" />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
        >
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              paddingBottom: keyboardVisible ? 160 : 120,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <YStack
                flex={1}
                justifyContent={keyboardVisible ? 'flex-start' : 'center'}
                alignItems="center"
                padding="$5"
                paddingTop={keyboardVisible ? '$8' : '$5'}
                minHeight="100%"
                gap={keyboardVisible ? '$4' : '$6'}
              >

              {/* Animated Background Elements */}
              <YStack
                position="absolute"
                top={-100}
                right={-100}
                width={400}
                height={400}
                borderRadius={200}
                opacity={keyboardVisible ? 0.08 : 0.15}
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
                opacity={keyboardVisible ? 0.04 : 0.1}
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
                <YStack alignItems="center" gap="$2" marginBottom="$3">
                  <YStack alignItems="center" gap="$3">
                    <Animated.View
                      style={{
                        shadowColor: '#FFD700',
                        shadowOffset: { width: 0, height: 0 },
                        shadowOpacity: glowAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.4, 0.8],
                        }),
                        shadowRadius: glowAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [15, 30],
                        }),
                        elevation: 10,
                      }}
                    >
                      <Animated.Image
                        source={require('../assets/images/logo.png')}
                        style={{
                          width: 180,
                          height: 180,
                        }}
                        resizeMode="contain"
                      />
                    </Animated.View>
                    <Text fontSize="$4" color="rgba(255,255,255,0.75)" textAlign="center" lineHeight={20} fontWeight="500">
                      Sign in to your account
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
                    shadowColor: '#000',
                    shadowOpacity: 0.18,
                    shadowRadius: 12,
                    shadowOffset: { width: 0, height: 8 },
                  }}
                >
                  {/* Email Input Group */}
                  <YStack gap="$2">
                    <Text fontSize="$2" fontWeight="700" color="rgba(255,255,255,0.7)" marginLeft="$2" letterSpacing={1}>
                      EMAIL
                    </Text>
                    <XStack
                      alignItems="center"
                      borderWidth={2}
                      borderColor={emailFocus ? 'rgba(88, 163, 117, 0.6)' : 'rgba(255, 255, 255, 0.15)'}
                      borderRadius="$4"
                      paddingLeft="$3"
                      paddingRight="$3"
                      backgroundColor={emailFocus ? 'rgba(88, 163, 117, 0.15)' : 'rgba(255, 255, 255, 0.08)'}
                      gap="$2.5"
                    >
                      <Mail size={18} color={emailFocus ? '#58a375' : 'rgba(255,255,255,0.5)'} />
                      <Input
                        flex={1}
                        unstyled
                        placeholder="you@company.com"
                        placeholderTextColor="rgba(255,255,255,0.45)"
                        value={email}
                        onChangeText={(t) => { setEmail(t); setErrorMsg(''); }}
                        onFocus={() => setEmailFocus(true)}
                        onBlur={() => setEmailFocus(false)}
                        returnKeyType="next"
                        ref={emailRef}
                        blurOnSubmit={false}
                        onSubmitEditing={() => passwordRef.current?.focus()}
                        autoCapitalize="none"
                        keyboardType="email-address"
                        paddingVertical="$3"
                        fontSize="$4"
                        fontWeight="500"
                        color="white"
                      />
                    </XStack>
                  </YStack>

                  {/* Password Input Group */}
                  <YStack gap="$2">
                    <Text fontSize="$2" fontWeight="700" color="rgba(255,255,255,0.7)" marginLeft="$2" letterSpacing={1}>
                      PASSWORD
                    </Text>
                    <XStack
                      alignItems="center"
                      borderWidth={2}
                      borderColor={passFocus ? 'rgba(88, 163, 117, 0.6)' : 'rgba(255, 255, 255, 0.15)'}
                      borderRadius="$4"
                      paddingLeft="$3"
                      paddingRight="$3"
                      backgroundColor={passFocus ? 'rgba(88, 163, 117, 0.15)' : 'rgba(255, 255, 255, 0.08)'}
                      gap="$2.5"
                    >
                      <Lock size={18} color={passFocus ? '#58a375' : 'rgba(255,255,255,0.5)'} />
                      <Input
                        flex={1}
                        unstyled
                        placeholder="••••••••"
                        placeholderTextColor="rgba(255,255,255,0.45)"
                        value={password}
                        onChangeText={(t) => { setPassword(t); setErrorMsg(''); }}
                        onFocus={() => setPassFocus(true)}
                        onBlur={() => setPassFocus(false)}
                        secureTextEntry={!showPassword}
                        ref={passwordRef}
                        returnKeyType="done"
                        onSubmitEditing={handleLogin}
                        paddingVertical="$3"
                        fontSize="$4"
                        fontWeight="500"
                        color="white"
                      />
                      <TouchableWithoutFeedback onPress={() => setShowPassword(!showPassword)}>
                        <YStack padding="$1.5">
                          {showPassword ? (
                            <Eye size={18} color={passFocus ? '#58a375' : 'rgba(255,255,255,0.5)'} />
                          ) : (
                            <EyeOff size={18} color={passFocus ? '#58a375' : 'rgba(255,255,255,0.5)'} />
                          )}
                        </YStack>
                      </TouchableWithoutFeedback>
                    </XStack>
                  </YStack>

                  {/* Error Message */}
                  {errorMsg ? (
                    <XStack
                      backgroundColor="rgba(239, 68, 68, 0.15)"
                      padding="$3"
                      borderRadius="$4"
                      alignItems="center"
                      borderWidth={1.5}
                      borderColor="rgba(239, 68, 68, 0.4)"
                      gap="$3"
                    >
                      <XCircle size={18} color="#ef4444" />
                      <Text color="#fca5a5" fontSize="$3" fontWeight="600" flex={1} lineHeight={20}>
                        {errorMsg}
                      </Text>
                    </XStack>
                  ) : null}

                  {/* Submit Button */}
                  <YStack borderRadius="$4" overflow="hidden" marginTop="$1">
                    <LinearGradient
                      colors={['#58a375', '#3a9970', '#2b805c']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={{ borderRadius: 12 }}
                    >
                      <Button
                        onPress={handleLogin}
                        disabled={loading}
                        backgroundColor="transparent"
                        borderRadius="$4"
                        height={48}
                        pressStyle={{ opacity: 0.85, scale: 0.98, backgroundColor: 'transparent' }}
                        hoverStyle={{ backgroundColor: 'transparent' }}
                      >
                        {loading ? (
                          <XStack gap="$2.5" alignItems="center">
                            <Spinner color="white" size="small" />
                            <Text color="white" fontWeight="700" fontSize="$4" letterSpacing={0.5}>
                              Logging in...
                            </Text>
                          </XStack>
                        ) : (
                          <Text color="white" fontWeight="700" fontSize="$4" letterSpacing={0.5}>
                            Login
                          </Text>
                        )}
                      </Button>
                    </LinearGradient>
                  </YStack>
                </YStack>

                {/* Help Section */}
                {!keyboardVisible && (
                  <YStack
                    alignItems="center"
                    gap="$2.5"
                    padding="$4"
                    backgroundColor="rgba(255, 255, 255, 0.03)"
                    borderRadius="$5"
                    borderWidth={1}
                    borderColor="rgba(255, 255, 255, 0.08)"
                  >
                    <Text fontSize="$4" color="rgba(255,255,255,0.6)" textAlign="center" lineHeight={22} fontWeight="600">
                      Need help logging in?
                    </Text>
                    <Text fontSize="$5" color="#58a375" fontWeight="900" letterSpacing={0.5}>
                      Contact IT Support
                    </Text>
                  </YStack>
                )}
              </YStack>

            </YStack>
            </TouchableWithoutFeedback>
          </ScrollView>
        </KeyboardAvoidingView>
      </LinearGradient>
  );
}
