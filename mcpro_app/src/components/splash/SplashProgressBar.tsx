import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { authColors } from '../auth/authTheme';

interface SplashProgressBarProps {
  complete: boolean;
  reduceMotion: boolean;
}

const trackWidth = 112;
const segmentWidth = 40;

export const SplashProgressBar: React.FC<SplashProgressBarProps> = ({
  complete,
  reduceMotion,
}) => {
  const translateX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (complete || reduceMotion) {
      return;
    }
    translateX.setValue(0);
    const sweep = Animated.loop(
      Animated.timing(translateX, {
        toValue: trackWidth,
        duration: 850,
        easing: Easing.linear,
        isInteraction: false,
        useNativeDriver: true,
      }),
    );
    sweep.start();
    return () => sweep.stop();
  }, [complete, reduceMotion, translateX]);

  return (
    <View
      accessible
      accessibilityLabel="Menyiapkan aplikasi"
      accessibilityRole="progressbar"
      accessibilityState={{ busy: !complete }}
      style={styles.track}
    >
      {complete ? (
        <View style={styles.fill} />
      ) : (
        <Animated.View
          style={[
            styles.fill,
            styles.segment,
            !reduceMotion && { transform: [{ translateX }] },
          ]}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  track: {
    width: trackWidth,
    height: 4,
    borderRadius: 2,
    backgroundColor: authColors.greenTint,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 2, backgroundColor: authColors.green },
  segment: { width: segmentWidth },
});
