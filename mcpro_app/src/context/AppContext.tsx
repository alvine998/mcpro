import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { hotToast } from '../components/common/HotToast';
import {
  API_BASE_URL,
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
import {
  discardQueueItem,
  setQueueActor,
  setQueuePaused,
  syncQueue,
} from '../services/offlineQueue';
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

const LEGACY_OFFLINE_KEY = '@midland_build_tracker_offline_mode';
const offlineKey = (userId: string) =>
  `mcpro:offline:${API_BASE_URL}:${userId}`;

interface AppContextValue {
  user: UserProfile | null;
  isInitializing: boolean;
  isOfflineMode: boolean;
  isLoading: boolean;
  isSyncing: boolean;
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
  const [isSyncing, setIsSyncing] = useState(false);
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
  const sessionVersion = useRef(0);
  const syncing = useRef<number | null>(null);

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
    sessionVersion.current += 1;
    refreshVersion.current += 1;
    offlineModeRef.current = false;
    setQueueActor(null);
    setQueuePaused(true);
    setUser(null);
    setIsOfflineMode(false);
    setIsSyncing(false);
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

    if (field && offlineModeRef.current && !USE_DUMMY_API) {
      const queue = await buildTrackerService
        .fetchOfflineQueue()
        .catch(() => null);
      if (stillCurrent() && queue?.success) setOfflineQueue(queue.data);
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
            await writeCachedDataset(current.id, key, result.data);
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

  const runSync = useCallback(
    async (manual: boolean, reload = false) => {
      if (
        activeUser.current?.role !== 'field_supervisor' ||
        offlineModeRef.current
      )
        return;
      const version = sessionVersion.current;
      if (syncing.current === version) return;
      const isCurrent = () => sessionVersion.current === version;
      syncing.current = version;
      setIsSyncing(true);
      try {
        const result = USE_DUMMY_API
          ? await buildTrackerService.syncOfflineQueue()
          : await syncQueue({ includeFailed: manual || reload });
        if (!isCurrent()) return;
        setOfflineQueue(result.data);
        const syncedCount = 'syncedCount' in result ? result.syncedCount : 0;
        if ((manual || syncedCount) && result.message) {
          hotToast.fromApiResponse(
            result.toastType,
            'Sinkronisasi offline',
            result.message,
          );
        }
        if (
          !offlineModeRef.current &&
          (reload || manual || syncedCount || USE_DUMMY_API)
        ) {
          await refreshAllData();
        }
      } catch (error) {
        if (isCurrent() && manual)
          hotToast.error('Sinkronisasi offline', apiErrorMessage(error));
      } finally {
        if (syncing.current === version) syncing.current = null;
        if (isCurrent()) setIsSyncing(false);
      }
    },
    [refreshAllData],
  );

  const activateUser = useCallback(
    async (profile: UserProfile, restoring = false) => {
      let offline = false;
      if (profile.role === 'field_supervisor') {
        const key = offlineKey(profile.id);
        const value = await AsyncStorage.getItem(key).catch(() => null);
        offline = value === 'true';
        if (value === null && restoring) {
          const legacy = await AsyncStorage.getItem(LEGACY_OFFLINE_KEY).catch(
            () => null,
          );
          if (legacy !== null) {
            offline = legacy === 'true';
            await AsyncStorage.setItem(key, legacy)
              .then(() => AsyncStorage.removeItem(LEGACY_OFFLINE_KEY))
              .catch(() => {});
          }
        }
      }
      sessionVersion.current += 1;
      activeUser.current = profile;
      offlineModeRef.current = offline;
      setQueueActor(profile.id);
      setQueuePaused(offline);
      setIsOfflineMode(offline);
      setUser(profile);
    },
    [],
  );

  useEffect(() => {
    let mounted = true;
    setSessionExpiredHandler(() => {
      clearUser();
      closeSession(false).catch(() => {});
      hotToast.info('Sesi berakhir', 'Silakan masuk kembali.');
    });
    async function initialize() {
      try {
        const session = USE_DUMMY_API ? null : await restoreSession();
        if (session && mounted) {
          await activateUser(session.user, true);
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
  }, [activateUser, clearUser, refreshAllData]);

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
          await activateUser(profile);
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

  const toggleOfflineMode = async () => {
    const current = activeUser.current;
    if (current?.role !== 'field_supervisor') return;
    const version = sessionVersion.current;
    const next = !offlineModeRef.current;
    offlineModeRef.current = next;
    setQueuePaused(next);
    setIsOfflineMode(next);
    await AsyncStorage.setItem(offlineKey(current.id), String(next)).catch(
      () => {},
    );
    if (sessionVersion.current !== version || offlineModeRef.current !== next)
      return;
    if (next) {
      hotToast.warning(
        'Mode Offline Aktif',
        'Input lapangan disimpan di perangkat sampai disinkronkan.',
      );
      await refreshAllData();
    } else {
      hotToast.success(
        'Mode Online Aktif',
        'Antrean dikirim otomatis saat koneksi tersedia.',
      );
      await runSync(false, true);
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
    const version = sessionVersion.current;
    let queued = false;
    const saved = await perform<unknown>(title, work, result => {
      queued = Boolean(
        result &&
          typeof result === 'object' &&
          'queuedOffline' in result &&
          result.queuedOffline,
      );
    });
    if (sessionVersion.current !== version) return false;
    if (!USE_DUMMY_API) {
      await perform(
        'Antrean sinkronisasi',
        buildTrackerService.fetchOfflineQueue,
        items => {
          if (sessionVersion.current === version) setOfflineQueue(items);
        },
      );
    }
    if (sessionVersion.current !== version) return false;
    if (saved && (USE_DUMMY_API || (!queued && !offlineModeRef.current)))
      await refreshAllData();
    return saved;
  }

  const updateMilestoneProgress: AppContextValue['updateMilestoneProgress'] =
    params =>
      updateField('Progres unit', () =>
        buildTrackerService.updateMilestoneProgress({
          ...params,
          isOfflineMode: offlineModeRef.current,
          unitCode: units.find(unit => unit.id === params.unitId)?.code,
        }),
      );

  const bulkUpdateBlock: AppContextValue['bulkUpdateBlock'] = params =>
    updateField('Progres blok', () =>
      buildTrackerService.bulkUpdateBlockProgress({
        ...params,
        isOfflineMode: offlineModeRef.current,
      }),
    );

  const uploadGeotagPhoto: AppContextValue['uploadGeotagPhoto'] = params =>
    updateField('Foto bergeotag', () =>
      buildTrackerService.uploadGeotagMedia({
        ...params,
        isOfflineMode: offlineModeRef.current,
      }),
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
      async value => {
        if (!actor || activeUser.current?.id !== actor) return;
        setNotifications(value);
        if (!USE_DUMMY_API)
          await writeCachedDataset(actor, 'notifications', value);
      },
    );
  };

  const syncOfflineQueue = async () => {
    if (offlineModeRef.current) {
      hotToast.warning(
        'Mode Offline Aktif',
        'Aktifkan mode online untuk mengirim antrean.',
      );
      return;
    }
    await runSync(true);
  };

  const discardOfflineItem = async (id: string) => {
    const version = sessionVersion.current;
    if (!USE_DUMMY_API)
      await perform(
        'Antrean sinkronisasi',
        () => discardQueueItem(id),
        items => {
          if (sessionVersion.current === version) setOfflineQueue(items);
        },
      );
  };

  const submitDailyReport: AppContextValue['submitDailyReport'] = payload =>
    updateField('Laporan harian', () =>
      buildTrackerService.createDailyReport({
        ...payload,
        isOfflineMode: offlineModeRef.current,
      }),
    );

  const submitDefect: AppContextValue['submitDefect'] = payload =>
    updateField('Temuan lapangan', () =>
      buildTrackerService.createDefect({
        ...payload,
        isOfflineMode: offlineModeRef.current,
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
    await updateField('Status perbaikan', () =>
      buildTrackerService.cycleDefectStatus(
        id,
        status[defect.status],
        defect,
        offlineModeRef.current,
      ),
    );
  };

  const unreadNotificationsCount = notifications.filter(n => !n.read).length;
  const pendingSyncCount = offlineQueue.filter(
    i => i.status !== 'synced',
  ).length;
  const hasQueuedChanges = offlineQueue.some(
    item => item.status === 'queued' || item.status === 'syncing',
  );
  const fieldUserId = user?.role === 'field_supervisor' ? user.id : undefined;

  useEffect(() => {
    if (USE_DUMMY_API || !fieldUserId || isOfflineMode || !hasQueuedChanges)
      return;
    const initialDelay = 5000;
    let delay = initialDelay;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let canceled = false;
    const schedule = (wait: number) => {
      clearTimeout(timer);
      if (
        !canceled &&
        (AppState.currentState === 'active' || AppState.currentState === null)
      ) {
        timer = setTimeout(async () => {
          await runSync(false);
          delay = Math.min(delay * 2, 60000);
          schedule(delay);
        }, wait);
      }
    };
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        delay = initialDelay;
        schedule(0);
      } else {
        clearTimeout(timer);
      }
    });
    schedule(delay);
    return () => {
      canceled = true;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [fieldUserId, hasQueuedChanges, isOfflineMode, runSync]);

  return (
    <AppContext.Provider
      value={{
        user,
        isInitializing,
        isOfflineMode,
        isLoading,
        isSyncing,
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
