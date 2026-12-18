import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppTabBar, TabBarItem } from '../components/common/AppTabBar';
import { useAppContext } from '../context/AppContext';
import { AuthScreen } from '../screens/AuthScreen';
import { BuyerDocumentsScreen } from '../screens/BuyerDocumentsScreen';
import { BuyerGalleryScreen } from '../screens/BuyerGalleryScreen';
import { BuyerHomeScreen } from '../screens/BuyerHomeScreen';
import { BuyerProfileScreen } from '../screens/BuyerProfileScreen';
import { BuyerTicketsScreen } from '../screens/BuyerTicketsScreen';
import { FieldCameraScreen } from '../screens/FieldCameraScreen';
import { FieldDailyReportScreen } from '../screens/FieldDailyReportScreen';
import { FieldDefectsScreen } from '../screens/FieldDefectsScreen';
import { FieldSyncScreen } from '../screens/FieldSyncScreen';
import { FieldUnitsScreen } from '../screens/FieldUnitsScreen';
import { FieldUnitUpdateScreen } from '../screens/FieldUnitUpdateScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { SplashScreen } from '../screens/SplashScreen';
import { UnitDetailScreen } from '../screens/UnitDetailScreen';
import { colors } from '../theme/tokens';
import { UserRole } from '../types/models';
import { BuyerTabName, DetailRoute, FieldTabName } from '../types/navigation';

const buyerTabs: TabBarItem<BuyerTabName>[] = [
  {
    key: 'BuyerHome',
    label: 'Beranda',
    icon: 'home-outline',
    activeIcon: 'home',
  },
  {
    key: 'BuyerGallery',
    label: 'Dokumentasi Proyek',
    icon: 'image-multiple-outline',
    activeIcon: 'image-multiple',
  },
  {
    key: 'BuyerDocuments',
    label: 'Dokumen',
    icon: 'file-document-outline',
    activeIcon: 'file-document',
  },
  {
    key: 'BuyerTickets',
    label: 'Bantuan',
    icon: 'ticket-confirmation-outline',
    activeIcon: 'ticket-confirmation',
  },
  {
    key: 'BuyerProfile',
    label: 'Profil',
    icon: 'account-circle-outline',
    activeIcon: 'account-circle',
  },
];

const fieldTabs: TabBarItem<FieldTabName>[] = [
  {
    key: 'FieldUnits',
    label: 'Unit',
    icon: 'clipboard-list-outline',
    activeIcon: 'clipboard-list',
  },
  {
    key: 'FieldCamera',
    label: 'Kamera',
    icon: 'camera-outline',
    activeIcon: 'camera',
  },
  {
    key: 'FieldDailyReport',
    label: 'Laporan',
    icon: 'notebook-outline',
    activeIcon: 'notebook',
  },
  {
    key: 'FieldDefects',
    label: 'Defect',
    icon: 'alert-circle-outline',
    activeIcon: 'alert-circle',
  },
  {
    key: 'FieldSync',
    label: 'Sinkron',
    icon: 'cloud-sync-outline',
    activeIcon: 'cloud-sync',
  },
];

export function AppNavigator() {
  const { user, isInitializing } = useAppContext();
  const [showSplash, setShowSplash] = useState(true);
  const finishSplash = useCallback(() => setShowSplash(false), []);

  if (user) {
    return <Workspace key={`${user.role}:${user.id}`} role={user.role} />;
  }

  return (
    <View style={styles.main}>
      <View
        style={styles.main}
        pointerEvents={showSplash || isInitializing ? 'none' : 'auto'}
        accessibilityElementsHidden={showSplash}
        importantForAccessibility={showSplash ? 'no-hide-descendants' : 'auto'}
      >
        <AuthScreen />
      </View>
      {showSplash && (
        <SplashScreen isReady={!isInitializing} onFinish={finishSplash} />
      )}
    </View>
  );
}

function Workspace({ role }: { role: UserRole }) {
  const { pendingSyncCount, logout } = useAppContext();
  const [buyerTab, setBuyerTab] = useState<BuyerTabName>('BuyerHome');
  const [fieldTab, setFieldTab] = useState<FieldTabName>('FieldUnits');
  const [detail, setDetail] = useState<DetailRoute | null>(null);

  useEffect(() => {
    if (!detail) return;

    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        setDetail(null);
        return true;
      },
    );

    return () => subscription.remove();
  }, [detail]);

  const closeDetail = () => setDetail(null);
  const confirmLogout = () => {
    Alert.alert(
      'Keluar dari akun?',
      'Anda perlu masuk kembali untuk melanjutkan.',
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Keluar', style: 'destructive', onPress: logout },
      ],
    );
  };

  const buyerScreens = {
    BuyerHome: (
      <BuyerHomeScreen
        onOpenUnitDetail={unitId => setDetail({ name: 'UnitDetail', unitId })}
        onOpenNotifications={() => setDetail({ name: 'Notifications' })}
      />
    ),
    BuyerGallery: <BuyerGalleryScreen />,
    BuyerDocuments: <BuyerDocumentsScreen />,
    BuyerTickets: <BuyerTicketsScreen />,
    BuyerProfile: <BuyerProfileScreen onLogout={confirmLogout} />,
  };

  const fieldScreens = {
    FieldUnits: (
      <FieldUnitsScreen
        onOpenUnitUpdate={unitId =>
          setDetail({ name: 'FieldUnitUpdate', unitId })
        }
        onOpenSync={() => setFieldTab('FieldSync')}
        onLogout={confirmLogout}
      />
    ),
    FieldCamera: <FieldCameraScreen />,
    FieldDailyReport: <FieldDailyReportScreen />,
    FieldDefects: <FieldDefectsScreen />,
    FieldSync: <FieldSyncScreen />,
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'android' ? 'padding' : undefined}
      style={styles.workspace}
    >
      <SafeAreaView
        style={styles.main}
        edges={detail ? ['left', 'right', 'bottom'] : ['left', 'right']}
      >
        <View style={[styles.main, detail && styles.hidden]}>
          <View style={styles.main}>
            {role === 'buyer' ? buyerScreens[buyerTab] : fieldScreens[fieldTab]}
          </View>
          {role === 'buyer' ? (
            <AppTabBar
              items={buyerTabs}
              activeKey={buyerTab}
              onSelect={setBuyerTab}
            />
          ) : (
            <AppTabBar
              items={fieldTabs.map(tab =>
                tab.key === 'FieldSync'
                  ? { ...tab, badgeCount: pendingSyncCount }
                  : tab,
              )}
              activeKey={fieldTab}
              onSelect={setFieldTab}
            />
          )}
        </View>

        {detail?.name === 'UnitDetail' && (
          <UnitDetailScreen unitId={detail.unitId} onBack={closeDetail} />
        )}
        {detail?.name === 'Notifications' && (
          <NotificationsScreen onBack={closeDetail} />
        )}
        {detail?.name === 'FieldUnitUpdate' && (
          <FieldUnitUpdateScreen unitId={detail.unitId} onBack={closeDetail} />
        )}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  workspace: {
    flex: 1,
    backgroundColor: colors.canvasPrimary,
  },
  main: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
});
