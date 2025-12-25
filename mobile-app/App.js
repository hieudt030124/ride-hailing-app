// mobile-app/App.js
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import LoginScreen from './screens/LoginScreen';
import RegisterScreen from './screens/RegisterScreen';

import RiderHome from './screens/RiderHome';
import RiderTripTracking from './screens/RiderTripTracking';
import DriverHome from './screens/DriverHome';
import AdminDashboard from './screens/AdminDashboard';

import BookRideScreen from './screens/BookRideScreen';
import DriverTripDetail from './screens/DriverTripDetail';
import DriverMyTrips from './screens/DriverMyTrips';
import RiderMyTrips from './screens/RiderMyTrips';
import LocationPickerScreen from './screens/LocationPickerScreen';
import TripChatScreen from './screens/TripChatScreen';

import ProfileScreen from './screens/ProfileScreen';
import PaymentScreen from './screens/PaymentScreen'; // ✅ THÊM DÒNG NÀY

const Stack = createNativeStackNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Login">
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Register" component={RegisterScreen} options={{ headerShown: false }} />

        <Stack.Screen name="RiderHome" component={RiderHome} options={{ headerShown: false }} />
        <Stack.Screen name="Profile" component={ProfileScreen} options={{ headerShown: false }} />

        <Stack.Screen name="Payment" component={PaymentScreen} options={{ headerShown: false }} />

        <Stack.Screen name="BookRide" component={BookRideScreen} options={{ headerShown: false }} />
        <Stack.Screen name="LocationPicker" component={LocationPickerScreen} options={{ headerShown: false }} />
        <Stack.Screen name="RiderTripTracking" component={RiderTripTracking} options={{ headerShown: false }} />

        <Stack.Screen name="TripChat" component={TripChatScreen} options={{ headerShown: false }} />

        <Stack.Screen name="DriverHome" component={DriverHome} options={{ headerShown: false }} />
        <Stack.Screen name="DriverTripDetail" component={DriverTripDetail} options={{ headerShown: false }} />
        <Stack.Screen name="DriverMyTrips" component={DriverMyTrips} options={{ headerShown: false }} />
        <Stack.Screen name="RiderMyTrips" component={RiderMyTrips} options={{ headerShown: false }} />

        <Stack.Screen name="AdminDashboard" component={AdminDashboard} options={{ headerShown: false }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
