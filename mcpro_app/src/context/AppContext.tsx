import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { hotToast } from '../components/common/HotToast';
import {
  apiErrorMessage,
  setSessionExpiredHandler,
  USE_DUMMY_API,
} from '../services/apiClient';
import { buildTrackerService } from '../services/buildTrackerService';
import {
  closeSession,
  restoreSession,
  saveSessionProfile,
} from '../services/mobileSession';
import {
  CachedDatasets,
  CacheKey,
  clearUserCache,
  hydrateUserCache,
  writeCachedDataset,
} from '../services/offlineCache';
import { discardQueueItem, setQueueActor } from '../services/offlineQueue';
import {
  ApiResponse,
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
  refreshAllData: () => Promise<void>;
  updateProfile: (profile: UserProfile) => Promise<void>;
  updateMilestoneProgress: (params: {
    unitId: string;
    milestoneId: string;
    subItemIdsCompleted: string[];
    attachmentIds?: string[];
    progressPercent: number;
    notes: string;
    updateDate: string;
  }) => Promise<boolean>;
  bulkUpdateBlock: (params: {
    blockName: string;
    projectId?: string;
    clusterId?: string;
    timezone?: string;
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
    fileName?: string;
    fileType?: string;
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
  discardOfflineItem: (id: string) => Promise<void>;
  submitDailyReport: (payload: {
    reportDate: string;
    projectName: string;
    clusterName: string;
    projectId?: string;
    clusterId?: string;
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

  const activeUser = useRef<UserProfile | null>(null);
  const offlineModeRef = useRef(false);
  const refreshVersion = useRef(0);
  const syncing = useRef(false);

  const applyCachedSnapshot = useCallback(
    (snapshot: Partial<CachedDatasets>) => {
      if (snapshot.units) setUnits(snapshot.units);
      if (snapshot.media) setMedia(snapshot.media);
      if (snapshot.notifications) setNotifications(snapshot.notifications);
      if (snapshot.dailyReports) setDailyReports(snapshot.dailyReports);
      if (snapshot.defects) setDefects(snapshot.defects);
      if (snapshot.documents) setDocuments(snapshot.documents);
      if (snapshot.payments) setPayments(snapshot.payments);
      if (snapshot.tickets) setTickets(snapshot.tickets);
      if (snapshot.visits) setVisits(snapshot.visits);
    },
    [],
  );

  const clearUser = useCallback(() => {
    activeUser.current = null;
    refreshVersion.current += 1;
    setQueueActor(null);
    setUser(null);
    setIsLoading(false);
    setUnits([]);
    setMedia([]);
    setDocuments([]);
    setPayments([]);
    setTickets([]);
    setVisits([]);
    setNotifications([]);
    setOfflineQueue([]);
    setDailyReports([]);
    setDefects([]);
  }, []);

  const refreshAllData = useCallback(async () => {
    const current = activeUser.current;
    if (!current) return;
    const attempt = ++refreshVersion.current;
    const stillCurrent = () => refreshVersion.current === attempt;
    const field = current.role === 'field_supervisor';
    setIsLoading(true);

    let cached: Partial<CachedDatasets> = {};
    if (!USE_DUMMY_API) {
      cached = await hydrateUserCache(current.id, current.role);
      if (!stillCurrent()) return;
      applyCachedSnapshot(cached);
    }

    if (offlineModeRef.current && !USE_DUMMY_API) {
      if (field) {
        const queue = await buildTrackerService
          .fetchOfflineQueue()
          .catch(() => null);
        if (stillCurrent() && queue?.success) setOfflineQueue(queue.data);
      }
      if (stillCurrent()) setIsLoading(false);
      return;
    }

    let recoveredFromCache = false;
    let unrecoveredFailure: unknown = null;

    const readCached = async <K extends CacheKey>(
      key: K,
      load: () => Promise<ApiResponse<CachedDatasets[K]>>,
      apply: (data: CachedDatasets[K]) => void,
    ) => {
      try {
        const result = await load();
        if (stillCurrent() && result.success) {
          apply(result.data);
          if (!USE_DUMMY_API) {
            writeCachedDataset(current.id, key, result.data);
          }
        }
      } catch (error) {
        if (!USE_DUMMY_API && cached[key] !== undefined) {
          recoveredFromCache = true;
          return;
        }
        if (unrecoveredFailure === null) unrecoveredFailure = error;
      }
    };

    const readLocal = async <T,>(
      load: () => Promise<ApiResponse<T>>,
      apply: (data: T) => void,
    ) => {
      try {
        const result = await load();
        if (stillCurrent() && result.success) apply(result.data);
      } catch (error) {
        if (unrecoveredFailure === null) unrecoveredFailure = error;
      }
    };

    await Promise.all([
      readCached('media', buildTrackerService.fetchMedia, setMedia),
      readCached(
        'notifications',
        buildTrackerService.fetchNotifications,
        setNotifications,
      ),
      readCached(
        'units',
        () => buildTrackerService.fetchUnits(current.role),
        setUnits,
      ),
      ...(field
        ? [
            readLocal(buildTrackerService.fetchOfflineQueue, setOfflineQueue),
            readCached(
              'dailyReports',
              buildTrackerService.fetchDailyReports,
              setDailyReports,
            ),
            readCached('defects', buildTrackerService.fetchDefects, setDefects),
          ]
        : [
            readCached(
              'documents',
              buildTrackerService.fetchDocuments,
              setDocuments,
            ),
            readCached(
              'payments',
              buildTrackerService.fetchPayments,
              setPayments,
            ),
            readCached('tickets', buildTrackerService.fetchTickets, setTickets),
            readCached('visits', buildTrackerService.fetchVisits, setVisits),
          ]),
    ]);

    if (!stillCurrent()) return;
    if (unrecoveredFailure !== null) {
      hotToast.error(
        'Sebagian data gagal dimuat',
        apiErrorMessage(unrecoveredFailure),
      );
    } else if (recoveredFromCache) {
      hotToast.info(
        'Mode offline',
        'Menampilkan data tersimpan dari perangkat.',
      );
    }
    setIsLoading(false);
  }, [applyCachedSnapshot]);

  useEffect(() => {
    let mounted = true;
    setSessionExpiredHandler(() => {
      clearUser();
      closeSession(false).catch(() => {});
      hotToast.info('Sesi berakhir', 'Silakan masuk kembali.');
    });
    async function initialize() {
      try {
        const offline = await AsyncStorage.getItem(STORAGE_OFFLINE_KEY);
        if (offline === 'true' && mounted) {
          offlineModeRef.current = true;
          setIsOfflineMode(true);
        }
      } catch {
        // The app can still start with online mode.
      }
      try {
        const session = USE_DUMMY_API ? null : await restoreSession();
        if (session && mounted) {
          activeUser.current = session.user;
          setQueueActor(session.user.id);
          setUser(session.user);
          refreshAllData();
        }
      } catch {
        // Sign-in remains available if the saved session cannot be restored.
      } finally {
        if (mounted) setIsInitializing(false);
      }
    }
    initialize();
    return () => {
      mounted = false;
      setSessionExpiredHandler();
    };
  }, [clearUser, refreshAllData]);

  const perform = async <T,>(
    title: string,
    work: () => Promise<ApiResponse<T>>,
    after?: (data: T) => void | Promise<void>,
  ): Promise<boolean> => {
    try {
      const result = await work();
      if (result.message)
        hotToast.fromApiResponse(result.toastType, title, result.message);
      if (result.success) await after?.(result.data);
      return result.success;
    } catch (error) {
      hotToast.error(title, apiErrorMessage(error));
      return false;
    }
  };

  const requestOtp = (email: string) =>
    perform<unknown>('Kode OTP', () => buildTrackerService.requestOtp(email));

  const loginWithOtp = async (email: string, otp: string, role: UserRole) => {
    setIsLoading(true);
    try {
      return await perform(
        'Masuk',
        () => buildTrackerService.verifyOtpLogin(email, otp, role),
        async ({ user: profile }) => {
          activeUser.current = profile;
          setUser(profile);
          await refreshAllData();
        },
      );
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    const previousUserId = activeUser.current?.id;
    clearUser();
    if (!USE_DUMMY_API) {
      setIsInitializing(true);
      try {
        if (previousUserId) await clearUserCache(previousUserId);
        await closeSession(true);
      } catch (error) {
        hotToast.info('Keluar perangkat', apiErrorMessage(error));
      } finally {
        setIsInitializing(false);
      }
    }
  };

  const switchRoleDemo = async (role: UserRole) => {
    if (!USE_DUMMY_API) return;
    clearUser();
    await loginWithOtp('', '123456', role);
  };

  const toggleOfflineMode = async () => {
    const next = !isOfflineMode;
    offlineModeRef.current = next;
    setIsOfflineMode(next);
    await AsyncStorage.setItem(STORAGE_OFFLINE_KEY, String(next)).catch(
      () => {},
    );
    if (next) {
      hotToast.warning(
        'Mode Offline Aktif',
        'Input lapangan disimpan di perangkat sampai disinkronkan.',
      );
    } else {
      hotToast.success(
        'Mode Online Aktif',
        'Buka Sinkronisasi untuk mengirim antrean.',
      );
    }
  };

  const updateProfile = async (profile: UserProfile) => {
    await perform(
      'Profil akun',
      () => buildTrackerService.updateProfile(profile),
      updated => {
        if (activeUser.current?.id !== updated.id) return;
        activeUser.current = updated;
        setUser(updated);
        if (!USE_DUMMY_API) saveSessionProfile(updated).catch(() => {});
      },
    );
  };

  async function updateField(
    title: string,
    work: () => Promise<ApiResponse<unknown>>,
  ) {
    const current = activeUser.current;
    const saved = await perform<unknown>(title, work);
    if (activeUser.current?.id !== current?.id) return false;
    if (!USE_DUMMY_API) {
      await perform(
        'Antrean sinkronisasi',
        buildTrackerService.fetchOfflineQueue,
        setOfflineQueue,
      );
    }
    if (saved && !isOfflineMode) await refreshAllData();
    if (saved && isOfflineMode && USE_DUMMY_API) await refreshAllData();
    return saved;
  }

  const updateMilestoneProgress: AppContextValue['updateMilestoneProgress'] =
    params =>
      updateField('Progres unit', () =>
        buildTrackerService.updateMilestoneProgress({
          ...params,
          isOfflineMode,
          unitCode: units.find(unit => unit.id === params.unitId)?.code,
        }),
      );

  const bulkUpdateBlock: AppContextValue['bulkUpdateBlock'] = params =>
    updateField('Progres blok', () =>
      buildTrackerService.bulkUpdateBlockProgress({ ...params, isOfflineMode }),
    );

  const uploadGeotagPhoto: AppContextValue['uploadGeotagPhoto'] = params =>
    updateField('Foto bergeotag', () =>
      buildTrackerService.uploadGeotagMedia({ ...params, isOfflineMode }),
    );

  const createTicket: AppContextValue['createTicket'] = payload =>
    perform(
      'Tiket komplain',
      () => buildTrackerService.createTicket(payload),
      refreshAllData,
    );

  const requestSiteVisit: AppContextValue['requestSiteVisit'] = payload =>
    perform(
      'Jadwal kunjungan',
      () => buildTrackerService.requestSiteVisit(payload),
      refreshAllData,
    );

  const signHandover: AppContextValue['signHandover'] = params =>
    perform(
      'Serah terima digital',
      () => buildTrackerService.signDigitalHandover(params),
      refreshAllData,
    );

  const markAllNotificationsRead = async () => {
    const actor = activeUser.current?.id;
    await perform(
      'Notifikasi',
      () => buildTrackerService.markAllNotificationsRead(),
      value => {
        if (activeUser.current?.id === actor) setNotifications(value);
      },
    );
  };

  const syncOfflineQueue = async () => {
    if (isOfflineMode) {
      hotToast.warning(
        'Mode Offline Aktif',
        'Aktifkan mode online untuk mengirim antrean.',
      );
      return;
    }
    if (syncing.current) return;
    syncing.current = true;
    try {
      await perform(
        'Sinkronisasi offline',
        () => buildTrackerService.syncOfflineQueue(),
        refreshAllData,
      );
    } finally {
      syncing.current = false;
    }
  };

  const discardOfflineItem = async (id: string) => {
    if (!USE_DUMMY_API)
      await perform(
        'Antrean sinkronisasi',
        () => discardQueueItem(id),
        setOfflineQueue,
      );
  };

  const submitDailyReport: AppContextValue['submitDailyReport'] = payload =>
    updateField('Laporan harian', () =>
      buildTrackerService.createDailyReport({ ...payload, isOfflineMode }),
    );

  const submitDefect: AppContextValue['submitDefect'] = payload =>
    updateField('Temuan lapangan', () =>
      buildTrackerService.createDefect({
        ...payload,
        isOfflineMode,
        timezone: units.find(unit => unit.id === payload.unitId)?.timezone,
      }),
    );

  const cycleDefectStatus = async (id: string) => {
    const defect = defects.find(item => item.id === id);
    if (!defect || (!USE_DUMMY_API && defect.status === 'verified')) return;
    const status = {
      open: 'fixing',
      fixing: 'verified',
      verified: 'open',
    } as const;
    await perform(
      'Status perbaikan',
      () => buildTrackerService.cycleDefectStatus(id, status[defect.status]),
      refreshAllData,
    );
  };

  const unreadNotificationsCount = notifications.filter(n => !n.read).length;
  const pendingSyncCount = offlineQueue.filter(
    i => i.status === 'queued' || i.status === 'failed',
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
        discardOfflineItem,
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
