import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { authColors } from '../components/auth/authTheme';
import { SplashProgressBar } from '../components/splash/SplashProgressBar';

const minimumSplashDuration = 2000;

interface SplashScreenProps {
  isReady: boolean;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  isReady,
  onFinish,
}) => {
  const opacity = useRef(new Animated.Value(1)).current;
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [logoReady, setLogoReady] = useState(false);
  const [minimumDurationElapsed, setMinimumDurationElapsed] = useState(false);
  const canFinish = isReady && minimumDurationElapsed;

  useEffect(() => {
    const timer = setTimeout(
      () => setMinimumDurationElapsed(true),
      minimumSplashDuration,
    );
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion,
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (active) {
          setReduceMotion(current => current ?? enabled);
        }
      })
      .catch(() => {
        if (active) {
          setReduceMotion(current => current ?? true);
        }
      });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!isReady || logoReady || reduceMotion !== false) {
      return;
    }
    const deadline = setTimeout(() => setLogoReady(true), 250);
    return () => clearTimeout(deadline);
  }, [isReady, logoReady, reduceMotion]);

  useEffect(() => {
    if (!canFinish || reduceMotion === null) {
      return;
    }
    if (reduceMotion) {
      onFinish();
      return;
    }
    if (!logoReady) {
      return;
    }
    const transition = Animated.timing(opacity, {
      toValue: 0,
      duration: 220,
      useNativeDriver: true,
      isInteraction: false,
    });
    transition.start(({ finished }) => {
      if (finished) {
        onFinish();
      }
    });
    return () => transition.stop();
  }, [canFinish, logoReady, onFinish, opacity, reduceMotion]);

  return (
    <Animated.View style={[styles.screen, { opacity }]}>
      <SafeAreaView style={styles.content}>
        <Image
          source={require('../assets/mcpro-logo.png')}
          style={styles.logo}
          resizeMode="contain"
          fadeDuration={0}
          accessible
          accessibilityLabel="MCPRO"
          onLoadEnd={() => setLogoReady(true)}
        />
        <SplashProgressBar
          complete={canFinish && logoReady}
          reduceMotion={reduceMotion !== false}
        />
      </SafeAreaView>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    backgroundColor: authColors.canvas,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 18,
  },
  logo: { width: 224, maxWidth: '100%', height: (224 * 533) / 1600 },
});
