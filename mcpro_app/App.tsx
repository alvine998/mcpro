import React from 'react';
import { StatusBar } from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { HotToastViewport } from './src/components/common/HotToast';
import { AppProvider } from './src/context/AppContext';
import { AppNavigator } from './src/navigation/AppNavigator';

function App(): React.JSX.Element {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar barStyle="dark-content" />
      <AppProvider>
        <AppNavigator />
        <HotToastViewport />
      </AppProvider>
    </SafeAreaProvider>
  );
}

export default App;
