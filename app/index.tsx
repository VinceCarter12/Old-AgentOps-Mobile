import { useState, useEffect } from 'react';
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
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../lib/supabase';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Focus states for styling animation logic
  const [emailFocus, setEmailFocus] = useState(false);
  const [passFocus, setPassFocus] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) router.replace('/dashboard');
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) router.replace('/dashboard');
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
    <Theme name="light">
      <LinearGradient
        colors={['#0F172A', '#1E293B', '#020617']}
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
            <YStack flex={1} justifyContent="center" alignItems="center" padding="$4">
              
              {/* Login Card */}
              <YStack 
                backgroundColor="white"
                borderRadius="$6"
                paddingVertical="$6"
                paddingHorizontal="$5"
                width="100%"
                maxWidth={400}
                gap="$4"
                elevation={Platform.OS === 'android' ? 10 : 0}
                shadowColor="black"
                shadowOffset={{ width: 0, height: 10 }}
                shadowOpacity={0.2}
                shadowRadius={20}
              >
                {/* Header */}
                <YStack alignItems="center" gap="$2" marginBottom="$2">
                  <YStack
                    backgroundColor="$blue3"
                    padding="$3"
                    borderRadius="$6"
                    marginBottom="$2"
                  >
                    <Text style={{ fontSize: 32 }}>💼</Text>
                  </YStack>
                  <Text fontSize="$8" fontWeight="800" color="$gray12">
                    Welcome Back
                  </Text>
                  <Text fontSize="$3" color="$gray10" textAlign="center">
                    Enter your credentials to access the Field Sales System.
                  </Text>
                </YStack>

                {/* Form Inputs */}
                <YStack gap="$4">
                  
                  {/* Email Input Group */}
                  <YStack>
                    <Text fontSize="$3" fontWeight="600" color="$gray11" marginBottom="$2" marginLeft="$1">
                      Email Address
                    </Text>
                    <XStack
                      alignItems="center"
                      borderWidth={1}
                      borderColor={emailFocus ? '$blue8' : '$gray5'}
                      borderRadius="$4"
                      paddingHorizontal="$3"
                      backgroundColor={emailFocus ? '$blue1' : '$gray1'}
                    >
                      <Text style={{ fontSize: 20, marginRight: 4 }}>✉️</Text>
                      <Input
                        flex={1}
                        unstyled
                        placeholder="name@company.com"
                        value={email}
                        onChangeText={(t) => { setEmail(t); setErrorMsg(''); }}
                        onFocus={() => setEmailFocus(true)}
                        onBlur={() => setEmailFocus(false)}
                        autoCapitalize="none"
                        keyboardType="email-address"
                        paddingVertical="$3"
                        paddingLeft="$3"
                        fontSize="$4"
                        color="$gray12"
                      />
                    </XStack>
                  </YStack>

                  {/* Password Input Group */}
                  <YStack>
                    <Text fontSize="$3" fontWeight="600" color="$gray11" marginBottom="$2" marginLeft="$1">
                      Password
                    </Text>
                    <XStack
                      alignItems="center"
                      borderWidth={1}
                      borderColor={passFocus ? '$blue8' : '$gray5'}
                      borderRadius="$4"
                      paddingHorizontal="$3"
                      backgroundColor={passFocus ? '$blue1' : '$gray1'}
                    >
                      <Text style={{ fontSize: 20, marginRight: 4 }}>🔒</Text>
                      <Input
                        flex={1}
                        unstyled
                        placeholder="Enter your password"
                        value={password}
                        onChangeText={(t) => { setPassword(t); setErrorMsg(''); }}
                        onFocus={() => setPassFocus(true)}
                        onBlur={() => setPassFocus(false)}
                        secureTextEntry={!showPassword}
                        paddingVertical="$3"
                        paddingLeft="$3"
                        fontSize="$4"
                        color="$gray12"
                      />
                      <TouchableWithoutFeedback onPress={() => setShowPassword(!showPassword)}>
                        <YStack padding="$2">
                          <Text style={{ fontSize: 20 }}>
                            {showPassword ? '👁️' : '🙈'}
                          </Text>
                        </YStack>
                      </TouchableWithoutFeedback>
                    </XStack>
                  </YStack>

                  {/* Error Message */}
                  {errorMsg ? (
                    <XStack 
                      backgroundColor="$red2" 
                      padding="$3" 
                      borderRadius="$4" 
                      alignItems="center"
                      borderWidth={1}
                      borderColor="$red5"
                    >
                      <Text color="$red10" fontSize="$3" fontWeight="600">
                        {errorMsg}
                      </Text>
                    </XStack>
                  ) : <YStack height={20} />} 
                  {/* Empty View maintains layout stability when no error */}

                  {/* Submit Button */}
                  <Button
                    onPress={handleLogin}
                    disabled={loading}
                    backgroundColor="#0F172A"
                    borderRadius="$4"
                    height={50}
                    pressStyle={{ opacity: 0.9, scale: 0.98 }}
                  >
                    {loading ? (
                      <Spinner color="white" />
                    ) : (
                      <XStack gap="$2" alignItems="center">
                        <Text color="white" fontWeight="bold" fontSize="$4">Sign In</Text>
                        <Text style={{ color: 'white', fontSize: 18 }}>→</Text>
                      </XStack>
                    )}
                  </Button>
                </YStack>

                <Separator marginVertical="$2" borderColor="$gray4" />

                <YStack alignItems="center">
                  <Text fontSize="$2" color="$gray9">
                    Having trouble logging in? Contact IT Support.
                  </Text>
                </YStack>

              </YStack>

              {/* Footer */}
              <Text marginTop="$6" color="rgba(255,255,255,0.5)" fontSize="$2">
                Field Sales Management System v1.0
              </Text>
            </YStack>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </LinearGradient>
    </Theme>
  );
}