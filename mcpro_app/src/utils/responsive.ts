import { Dimensions, PixelRatio } from 'react-native';

const BASE_WIDTH = 390;
const BASE_HEIGHT = 844;

export const getWindowDimensions = () => Dimensions.get('window');

export const wp = (percentage: number): number => {
  const { width } = Dimensions.get('window');
  return PixelRatio.roundToNearestPixel((width * percentage) / 100);
};

export const hp = (percentage: number): number => {
  const { height } = Dimensions.get('window');
  return PixelRatio.roundToNearestPixel((height * percentage) / 100);
};

export const scale = (size: number): number => {
  const { width } = Dimensions.get('window');
  const ratio = Math.min(width / BASE_WIDTH, 1.35);
  return PixelRatio.roundToNearestPixel(size * ratio);
};

export const verticalScale = (size: number): number => {
  const { height } = Dimensions.get('window');
  const ratio = Math.min(height / BASE_HEIGHT, 1.3);
  return PixelRatio.roundToNearestPixel(size * ratio);
};

export const moderateScale = (size: number, factor = 0.45): number => {
  return PixelRatio.roundToNearestPixel(size + (scale(size) - size) * factor);
};

export const isSmallDevice = (): boolean =>
  Dimensions.get('window').width < 360;

export const isTablet = (): boolean => {
  const { width, height } = Dimensions.get('window');
  const shortestSide = Math.min(width, height);
  return shortestSide >= 600;
};

export const getGridColumns = (): number => (isTablet() ? 2 : 1);
