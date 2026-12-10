import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { hotToast } from '../components/common/HotToast';
import { USE_DUMMY_API } from '../services/apiClient';
import { buildTrackerService } from '../services/buildTrackerService';
import {
  AppNotification,
  ComplaintTicket,
  DailyFieldReport,
  DefectItem,
  GeoCoordinate,
  OfflineSyncItem,
  PaymentTermin,
  ProgressMedia,
  PropertyUnit,
  SiteVisitRequest,
  UnitDocument,
  UserProfile,
  UserRole,
} from '../types/models';

const STORAGE_OFFLINE_KEY = '@midland_build_tracker_offline_mode';

interface AppContextValue {
  user: UserProfile | null;
  isInitializing: boolean;
  isOfflineMode: boolean;
  isLoading: boolean;
  units: PropertyUnit[];
  media: ProgressMedia[];
  documents: UnitDocument[];
  payments: PaymentTermin[];
  tickets: ComplaintTicket[];
  visits: SiteVisitRequest[];
  notifications: AppNotification[];
  offlineQueue: OfflineSyncItem[];
  dailyReports: DailyFieldReport[];
  defects: DefectItem[];
  unreadNotificationsCount: number;
  pendingSyncCount: number;
  requestOtp: (email: string) => Promise<boolean>;
  loginWithOtp: (
    email: string,
    otp: string,
    role: UserRole,
  ) => Promise<boolean>;
  logout: () => void;
  switchRoleDemo: (role: UserRole) => Promise<void>;
  toggleOfflineMode: () => Promise<void>;
  refreshAllData: (roleOverride?: UserRole) => Promise<void>;
  updateProfile: (profile: UserProfile) => Promise<void>;
  updateMilestoneProgress: (params: {
    unitId: string;
    milestoneId: string;
    subItemIdsCompleted: string[];
    progressPercent: number;
    notes: string;
    updateDate: string;
  }) => Promise<boolean>;
  bulkUpdateBlock: (params: {
    blockName: string;
    stageOrder: number;
    progressPercent: number;
    notes: string;
  }) => Promise<boolean>;
  uploadGeotagPhoto: (params: {
    unitId: string;
    unitCode: string;
    milestoneId: string;
    milestoneName: string;
    caption: string;
    takenAt: string;
    coordinate: GeoCoordinate;
    imageUrl: string;
  }) => Promise<boolean>;
  createTicket: (payload: {
    unitId: string;
    unitCode: string;
    category: ComplaintTicket['category'];
    title: string;
    description: string;
    targetDate: string;
    priority: ComplaintTicket['priority'];
  }) => Promise<boolean>;
  requestSiteVisit: (payload: {
    unitId: string;
    unitCode: string;
    visitDate: string;
    timeSlot: SiteVisitRequest['timeSlot'];
    visitorCount: number;
    notes: string;
  }) => Promise<boolean>;
  signHandover: (params: {
    unitId: string;
    signerName: string;
    handoverDate: string;
    notes: string;
  }) => Promise<boolean>;
  markAllNotificationsRead: () => Promise<void>;
  syncOfflineQueue: () => Promise<void>;
  submitDailyReport: (payload: {
    reportDate: string;
    projectName: string;
    clusterName: string;
    weather: DailyFieldReport['weather'];
    workerCount: number;
    activeUnitsCount: number;
    obstacles: string;
    notes: string;
  }) => Promise<boolean>;
  submitDefect: (payload: {
    unitId: string;
    unitCode: string;
    area: string;
    description: string;
    severity: DefectItem['severity'];
    targetFixDate: string;
    coordinate: GeoCoordinate;
  }) => Promise<boolean>;
  cycleDefectStatus: (defectId: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [units, setUnits] = useState<PropertyUnit[]>([]);
  const [media, setMedia] = useState<ProgressMedia[]>([]);
  const [documents, setDocuments] = useState<UnitDocument[]>([]);
  const [payments, setPayments] = useState<PaymentTermin[]>([]);
  const [tickets, setTickets] = useState<ComplaintTicket[]>([]);
  const [visits, setVisits] = useState<SiteVisitRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineSyncItem[]>([]);
  const [dailyReports, setDailyReports] = useState<DailyFieldReport[]>([]);
  const [defects, setDefects] = useState<DefectItem[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_OFFLINE_KEY)
      .then(val => {
        if (val === 'true') setIsOfflineMode(true);
      })
      .catch(() => {})
      .finally(() => setIsInitializing(false));
  }, []);

  const refreshAllData = useCallback(
    async (roleOverride?: UserRole) => {
      const activeRole = roleOverride ?? user?.role ?? 'buyer';
      setIsLoading(true);
      try {
        const [
          unitsRes,
          mediaRes,
          docsRes,
          payRes,
          ticketsRes,
          visitsRes,
          notifRes,
          queueRes,
          reportsRes,
          defectsRes,
        ] = await Promise.all([
          buildTrackerService.fetchUnits(activeRole),
          buildTrackerService.fetchMedia(),
          buildTrackerService.fetchDocuments(),
          buildTrackerService.fetchPayments(),
          buildTrackerService.fetchTickets(),
          buildTrackerService.fetchVisits(),
          buildTrackerService.fetchNotifications(),
          buildTrackerService.fetchOfflineQueue(),
          buildTrackerService.fetchDailyReports(),
          buildTrackerService.fetchDefects(),
        ]);

        setUnits(unitsRes.data);
        setMedia(mediaRes.data);
        setDocuments(docsRes.data);
        setPayments(payRes.data);
        setTickets(ticketsRes.data);
        setVisits(visitsRes.data);
        setNotifications(notifRes.data);
        setOfflineQueue(queueRes.data);
        setDailyReports(reportsRes.data);
        setDefects(defectsRes.data);
      } catch {
        hotToast.error(
          'Gagal Memuat Data',
          'Periksa koneksi atau coba beberapa saat lagi.',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [user?.role],
  );

  const requestOtp = async (email: string): Promise<boolean> => {
    const res = await buildTrackerService.requestOtp(email);
    hotToast.fromApiResponse(
      res.toastType,
      res.success ? 'OTP Terkirim' : 'Gagal Kirim OTP',
      res.message,
    );
    return res.success;
  };

  const loginWithOtp = async (
    email: string,
    otp: string,
    role: UserRole,
  ): Promise<boolean> => {
    setIsLoading(true);
    try {
      const res = await buildTrackerService.verifyOtpLogin(email, otp, role);
      hotToast.fromApiResponse(
        res.toastType,
        res.success ? 'Login Berhasil' : 'Verifikasi Gagal',
        res.message,
      );
      if (res.success) {
        setUser(res.data.user);
        await refreshAllData(role);
      }
      return res.success;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    setUnits([]);
    setUser(null);
    hotToast.info('Keluar Perangkat', 'Sesi Anda telah diakhiri dengan aman.');
  };

  const switchRoleDemo = async (role: UserRole) => {
    if (!USE_DUMMY_API) return;

    const res = await buildTrackerService.verifyOtpLogin('', '123456', role);
    if (res.success) {
      setUnits([]);
      setUser(res.data.user);
      await refreshAllData(role);
      hotToast.info(
        'Mode Peran Diganti',
        `Aktif sebagai ${res.data.user.roleLabel}.`,
      );
    }
  };

  const toggleOfflineMode = async () => {
    const next = !isOfflineMode;
    setIsOfflineMode(next);
    await AsyncStorage.setItem(STORAGE_OFFLINE_KEY, String(next)).catch(
      () => {},
    );
    if (next) {
      hotToast.warning(
        'Mode Offline Aktif',
        'Semua input progres & foto akan disimpan lokal dan tersinkron otomatis saat online.',
      );
    } else {
      hotToast.success(
        'Koneksi Online Pulih',
        'Anda dapat menyinkronkan antrian data lapangan sekarang.',
      );
    }
  };

  const updateProfile = async (profile: UserProfile) => {
    const res = await buildTrackerService.updateProfile(profile);
    if (res.success) {
      setUser(res.data);
    }
    hotToast.fromApiResponse(res.toastType, 'Profil Akun', res.message);
  };

  const updateMilestoneProgress: AppContextValue['updateMilestoneProgress'] =
    async params => {
      const res = await buildTrackerService.updateMilestoneProgress({
        ...params,
        isOfflineMode,
      });
      hotToast.fromApiResponse(
        res.toastType,
        res.data.queuedOffline ? 'Tersimpan Offline' : 'Progres Diperbarui',
        res.message,
      );
      if (res.success) {
        await refreshAllData('field_supervisor');
      }
      return res.success;
    };

  const bulkUpdateBlock: AppContextValue['bulkUpdateBlock'] = async params => {
    const res = await buildTrackerService.bulkUpdateBlockProgress({
      ...params,
      isOfflineMode,
    });
    hotToast.fromApiResponse(res.toastType, 'Update Massal Blok', res.message);
    if (res.success) {
      await refreshAllData('field_supervisor');
    }
    return res.success;
  };

  const uploadGeotagPhoto: AppContextValue['uploadGeotagPhoto'] =
    async params => {
      const res = await buildTrackerService.uploadGeotagMedia({
        ...params,
        isOfflineMode,
      });
      hotToast.fromApiResponse(
        res.toastType,
        isOfflineMode
          ? 'Foto Masuk Antrian Offline'
          : 'Foto Bergeotag Tersimpan',
        res.message,
      );
      if (res.success) {
        await refreshAllData('field_supervisor');
      }
      return res.success;
    };

  const createTicket: AppContextValue['createTicket'] = async payload => {
    const res = await buildTrackerService.createTicket(payload);
    hotToast.fromApiResponse(res.toastType, 'Tiket Komplain', res.message);
    if (res.success) {
      await refreshAllData();
    }
    return res.success;
  };

  const requestSiteVisit: AppContextValue['requestSiteVisit'] =
    async payload => {
      const res = await buildTrackerService.requestSiteVisit(payload);
      hotToast.fromApiResponse(res.toastType, 'Jadwal Kunjungan', res.message);
      if (res.success) {
        await refreshAllData();
      }
      return res.success;
    };

  const signHandover: AppContextValue['signHandover'] = async params => {
    const res = await buildTrackerService.signDigitalHandover(params);
    hotToast.fromApiResponse(
      res.toastType,
      'Serah Terima Digital',
      res.message,
    );
    if (res.success) {
      await refreshAllData();
    }
    return res.success;
  };

  const markAllNotificationsRead = async () => {
    const res = await buildTrackerService.markAllNotificationsRead();
    setNotifications(res.data);
    hotToast.fromApiResponse(res.toastType, 'Notifikasi', res.message);
  };

  const syncOfflineQueue = async () => {
    if (isOfflineMode) {
      hotToast.warning(
        'Sedang Mode Offline',
        'Nonaktifkan simulasi mode offline terlebih dahulu untuk menyinkronkan ke server.',
      );
      return;
    }
    const res = await buildTrackerService.syncOfflineQueue();
    setOfflineQueue(res.data);
    hotToast.fromApiResponse(
      res.toastType,
      'Sinkronisasi Offline',
      res.message,
    );
  };

  const submitDailyReport: AppContextValue['submitDailyReport'] =
    async payload => {
      const res = await buildTrackerService.createDailyReport({
        ...payload,
        isOfflineMode,
      });
      hotToast.fromApiResponse(res.toastType, 'Laporan Harian', res.message);
      if (res.success) {
        await refreshAllData('field_supervisor');
      }
      return res.success;
    };

  const submitDefect: AppContextValue['submitDefect'] = async payload => {
    const res = await buildTrackerService.createDefect({
      ...payload,
      isOfflineMode,
    });
    hotToast.fromApiResponse(res.toastType, 'Snagging / Defect', res.message);
    if (res.success) {
      await refreshAllData('field_supervisor');
    }
    return res.success;
  };

  const cycleDefectStatus = async (defectId: string) => {
    const res = await buildTrackerService.cycleDefectStatus(defectId);
    hotToast.fromApiResponse(res.toastType, 'Status Perbaikan', res.message);
    if (res.success) {
      await refreshAllData('field_supervisor');
    }
  };

  const unreadNotificationsCount = notifications.filter(n => !n.read).length;
  const pendingSyncCount = offlineQueue.filter(
    i => i.status === 'queued',
  ).length;

  return (
    <AppContext.Provider
      value={{
        user,
        isInitializing,
        isOfflineMode,
        isLoading,
        units,
        media,
        documents,
        payments,
        tickets,
        visits,
        notifications,
        offlineQueue,
        dailyReports,
        defects,
        unreadNotificationsCount,
        pendingSyncCount,
        requestOtp,
        loginWithOtp,
        logout,
        switchRoleDemo,
        toggleOfflineMode,
        refreshAllData,
        updateProfile,
        updateMilestoneProgress,
        bulkUpdateBlock,
        uploadGeotagPhoto,
        createTicket,
        requestSiteVisit,
        signHandover,
        markAllNotificationsRead,
        syncOfflineQueue,
        submitDailyReport,
        submitDefect,
        cycleDefectStatus,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useAppContext = (): AppContextValue => {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider');
  }
  return ctx;
};
