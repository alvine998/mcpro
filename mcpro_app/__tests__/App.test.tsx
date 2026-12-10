/**
 * @format
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import { SplashScreen } from '../src/screens/SplashScreen';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
}));
jest.mock('react-native-keychain', () => ({
  getGenericPassword: jest.fn().mockResolvedValue(false),
}));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-webview', () => ({ WebView: 'WebView' }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: require('react-native').View,
  SafeAreaView: require('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

beforeEach(() => {
  jest.useFakeTimers();
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(true);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test.each([
  { fails: false, readTime: 100, remainingTime: 1900 },
  { fails: true, readTime: 2500, remainingTime: 0 },
])(
  'opens sign-in after two seconds and local storage settles at $readTime ms',
  async ({ fails, readTime, remainingTime }) => {
    let finishReading = () => {};
    jest.mocked(AsyncStorage.getItem).mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          finishReading = fails
            ? () => reject(new Error('Storage unavailable'))
            : () => resolve('true');
        }),
    );

    let app!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      app = ReactTestRenderer.create(<App />);
    });
    expect(app.root.findAllByType(SplashScreen)).toHaveLength(1);

    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(readTime);
    });
    expect(app.root.findAllByType(SplashScreen)).toHaveLength(1);

    await ReactTestRenderer.act(async () => {
      finishReading();
    });

    if (remainingTime > 0) {
      await ReactTestRenderer.act(async () => {
        jest.advanceTimersByTime(remainingTime - 1);
      });
      expect(app.root.findAllByType(SplashScreen)).toHaveLength(1);
      await ReactTestRenderer.act(async () => {
        jest.advanceTimersByTime(1);
      });
    }
    expect(app.root.findAllByType(SplashScreen)).toHaveLength(0);

    await ReactTestRenderer.act(async () => app.unmount());
  },
);
