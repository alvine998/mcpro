import React from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { authColors } from './authTheme';

export const AuthBrandHero: React.FC = () => (
  <>
    <View style={styles.brand}>
      <Image
        source={require('../../assets/mcpro-logo.png')}
        style={styles.logo}
        resizeMode="contain"
        accessible
        accessibilityLabel="MCPRO, Midland Construction Progress"
      />
      <Text style={styles.developer}>Midland Properti</Text>
    </View>

    <View style={styles.hero}>
      <View style={StyleSheet.absoluteFill}>
        <Image
          source={require('../../assets/auth-townhouse.jpg')}
          style={styles.photo}
          resizeMode="cover"
          accessible={false}
        />
      </View>
      <View style={styles.tint} />
      <View style={styles.rule} />
      <Text style={styles.headline}>
        Pantau progres{'\n'}
        <Text style={styles.headlineAccent}>pembangunan</Text>
      </Text>
    </View>
  </>
);

const styles = StyleSheet.create({
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  logo: { width: 152, height: 50, marginLeft: -10 },
  developer: {
    flexShrink: 1,
    color: authColors.muted,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'right',
  },
  hero: {
    minHeight: 192,
    paddingHorizontal: 22,
    paddingVertical: 24,
    justifyContent: 'flex-end',
    backgroundColor: authColors.hero,
    borderRadius: 22,
    overflow: 'hidden',
  },
  photo: { width: '100%', height: '100%' },
  tint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8,25,18,0.20)',
  },
  rule: {
    width: 31,
    height: 2,
    backgroundColor: authColors.gold,
    marginBottom: 10,
  },
  headline: {
    color: authColors.surface,
    fontFamily: Platform.select({ ios: 'Georgia', android: 'serif' }),
    fontSize: 30,
    letterSpacing: -0.65,
    textShadowColor: 'rgba(8,25,18,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  headlineAccent: { color: authColors.gold },
});
