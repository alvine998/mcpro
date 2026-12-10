import React from 'react';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors } from '../../theme/tokens';
import { moderateScale } from '../../utils/responsive';

export interface AppIconProps {
  name: string;
  size?: number;
  color?: string;
}

export const AppIcon: React.FC<AppIconProps> = ({
  name,
  size = 20,
  color = colors.textPrimary,
}) => {
  return (
    <MaterialCommunityIcons
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
      name={name}
      size={moderateScale(size)}
      color={color}
    />
  );
};
