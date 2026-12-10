import React, { useState } from 'react';
import { BuyerUnitCard } from '../components/buyerHome/BuyerUnitCard';
import { BuyerVisitModal } from '../components/buyerHome/BuyerVisitModal';
import { BuyerWelcomeBanner } from '../components/buyerHome/BuyerWelcomeBanner';
import { EmptyState } from '../components/common/EmptyState';
import { IconButton } from '../components/common/IconButton';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { SectionHeading } from '../components/common/SectionHeading';
import { useAppContext } from '../context/AppContext';

interface BuyerHomeScreenProps {
  onOpenUnitDetail: (unitId: string) => void;
  onOpenNotifications: () => void;
}

export function BuyerHomeScreen({
  onOpenUnitDetail,
  onOpenNotifications,
}: BuyerHomeScreenProps) {
  const { user, units, isLoading, unreadNotificationsCount, requestSiteVisit } =
    useAppContext();
  const [visitModalVisible, setVisitModalVisible] = useState(false);
  const average = units.length
    ? Math.round(
        units.reduce((sum, unit) => sum + unit.overallProgress, 0) /
          units.length,
      )
    : 0;

  return (
    <>
      <ScreenHeader
        title="Beranda"
        action={
          <IconButton
            icon="bell-outline"
            label={
              unreadNotificationsCount
                ? `Notifikasi, ${unreadNotificationsCount} belum dibaca`
                : 'Notifikasi'
            }
            badgeCount={unreadNotificationsCount}
            onPress={onOpenNotifications}
          />
        }
      />
      <RefreshableScrollView>
        {user && (
          <BuyerWelcomeBanner
            name={user.name}
            unitCount={units.length}
            avgProgress={average}
            marketingWhatsapp={
              units.find(unit => unit.marketingWhatsapp)?.marketingWhatsapp
            }
            onOpenVisitModal={() => setVisitModalVisible(true)}
          />
        )}
        <SectionHeading
          title="Unit saya"
          detail={units.length ? `${units.length} unit` : undefined}
        />
        {units.map(unit => (
          <BuyerUnitCard key={unit.id} unit={unit} onPress={onOpenUnitDetail} />
        ))}
        {!units.length && (
          <EmptyState
            icon="home-city-outline"
            title="Belum ada unit"
            description="Unit yang terdaftar di akun Anda akan tampil di sini."
            loading={isLoading}
          />
        )}
      </RefreshableScrollView>
      <BuyerVisitModal
        visible={visitModalVisible}
        units={units}
        onClose={() => setVisitModalVisible(false)}
        onSubmit={requestSiteVisit}
      />
    </>
  );
}
