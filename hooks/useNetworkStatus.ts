import { useState, useEffect } from 'react';
import NetInfo from '@react-native-community/netinfo';

export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    // Get initial network state
    NetInfo.fetch().then(state => {
      setIsOnline(Boolean(state.isConnected && state.isInternetReachable));
    });

    // Subscribe to network state changes
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsOnline(Boolean(state.isConnected && state.isInternetReachable));
    });

    return () => {
      unsubscribe();
    };
  }, []);

  return isOnline;
}
