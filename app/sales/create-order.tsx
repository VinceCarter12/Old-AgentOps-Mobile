import { useState, useEffect } from 'react';
import { ScrollView, Alert, KeyboardAvoidingView, Platform, TouchableOpacity, StyleSheet, View, TextInput } from 'react-native';
import { Text, YStack, XStack, Spinner } from 'tamagui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Stack } from 'expo-router';
import { ArrowLeft, Package, Calendar, Truck, DollarSign, AlertCircle, Store, FileText, ShoppingCart } from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Switch } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';

const PRIMARY_GREEN = '#2b805c';

interface Store {
  id: string;
  store_name: string;
  address: string;
  contact_person: string;
  contact_number: string;
}

export default function CreateOrderScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();

  const storeId = params.storeId as string;

  // Store info
  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);

  // Order fields
  const [itemsDescription, setItemsDescription] = useState('');
  const [totalItems, setTotalItems] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('COD');
  const [orderNotes, setOrderNotes] = useState('');

  // Delivery fields
  const [requiresDelivery, setRequiresDelivery] = useState(true);
  const [deliveryDate, setDeliveryDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [deliveryInstructions, setDeliveryInstructions] = useState('');

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchStoreDetails();
  }, [storeId]);

  const fetchStoreDetails = async () => {
    try {
      const { data, error } = await supabase
        .from('stores')
        .select('id, store_name, address, contact_person, contact_number')
        .eq('id', storeId)
        .single();

      if (error) throw error;
      setStore(data);
    } catch (error: any) {
      console.error('Error fetching store:', error);
      Alert.alert('Error', 'Failed to load store details');
    } finally {
      setLoading(false);
    }
  };

  const generateOrderNumber = async (): Promise<string> => {
    const year = new Date().getFullYear();
    const { data, error } = await supabase
      .from('transactions')
      .select('transaction_number')
      .ilike('transaction_number', `SO-${year}-%`)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      console.error('Error generating order number:', error);
      return `SO-${year}-0001`;
    }

    if (!data || data.length === 0) {
      return `SO-${year}-0001`;
    }

    const lastNumber = data[0].transaction_number;
    const lastSequence = parseInt(lastNumber.split('-')[2]);
    const newSequence = (lastSequence + 1).toString().padStart(4, '0');
    return `SO-${year}-${newSequence}`;
  };

  const generateDeliveryOrderNumber = async (): Promise<string> => {
    const year = new Date().getFullYear();
    const { data, error } = await supabase
      .from('delivery_orders')
      .select('order_number')
      .ilike('order_number', `DO-${year}-%`)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      console.error('Error generating delivery number:', error);
      return `DO-${year}-0001`;
    }

    if (!data || data.length === 0) {
      return `DO-${year}-0001`;
    }

    const lastNumber = data[0].order_number;
    const lastSequence = parseInt(lastNumber.split('-')[2]);
    const newSequence = (lastSequence + 1).toString().padStart(4, '0');
    return `DO-${year}-${newSequence}`;
  };

  const handleSubmit = async () => {
    // Validation
    if (!itemsDescription.trim()) {
      Alert.alert('Validation Error', 'Please enter items description');
      return;
    }

    if (!totalAmount || parseFloat(totalAmount) <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid total amount');
      return;
    }

    if (requiresDelivery && !deliveryDate) {
      Alert.alert('Validation Error', 'Please select a delivery date');
      return;
    }

    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Generate order number
      const orderNumber = await generateOrderNumber();

      // Create transaction
      const amount = parseFloat(totalAmount);
      const transactionData = {
        transaction_number: orderNumber,
        store_id: storeId,
        created_by: user.id,
        items_description: itemsDescription.trim(),
        total_items: totalItems ? parseInt(totalItems) : null,
        total_amount: amount,
        balance_remaining: amount, // Initially, balance equals total amount
        payment_terms: paymentTerms,
        notes: orderNotes.trim() || null,
        requires_delivery: requiresDelivery,
        delivery_date: requiresDelivery ? deliveryDate.toISOString().split('T')[0] : null,
        delivery_instructions: requiresDelivery ? deliveryInstructions.trim() || null : null,
        status: 'PENDING',
        created_at: new Date().toISOString(),
      };

      const { data: transaction, error: transactionError } = await supabase
        .from('transactions')
        .insert(transactionData)
        .select()
        .single();

      if (transactionError) throw transactionError;

      // Auto-create delivery order if required
      if (requiresDelivery && transaction) {
        const deliveryNumber = await generateDeliveryOrderNumber();

        const deliveryData = {
          order_number: deliveryNumber,
          transaction_id: transaction.id,
          store_id: storeId,
          created_by: user.id,
          delivery_date: deliveryDate.toISOString().split('T')[0],
          total_items: totalItems ? parseInt(totalItems) : null,
          items_description: itemsDescription.trim(),
          special_instructions: deliveryInstructions.trim() || null,
          status: 'PENDING',
          created_at: new Date().toISOString(),
        };

        const { error: deliveryError } = await supabase
          .from('delivery_orders')
          .insert(deliveryData);

        if (deliveryError) {
          console.error('Delivery creation error:', deliveryError);
          // Don't fail the whole operation if delivery creation fails
          Alert.alert(
            'Order Created',
            `Order ${orderNumber} created successfully, but delivery order creation failed. Admin can create it manually.`,
            [{ text: 'OK', onPress: () => router.back() }]
          );
          return;
        }

        Alert.alert(
          'Success!',
          `Order ${orderNumber} and delivery ${deliveryNumber} created successfully!`,
          [{ text: 'OK', onPress: () => router.back() }]
        );
      } else {
        Alert.alert(
          'Success!',
          `Order ${orderNumber} created successfully!`,
          [{ text: 'OK', onPress: () => router.back() }]
        );
      }
    } catch (error: any) {
      console.error('Error creating order:', error);
      Alert.alert('Error', error.message || 'Failed to create order');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor="#f8fafc">
        <Spinner size="large" color={PRIMARY_GREEN} />
        <Text marginTop="$4" color="#64748b" fontSize={15}>Loading store details...</Text>
      </YStack>
    );
  }

  if (!store) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor="#f8fafc" padding="$4">
        <View style={styles.errorIconContainer}>
          <AlertCircle size={48} color="#ef4444" />
        </View>
        <Text marginTop="$4" fontSize={20} fontWeight="700" color="#1e293b">Store not found</Text>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </YStack>
    );
  }

  const paymentOptions = ['COD', '7 Days', '15 Days', '30 Days', '60 Days'];

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <YStack flex={1} backgroundColor="#f8fafc">
          {/* Custom Header with Back Button */}
          <LinearGradient
            colors={['#1e5c44', '#2b805c']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.header, { paddingTop: insets.top + 12 }]}
          >
            <XStack alignItems="center" gap="$3">
              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.back();
                }}
                style={styles.headerBackButton}
                activeOpacity={0.7}
              >
                <ArrowLeft size={22} color="white" />
              </TouchableOpacity>
              <YStack flex={1}>
                <Text fontSize={20} fontWeight="700" color="white">
                  Create Order
                </Text>
                <Text fontSize={13} color="white" opacity={0.9} marginTop="$1">
                  {store.store_name}
                </Text>
              </YStack>
            </XStack>
          </LinearGradient>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <YStack padding="$4" gap="$4">
            {/* Store Info Card */}
            <View style={styles.card}>
              <XStack alignItems="center" gap="$3" marginBottom="$3">
                <View style={styles.iconContainer}>
                  <Store size={22} color={PRIMARY_GREEN} />
                </View>
                <Text fontSize={18} fontWeight="700" color="#1e293b">
                  Store Information
                </Text>
              </XStack>
              <YStack gap="$2">
                <Text fontSize={14} color="#64748b">{store.address}</Text>
                {store.contact_person && (
                  <Text fontSize={14} color="#64748b">Contact: {store.contact_person}</Text>
                )}
                {store.contact_number && (
                  <Text fontSize={14} color="#64748b">Phone: {store.contact_number}</Text>
                )}
              </YStack>
            </View>

            {/* Order Details */}
            <View style={styles.card}>
              <XStack alignItems="center" gap="$3" marginBottom="$4">
                <View style={styles.iconContainer}>
                  <Package size={22} color={PRIMARY_GREEN} />
                </View>
                <Text fontSize={18} fontWeight="700" color="#1e293b">
                  Order Details
                </Text>
              </XStack>

              <YStack gap="$4">
                {/* Items Description */}
                <YStack gap="$2">
                  <Text fontSize={14} fontWeight="600" color="#475569">
                    Items Description <Text color="#ef4444">*</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    placeholder="e.g., 10 cases Beer San Miguel, 5 cases Coca-Cola"
                    placeholderTextColor="#94a3b8"
                    value={itemsDescription}
                    onChangeText={setItemsDescription}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                  />
                </YStack>

                {/* Total Items */}
                <YStack gap="$2">
                  <Text fontSize={14} fontWeight="600" color="#475569">
                    Total Items (Optional)
                  </Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g., 15"
                    placeholderTextColor="#94a3b8"
                    value={totalItems}
                    onChangeText={setTotalItems}
                    keyboardType="numeric"
                  />
                </YStack>

                {/* Total Amount */}
                <YStack gap="$2">
                  <Text fontSize={14} fontWeight="600" color="#475569">
                    Total Amount (₱) <Text color="#ef4444">*</Text>
                  </Text>
                  <View style={styles.amountInputContainer}>
                    <DollarSign size={20} color="#64748b" style={{ marginRight: 8 }} />
                    <TextInput
                      style={styles.amountInput}
                      placeholder="0.00"
                      placeholderTextColor="#94a3b8"
                      value={totalAmount}
                      onChangeText={setTotalAmount}
                      keyboardType="decimal-pad"
                    />
                  </View>
                </YStack>

                {/* Payment Terms */}
                <YStack gap="$2">
                  <Text fontSize={14} fontWeight="600" color="#475569">
                    Payment Terms
                  </Text>
                  <XStack gap="$2" flexWrap="wrap">
                    {paymentOptions.map((term) => (
                      <TouchableOpacity
                        key={term}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          setPaymentTerms(term);
                        }}
                        style={[
                          styles.paymentButton,
                          paymentTerms === term && styles.paymentButtonActive
                        ]}
                        activeOpacity={0.7}
                      >
                        <Text
                          fontSize={14}
                          fontWeight="600"
                          color={paymentTerms === term ? 'white' : '#64748b'}
                        >
                          {term}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </XStack>
                </YStack>

                {/* Order Notes */}
                <YStack gap="$2">
                  <Text fontSize={14} fontWeight="600" color="#475569">
                    Order Notes (Optional)
                  </Text>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    placeholder="Additional notes about this order"
                    placeholderTextColor="#94a3b8"
                    value={orderNotes}
                    onChangeText={setOrderNotes}
                    multiline
                    numberOfLines={2}
                    textAlignVertical="top"
                  />
                </YStack>
              </YStack>
            </View>

            {/* Delivery Options */}
            <View style={styles.card}>
              <XStack alignItems="center" justifyContent="space-between" marginBottom="$4">
                <XStack alignItems="center" gap="$3">
                  <View style={styles.iconContainer}>
                    <Truck size={22} color={PRIMARY_GREEN} />
                  </View>
                  <Text fontSize={18} fontWeight="700" color="#1e293b">
                    Delivery Required?
                  </Text>
                </XStack>
                <Switch
                  value={requiresDelivery}
                  onValueChange={(value) => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setRequiresDelivery(value);
                  }}
                  trackColor={{ false: '#cbd5e1', true: PRIMARY_GREEN }}
                  thumbColor="white"
                  ios_backgroundColor="#cbd5e1"
                />
              </XStack>

              {requiresDelivery && (
                <YStack gap="$4">
                  {/* Delivery Date */}
                  <YStack gap="$2">
                    <Text fontSize={14} fontWeight="600" color="#475569">
                      Delivery Date <Text color="#ef4444">*</Text>
                    </Text>
                    <TouchableOpacity
                      onPress={() => setShowDatePicker(true)}
                      style={styles.datePickerButton}
                      activeOpacity={0.7}
                    >
                      <Calendar size={20} color={PRIMARY_GREEN} />
                      <Text fontSize={15} color="#1e293b" fontWeight="500">
                        {deliveryDate.toLocaleDateString('en-US', {
                          weekday: 'short',
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </Text>
                    </TouchableOpacity>
                    {showDatePicker && (
                      <DateTimePicker
                        value={deliveryDate}
                        mode="date"
                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                        onChange={(event, selectedDate) => {
                          setShowDatePicker(Platform.OS === 'ios');
                          if (selectedDate) {
                            setDeliveryDate(selectedDate);
                          }
                        }}
                        minimumDate={new Date()}
                      />
                    )}
                  </YStack>

                  {/* Delivery Instructions */}
                  <YStack gap="$2">
                    <Text fontSize={14} fontWeight="600" color="#475569">
                      Delivery Instructions (Optional)
                    </Text>
                    <TextInput
                      style={[styles.input, styles.textArea]}
                      placeholder="e.g., Deliver before 10am, Call upon arrival"
                      placeholderTextColor="#94a3b8"
                      value={deliveryInstructions}
                      onChangeText={setDeliveryInstructions}
                      multiline
                      numberOfLines={2}
                      textAlignVertical="top"
                    />
                  </YStack>
                </YStack>
              )}
            </View>

            {/* Submit Button */}
            <TouchableOpacity
              style={[
                styles.submitButton,
                submitting && styles.submitButtonDisabled
              ]}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.8}
            >
              {submitting ? (
                <Spinner color="white" size="small" />
              ) : (
                <FileText size={22} color="white" />
              )}
              <Text style={styles.submitButtonText}>
                {submitting ? 'Creating Order...' : 'Create Order'}
              </Text>
            </TouchableOpacity>

            {/* Bottom spacing */}
            <YStack height={20} />
          </YStack>
        </ScrollView>
      </YStack>
    </KeyboardAvoidingView>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  headerBackButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  errorIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButton: {
    marginTop: 24,
    backgroundColor: PRIMARY_GREEN,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
  },
  backButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#1e293b',
  },
  textArea: {
    minHeight: 100,
    paddingTop: 16,
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 16,
  },
  amountInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    color: '#1e293b',
    paddingVertical: 16,
  },
  paymentButton: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
  },
  paymentButtonActive: {
    backgroundColor: PRIMARY_GREEN,
    borderColor: PRIMARY_GREEN,
  },
  datePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 16,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: PRIMARY_GREEN,
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  submitButtonDisabled: {
    backgroundColor: '#94a3b8',
  },
  submitButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '700',
  },
});
