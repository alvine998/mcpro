import React from 'react';
import { EmptyState } from '../components/common/EmptyState';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { SectionHeading } from '../components/common/SectionHeading';
import { DailyReportForm } from '../components/fieldDailyReport/DailyReportForm';
import { DailyReportHistoryCard } from '../components/fieldDailyReport/DailyReportHistoryCard';
import { useAppContext } from '../context/AppContext';

export function FieldDailyReportScreen() {
  const { dailyReports, units, isLoading, isOfflineMode, submitDailyReport } =
    useAppContext();
  const reports = [...dailyReports].sort((a, b) =>
    b.reportDate.localeCompare(a.reportDate),
  );

  return (
    <>
      <ScreenHeader
        title="Laporan harian"
        subtitle="Catat kegiatan dan kendala di lokasi proyek"
      />
      <RefreshableScrollView>
        <DailyReportForm
          units={units}
          isOfflineMode={isOfflineMode}
          onSubmit={submitDailyReport}
        />
        <SectionHeading
          title="Riwayat laporan"
          detail={`${reports.length} laporan`}
        />
        {reports.map(report => (
          <DailyReportHistoryCard key={report.id} report={report} />
        ))}
        {!reports.length && (
          <EmptyState
            icon="notebook-outline"
            title="Belum ada laporan"
            description="Laporan yang disimpan akan tampil di sini."
            loading={isLoading}
          />
        )}
      </RefreshableScrollView>
    </>
  );
}
