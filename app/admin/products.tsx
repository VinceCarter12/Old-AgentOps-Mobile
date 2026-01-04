import { useState, useEffect } from 'react';
import { ScrollView, TouchableOpacity, RefreshControl, Image, Dimensions } from 'react-native';
import { YStack, XStack, Text, Spinner, Input } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Package, Search, Filter } from '@tamagui/lucide-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';
import { supabase } from '../../lib/supabase';

const THEME = {
  primary: '#58a375',
  gradientStart: '#1a1817',
  gradientMiddle: '#2d4a3e',
  gradientEnd: '#58a375',
  background: '#F8FAFC',
  cardBg: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
};

interface Product {
  id: number;
  product_code: string;
  product_name: string;
  description: string | null;
  category: string | null;
  unit_of_measure: string | null;
  price: string;
  cost: string | null;
  is_active: boolean;
  image_url: string | null;
  stock_quantity: number;
  created_at: string;
  updated_at: string;
}

const { width } = Dimensions.get('window');
const cardWidth = (width - 48) / 2; // 2 columns with padding

export default function AdminProductsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  useEffect(() => {
    filterProducts();
  }, [searchQuery, selectedCategory, products]);

  const fetchProducts = async () => {
    try {
      console.log('Fetching products from Supabase...');

      const { data, error } = await supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Supabase error:', error);
        throw error;
      }

      console.log('Products received:', data?.length || 0);

      if (data) {
        setProducts(data);
      }
    } catch (error) {
      console.error('Error fetching products:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchProducts();
  };

  const filterProducts = () => {
    let filtered = [...products];

    // Filter by search query
    if (searchQuery) {
      filtered = filtered.filter(
        (p) =>
          p.product_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.product_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.description?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    // Filter by category
    if (selectedCategory) {
      filtered = filtered.filter((p) => p.category === selectedCategory);
    }

    setFilteredProducts(filtered);
  };

  const formatCurrency = (amount: string) => {
    const num = parseFloat(amount);
    return `₱${num.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const getCategories = () => {
    const categories = new Set(products.map((p) => p.category).filter(Boolean));
    return Array.from(categories) as string[];
  };

  if (loading) {
    return (
      <YStack flex={1} justifyContent="center" alignItems="center" backgroundColor={THEME.background}>
        <Spinner size="large" color={THEME.primary} />
        <Text marginTop="$4" color={THEME.textSecondary}>Loading products...</Text>
      </YStack>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <YStack flex={1} backgroundColor={THEME.background}>
        {/* Header */}
        <LinearGradient
          colors={[THEME.gradientStart, THEME.gradientMiddle, THEME.gradientEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ paddingTop: insets.top + 16, paddingBottom: 24, paddingHorizontal: 20 }}
        >
          <XStack alignItems="center" gap="$3" marginBottom="$4">
            <TouchableOpacity onPress={() => router.back()}>
              <YStack
                width={44}
                height={44}
                borderRadius={22}
                backgroundColor="rgba(255, 255, 255, 0.15)"
                justifyContent="center"
                alignItems="center"
                borderWidth={1}
                borderColor="rgba(255, 255, 255, 0.2)"
              >
                <ArrowLeft size={24} color="#FFFFFF" />
              </YStack>
            </TouchableOpacity>
            <YStack flex={1}>
              <Text color="#FFFFFF" fontSize="$8" fontWeight="800">
                Product Catalog
              </Text>
              <Text color="#FFFFFF" fontSize="$3" opacity={0.9}>
                View all available products
              </Text>
            </YStack>
            <YStack
              width={50}
              height={50}
              borderRadius={25}
              backgroundColor="rgba(255, 255, 255, 0.15)"
              justifyContent="center"
              alignItems="center"
              borderWidth={1}
              borderColor="rgba(255, 255, 255, 0.2)"
            >
              <Package size={24} color="#FFFFFF" />
            </YStack>
          </XStack>

          {/* Summary */}
          <YStack
            backgroundColor="rgba(255, 255, 255, 0.15)"
            borderRadius="$4"
            padding="$4"
            borderWidth={1}
            borderColor="rgba(255, 255, 255, 0.2)"
          >
            <XStack justifyContent="space-between">
              <YStack>
                <Text color="#FFFFFF" fontSize="$2" opacity={0.9}>
                  Total Products
                </Text>
                <Text color="#FFFFFF" fontSize="$7" fontWeight="900">
                  {products.length}
                </Text>
              </YStack>
              <YStack alignItems="center">
                <Text color="#FFFFFF" fontSize="$2" opacity={0.9}>
                  Active
                </Text>
                <Text color="#FFFFFF" fontSize="$7" fontWeight="900">
                  {products.filter((p) => p.is_active).length}
                </Text>
              </YStack>
              <YStack alignItems="flex-end">
                <Text color="#FFFFFF" fontSize="$2" opacity={0.9}>
                  Categories
                </Text>
                <Text color="#FFFFFF" fontSize="$7" fontWeight="900">
                  {getCategories().length}
                </Text>
              </YStack>
            </XStack>
          </YStack>
        </LinearGradient>

        {/* Search and Filters */}
        <YStack padding="$4" gap="$3" backgroundColor={THEME.background}>
          {/* Search Bar */}
          <XStack
            backgroundColor={THEME.cardBg}
            borderRadius="$4"
            borderWidth={1}
            borderColor="#E2E8F0"
            paddingHorizontal="$3"
            alignItems="center"
            gap="$2"
          >
            <Search size={20} color={THEME.textSecondary} />
            <Input
              flex={1}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search products..."
              backgroundColor="transparent"
              borderWidth={0}
              fontSize="$3"
              paddingVertical="$3"
            />
          </XStack>

          {/* Category Filters */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <XStack gap="$2">
              <TouchableOpacity
                onPress={() => setSelectedCategory(null)}
                activeOpacity={0.7}
              >
                <YStack
                  backgroundColor={!selectedCategory ? THEME.primary : THEME.cardBg}
                  paddingHorizontal="$4"
                  paddingVertical="$2"
                  borderRadius="$4"
                  borderWidth={1}
                  borderColor={!selectedCategory ? THEME.primary : '#E2E8F0'}
                >
                  <Text
                    fontSize="$3"
                    fontWeight="700"
                    color={!selectedCategory ? '#FFFFFF' : THEME.textPrimary}
                  >
                    All
                  </Text>
                </YStack>
              </TouchableOpacity>
              {getCategories().map((category) => (
                <TouchableOpacity
                  key={category}
                  onPress={() => setSelectedCategory(category)}
                  activeOpacity={0.7}
                >
                  <YStack
                    backgroundColor={selectedCategory === category ? THEME.primary : THEME.cardBg}
                    paddingHorizontal="$4"
                    paddingVertical="$2"
                    borderRadius="$4"
                    borderWidth={1}
                    borderColor={selectedCategory === category ? THEME.primary : '#E2E8F0'}
                  >
                    <Text
                      fontSize="$3"
                      fontWeight="700"
                      color={selectedCategory === category ? '#FFFFFF' : THEME.textPrimary}
                    >
                      {category}
                    </Text>
                  </YStack>
                </TouchableOpacity>
              ))}
            </XStack>
          </ScrollView>
        </YStack>

        {/* Products Grid */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[THEME.primary]}
              tintColor={THEME.primary}
            />
          }
        >
          {filteredProducts.length === 0 ? (
            <YStack flex={1} justifyContent="center" alignItems="center" paddingVertical="$8">
              <Package size={64} color={THEME.textSecondary} opacity={0.3} />
              <Text fontSize="$5" fontWeight="700" color={THEME.textSecondary} marginTop="$4">
                No products found
              </Text>
              <Text fontSize="$3" color={THEME.textSecondary} textAlign="center" marginTop="$2">
                {searchQuery || selectedCategory
                  ? 'Try adjusting your filters'
                  : 'No products available yet'}
              </Text>
            </YStack>
          ) : (
            <YStack gap="$3">
              {filteredProducts.map((product) => (
                <YStack
                  key={product.id}
                  backgroundColor={THEME.cardBg}
                  borderRadius="$5"
                  borderWidth={1}
                  borderColor="#E2E8F0"
                  overflow="hidden"
                  shadowColor="#000"
                  shadowOffset={{ width: 0, height: 2 }}
                  shadowOpacity={0.1}
                  shadowRadius={8}
                >
                  <XStack>
                    {/* Product Image */}
                    <YStack
                      width={120}
                      height={120}
                      backgroundColor="#F1F5F9"
                      justifyContent="center"
                      alignItems="center"
                    >
                      {product.image_url ? (
                        <Image
                          source={{ uri: product.image_url }}
                          style={{ width: '100%', height: '100%' }}
                          resizeMode="cover"
                        />
                      ) : (
                        <Package size={48} color={THEME.textSecondary} opacity={0.3} />
                      )}
                    </YStack>

                    {/* Product Info */}
                    <YStack flex={1} padding="$3" gap="$2">
                      {/* Header: Category & Stock Badge */}
                      <XStack justifyContent="space-between" alignItems="center">
                        {product.category && (
                          <YStack
                            backgroundColor="#E8F5ED"
                            paddingHorizontal="$3"
                            paddingVertical="$1.5"
                            borderRadius="$2"
                          >
                            <Text fontSize="$2" fontWeight="700" color={THEME.primary}>
                              {product.category}
                            </Text>
                          </YStack>
                        )}
                        <YStack
                          backgroundColor={product.stock_quantity > 0 ? THEME.primary : THEME.danger}
                          paddingHorizontal="$3"
                          paddingVertical="$1.5"
                          borderRadius="$2"
                        >
                          <Text fontSize="$2" fontWeight="800" color="#FFFFFF">
                            {product.stock_quantity > 0 ? 'AVAILABLE' : 'OUT'}
                          </Text>
                        </YStack>
                      </XStack>

                      {/* Product Name */}
                      <Text
                        fontSize="$5"
                        fontWeight="800"
                        color={THEME.textPrimary}
                        numberOfLines={1}
                      >
                        {product.product_name}
                      </Text>

                      {/* Product Code */}
                      <Text fontSize="$2" color={THEME.textSecondary} fontWeight="600">
                        {product.product_code}
                      </Text>

                      {/* Bottom Row: Price & Stock */}
                      <XStack justifyContent="space-between" alignItems="flex-end" marginTop="$1">
                        {/* Price */}
                        <YStack>
                          <Text fontSize="$6" fontWeight="900" color={THEME.primary}>
                            {formatCurrency(product.price)}
                          </Text>
                          <Text fontSize="$2" color={THEME.textSecondary} fontWeight="600">
                            per {product.unit_of_measure || 'unit'}
                          </Text>
                        </YStack>

                        {/* Stock Quantity */}
                        <YStack alignItems="flex-end">
                          <Text fontSize="$2" color={THEME.textSecondary} fontWeight="600">
                            Stock
                          </Text>
                          <Text fontSize="$7" fontWeight="900" color={THEME.textPrimary}>
                            {product.stock_quantity}
                          </Text>
                        </YStack>
                      </XStack>
                    </YStack>
                  </XStack>

                  {/* Description - Full Width Bottom */}
                  {product.description && (
                    <YStack
                      backgroundColor="#F8FAFC"
                      padding="$3"
                      borderTopWidth={1}
                      borderTopColor="#E2E8F0"
                    >
                      <Text
                        fontSize="$3"
                        color={THEME.textSecondary}
                        numberOfLines={2}
                      >
                        {product.description}
                      </Text>
                    </YStack>
                  )}
                </YStack>
              ))}
            </YStack>
          )}
        </ScrollView>
      </YStack>
    </>
  );
}
