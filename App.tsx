import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import { requestNotificationPermission } from './src/alarm/alarmScheduler';
import RootNavigator from './src/navigation/RootNavigator';

export default function App() {
  useEffect(() => {
    requestNotificationPermission();
  }, []);

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <RootNavigator />
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}
