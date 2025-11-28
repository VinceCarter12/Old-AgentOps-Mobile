import { useState } from 'react';
import { Modal, TouchableOpacity, StyleSheet, View, Text as RNText } from 'react-native';
import { YStack, XStack, Text, Button } from 'tamagui';
import { X, Delete } from '@tamagui/lucide-icons';

interface PinDialogProps {
  visible: boolean;
  title: string;
  onConfirm: (pin: string) => void;
  onCancel: () => void;
  correctPin?: string; // For validation mode
}

const THEME = {
  primary: '#58a375',
  error: '#ef4444',
  background: '#ffffff',
  text: '#1a1817',
};

export function PinDialog({ visible, title, onConfirm, onCancel, correctPin }: PinDialogProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleNumberPress = (num: string) => {
    if (pin.length < 4) {
      const newPin = pin + num;
      setPin(newPin);
      setError('');

      // Auto-submit when 4 digits entered
      if (newPin.length === 4) {
        setTimeout(() => {
          if (correctPin) {
            // Validation mode
            if (newPin === correctPin) {
              onConfirm(newPin);
              reset();
            } else {
              setError('Incorrect PIN');
              setPin('');
            }
          } else {
            // Setup mode
            onConfirm(newPin);
            reset();
          }
        }, 100);
      }
    }
  };

  const handleDelete = () => {
    setPin(pin.slice(0, -1));
    setError('');
  };

  const reset = () => {
    setPin('');
    setError('');
  };

  const handleCancel = () => {
    reset();
    onCancel();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleCancel}
    >
      <View style={styles.overlay}>
        <YStack
          backgroundColor={THEME.background}
          borderRadius="$6"
          padding="$6"
          width={320}
          gap="$4"
          elevation={8}
        >
          {/* Header */}
          <XStack justifyContent="space-between" alignItems="center">
            <Text fontSize="$6" fontWeight="700" color={THEME.text}>
              {title}
            </Text>
            <TouchableOpacity onPress={handleCancel}>
              <X size={24} color={THEME.text} />
            </TouchableOpacity>
          </XStack>

          {/* PIN Display */}
          <XStack justifyContent="center" gap="$4" paddingVertical="$4">
            {[0, 1, 2, 3].map((index) => (
              <View
                key={index}
                style={[
                  styles.pinDot,
                  pin.length > index && styles.pinDotFilled,
                  error && styles.pinDotError,
                ]}
              />
            ))}
          </XStack>

          {error ? (
            <Text color={THEME.error} textAlign="center" fontSize="$3" fontWeight="600">
              {error}
            </Text>
          ) : (
            <Text color="$gray10" textAlign="center" fontSize="$3">
              Enter 4-digit PIN
            </Text>
          )}

          {/* Number Pad */}
          <YStack gap="$3">
            {[
              ['1', '2', '3'],
              ['4', '5', '6'],
              ['7', '8', '9'],
              ['', '0', 'del'],
            ].map((row, rowIndex) => (
              <XStack key={rowIndex} gap="$3" justifyContent="center">
                {row.map((num) => (
                  <View key={num} style={styles.buttonContainer}>
                    {num === '' ? (
                      <View style={styles.button} />
                    ) : num === 'del' ? (
                      <TouchableOpacity
                        style={[styles.button, styles.deleteButton]}
                        onPress={handleDelete}
                        disabled={pin.length === 0}
                      >
                        <Delete size={24} color={pin.length === 0 ? '#9ca3af' : THEME.text} />
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={styles.button}
                        onPress={() => handleNumberPress(num)}
                      >
                        <RNText style={styles.buttonText}>{num}</RNText>
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </XStack>
            ))}
          </YStack>

          {/* Cancel Button */}
          <Button
            variant="outlined"
            onPress={handleCancel}
            borderColor="$gray8"
            color="$gray11"
          >
            Cancel
          </Button>
        </YStack>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pinDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#d1d5db',
    backgroundColor: 'transparent',
  },
  pinDotFilled: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  pinDotError: {
    borderColor: THEME.error,
    backgroundColor: THEME.error,
  },
  buttonContainer: {
    width: 70,
    height: 70,
  },
  button: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#f3f4f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButton: {
    backgroundColor: '#fee2e2',
  },
  buttonText: {
    fontSize: 24,
    fontWeight: '600',
    color: THEME.text,
  },
});
