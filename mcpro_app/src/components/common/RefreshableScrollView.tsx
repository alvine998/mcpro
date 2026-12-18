import React from 'react';
import {
  Platform,
  RefreshControl,
  ScrollView,
  ScrollViewProps,
  StyleSheet,
} from 'react-native';
import { useAppContext } from '../../context/AppContext';
import { colors, layout, spacing } from '../../theme/tokens';

export function RefreshableScrollView({
  contentContainerStyle,
  children,
  ...props
}: ScrollViewProps) {
  const { isLoading, refreshAllData } = useAppContext();

  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'none'}
      contentContainerStyle={[styles.content, contentContainerStyle]}
      refreshControl={
        <RefreshControl
          refreshing={isLoading}
          onRefresh={() => refreshAllData()}
          tintColor={colors.brandTeal}
          colors={[colors.brandTeal]}
        />
      }
      {...props}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: layout.contentWidth,
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.xxs,
    paddingBottom: spacing.xl,
  },
});
