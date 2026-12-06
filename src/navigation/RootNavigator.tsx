import {
  DarkTheme,
  NavigationContainer,
  type NavigatorScreenParams,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import HomeScreen from '../screens/HomeScreen';
import UnitsBoardScreen from '../screens/UnitsBoardScreen';
import StartRentalScreen from '../screens/StartRentalScreen';
import ExtendSessionScreen from '../screens/ExtendSessionScreen';
import SwapDeviceScreen from '../screens/SwapDeviceScreen';
import UnitEditScreen from '../screens/UnitEditScreen';
import AlarmSettingsScreen from '../screens/AlarmSettingsScreen';
import FinanceScreen from '../screens/FinanceScreen';
import { AlarmProvider } from '../context/AlarmContext';
import { FinanceIcon, HomeIcon, SettingsIcon, UnitsIcon } from '../components/AppIcons';
import { colors } from '../theme/colors';

export type MainTabParamList = {
  Beranda: undefined;
  Unit: undefined;
  Keuangan: undefined;
  Pengaturan: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  StartRental: { unitId?: number } | undefined;
  ExtendSession: { sessionId: number };
  SwapDevice: { sessionId: number };
  UnitEdit: { unitId: number | null };
};

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.borderSubtle,
    primary: colors.primary,
  },
};

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textDim,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.borderSubtle,
          borderTopWidth: 1,
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '700',
        },
      }}
    >
      <Tab.Screen
        name="Beranda"
        component={HomeScreen}
        options={{
          tabBarIcon: ({ color, size }) => <HomeIcon color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Unit"
        component={UnitsBoardScreen}
        options={{
          tabBarIcon: ({ color, size }) => <UnitsIcon color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Keuangan"
        component={FinanceScreen}
        options={{
          tabBarIcon: ({ color, size }) => <FinanceIcon color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Pengaturan"
        component={AlarmSettingsScreen}
        options={{
          headerShown: true,
          headerTitle: 'Pengaturan Alarm',
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: { fontSize: 20, fontWeight: '800' },
          tabBarIcon: ({ color, size }) => <SettingsIcon color={color} size={size} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  return (
    <AlarmProvider>
      <NavigationContainer ref={navigationRef} theme={navTheme}>
        <Stack.Navigator
          screenOptions={{
            animation: 'slide_from_right',
            contentStyle: { backgroundColor: colors.bg },
            headerBackButtonDisplayMode: 'minimal',
            headerShadowVisible: false,
            headerStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.text,
            headerTitleAlign: 'left',
            headerTitleStyle: { fontSize: 18, fontWeight: '700' },
          }}
        >
          <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
          <Stack.Screen name="StartRental" component={StartRentalScreen} options={{ title: 'Mulai Sewa / Booking' }} />
          <Stack.Screen
            name="ExtendSession"
            component={ExtendSessionScreen}
            options={{ title: 'Tambah Durasi' }}
          />
          <Stack.Screen name="SwapDevice" component={SwapDeviceScreen} options={{ title: 'Ganti Unit' }} />
          <Stack.Screen name="UnitEdit" component={UnitEditScreen} options={{ title: 'Kelola Unit' }} />
        </Stack.Navigator>
      </NavigationContainer>
    </AlarmProvider>
  );
}
