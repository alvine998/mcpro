import { AxiosResponse } from 'axios';
import {
  INITIAL_DAILY_REPORTS,
  INITIAL_DEFECTS,
  INITIAL_DOCUMENTS,
  INITIAL_MEDIA,
  INITIAL_NOTIFICATIONS,
  INITIAL_OFFLINE_QUEUE,
  INITIAL_PAYMENTS,
  INITIAL_TICKETS,
  INITIAL_UNITS,
  INITIAL_VISITS,
  MOCK_USERS,
} from '../data/mockData';
import {
  ApiResponse,
  AppNotification,
  ComplaintTicket,
  DailyFieldReport,
  DefectItem,
  GeoCoordinate,
  MilestoneStage,
  MilestoneStatus,
  OfflineSyncItem,
  PaymentTermin,
  ProgressMedia,
  PropertyUnit,
  SiteVisitRequest,
  UnitDocument,
  UserProfile,
  UserRole,
} from '../types/models';
import { getCurrentTimeWib, getTodayIso } from '../utils/formatters';
import { apiClient, setApiAuthToken, USE_DUMMY_API } from './apiClient';

const delay = (ms = 320) =>
  new Promise<void>(resolve => {
    setTimeout(() => resolve(), ms);
  });

const wrapDummy = async <T>(
  data: T,
  message: string,
  toastType: ApiResponse<T>['toastType'] = 'success',
  success = true,
): Promise<ApiResponse<T>> => {
  await delay(280);
  return {
    success,
    message,
    toastType,
    data,
    timestamp: new Date().toISOString(),
  };
};

// In-memory store initialized with dummy data so all CRUD & workflow actions work smoothly
let unitsStore: PropertyUnit[] = JSON.parse(JSON.stringify(INITIAL_UNITS));
let mediaStore: ProgressMedia[] = JSON.parse(JSON.stringify(INITIAL_MEDIA));
let documentsStore: UnitDocument[] = JSON.parse(JSON.stringify(INITIAL_DOCUMENTS));
let paymentsStore: PaymentTermin[] = JSON.parse(JSON.stringify(INITIAL_PAYMENTS));
let ticketsStore: ComplaintTicket[] = JSON.parse(JSON.stringify(INITIAL_TICKETS));
let visitsStore: SiteVisitRequest[] = JSON.parse(JSON.stringify(INITIAL_VISITS));
let notificationsStore: AppNotification[] = JSON.parse(
  JSON.stringify(INITIAL_NOTIFICATIONS),
);
let offlineQueueStore: OfflineSyncItem[] = JSON.parse(
  JSON.stringify(INITIAL_OFFLINE_QUEUE),
);
let dailyReportsStore: DailyFieldReport[] = JSON.parse(
  JSON.stringify(INITIAL_DAILY_REPORTS),
);
let defectsStore: DefectItem[] = JSON.parse(JSON.stringify(INITIAL_DEFECTS));

const recalculateUnitProgress = (unit: PropertyUnit): PropertyUnit => {
  const weighted = unit.milestones.reduce(
    (sum, m) => sum + (m.weightPercent * m.progressPercent) / 100,
    0,
  );
  const rounded = Math.round(weighted);
  const activeStage =
    unit.milestones.find(m => m.status === 'in_progress') ??
    unit.milestones.find(m => m.status === 'pending') ??
    unit.milestones[unit.milestones.length - 1];

  return {
    ...unit,
    overallProgress: rounded,
    currentStageName: activeStage ? activeStage.name : unit.currentStageName,
    lastUpdatedAt: getTodayIso(),
    scheduleStatus:
      rounded >= 100
        ? 'completed'
        : rounded + 10 < unit.plannedProgress
        ? 'delayed'
        : 'on_track',
  };
};

export const buildTrackerService = {
  // AUTH (FR-A1 .. FR-A5)
  async requestOtp(email: string): Promise<ApiResponse<{ otpHint: string }>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<{ otpHint: string }>> =
        await apiClient.post('/auth/request-otp', { email });
      return res.data;
    }
    if (!email.includes('@')) {
      return wrapDummy(
        { otpHint: '' },
        'Format alamat email tidak valid.',
        'error',
        false,
      );
    }
    return wrapDummy(
      { otpHint: '123456' },
      `Kode OTP telah dikirim ke ${email} (Demo OTP: 123456).`,
      'info',
    );
  },

  async verifyOtpLogin(
    email: string,
    otpCode: string,
    role: UserRole,
  ): Promise<ApiResponse<{ user: UserProfile; token: string }>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<{ user: UserProfile; token: string }>> =
        await apiClient.post('/auth/verify-otp', { email, otpCode, role });
      setApiAuthToken(res.data.data.token);
      return res.data;
    }
    if (otpCode.trim().length < 4) {
      return wrapDummy(
        { user: MOCK_USERS[role], token: '' },
        'Kode OTP minimal 4 digit (gunakan 123456 untuk demo).',
        'warning',
        false,
      );
    }
    const token = `mbt-demo-jwt-${role}-${Date.now()}`;
    setApiAuthToken(token);
    const user: UserProfile = {
      ...MOCK_USERS[role],
      email: email.trim() || MOCK_USERS[role].email,
    };
    return wrapDummy(
      { user, token },
      `Selamat datang, ${user.name} (${user.roleLabel}).`,
      'success',
    );
  },

  async updateProfile(
    profile: UserProfile,
  ): Promise<ApiResponse<UserProfile>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<UserProfile>> =
        await apiClient.put('/users/me', profile);
      return res.data;
    }
    return wrapDummy(
      profile,
      'Profil & preferensi akun berhasil diperbarui.',
      'success',
    );
  },

  // UNITS & MILESTONES (FR-B1, FR-B2, FR-L1, FR-L2)
  async fetchUnits(role: UserRole): Promise<ApiResponse<PropertyUnit[]>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<PropertyUnit[]>> =
        await apiClient.get('/units', { params: { role } });
      return res.data;
    }
    const filtered =
      role === 'buyer'
        ? unitsStore.filter(u => u.buyerName === MOCK_USERS.buyer.name)
        : unitsStore;
    return wrapDummy(filtered, 'Data progres unit dimuat.', 'info');
  },

  async fetchUnitById(unitId: string): Promise<ApiResponse<PropertyUnit | null>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<PropertyUnit | null>> =
        await apiClient.get(`/units/${unitId}`);
      return res.data;
    }
    const found = unitsStore.find(u => u.id === unitId) ?? null;
    return wrapDummy(
      found,
      found ? `Detail unit ${found.code} siap.` : 'Unit tidak ditemukan.',
      found ? 'info' : 'error',
      Boolean(found),
    );
  },

  async updateMilestoneProgress(params: {
    unitId: string;
    milestoneId: string;
    subItemIdsCompleted: string[];
    progressPercent: number;
    notes: string;
    updateDate: string;
    isOfflineMode: boolean;
  }): Promise<ApiResponse<{ unit: PropertyUnit; queuedOffline: boolean }>> {
    if (!USE_DUMMY_API && !params.isOfflineMode) {
      const res: AxiosResponse<
        ApiResponse<{ unit: PropertyUnit; queuedOffline: boolean }>
      > = await apiClient.post(
        `/units/${params.unitId}/milestones/${params.milestoneId}/progress`,
        params,
      );
      return res.data;
    }

    const idx = unitsStore.findIndex(u => u.id === params.unitId);
    if (idx === -1) {
      return wrapDummy(
        { unit: unitsStore[0], queuedOffline: false },
        'Unit tidak ditemukan.',
        'error',
        false,
      );
    }

    const unit = unitsStore[idx];
    const updatedMilestones: MilestoneStage[] = unit.milestones.map(ms => {
      if (ms.id !== params.milestoneId) return ms;
      const pct = Math.max(0, Math.min(100, Math.round(params.progressPercent)));
      const nextStatus: MilestoneStatus =
        pct === 100 ? 'completed' : pct > 0 ? 'in_progress' : 'pending';
      return {
        ...ms,
        progressPercent: pct,
        status: nextStatus,
        approvalStatus: 'pending_pm' as const,
        actualEnd: pct === 100 ? params.updateDate : ms.actualEnd,
        notes: params.notes,
        subItems: ms.subItems.map(si => ({
          ...si,
          completed: params.subItemIdsCompleted.includes(si.id),
          updatedAt: params.subItemIdsCompleted.includes(si.id)
            ? params.updateDate
            : si.updatedAt,
        })),
      };
    });

    const updatedUnit = recalculateUnitProgress({
      ...unit,
      milestones: updatedMilestones,
    });
    unitsStore[idx] = updatedUnit;

    if (params.isOfflineMode) {
      const stageName =
        updatedMilestones.find(m => m.id === params.milestoneId)?.name ??
        'Milestone';
      offlineQueueStore = [
        {
          id: `sync-${Date.now()}`,
          unitId: unit.id,
          unitCode: unit.code,
          actionType: 'progress_update',
          summary: `Update ${stageName} (${params.progressPercent}%) — ${params.updateDate}`,
          createdAt: `${params.updateDate} ${getCurrentTimeWib()}`,
          coordinate: unit.coordinate,
          status: 'queued',
        },
        ...offlineQueueStore,
      ];
      return wrapDummy(
        { unit: updatedUnit, queuedOffline: true },
        `Disimpan lokal (Mode Offline) untuk ${unit.code}. Akan tersinkron otomatis saat online.`,
        'warning',
      );
    }

    return wrapDummy(
      { unit: updatedUnit, queuedOffline: false },
      `Progres ${unit.code} dikirim ke antrian verifikasi Project Manager.`,
      'success',
    );
  },

  async bulkUpdateBlockProgress(params: {
    blockName: string;
    stageOrder: number;
    progressPercent: number;
    notes: string;
    isOfflineMode: boolean;
  }): Promise<ApiResponse<PropertyUnit[]>> {
    if (!USE_DUMMY_API && !params.isOfflineMode) {
      const res: AxiosResponse<ApiResponse<PropertyUnit[]>> =
        await apiClient.post('/units/bulk-progress', params);
      return res.data;
    }

    let affectedCount = 0;
    unitsStore = unitsStore.map(unit => {
      if (unit.blockName !== params.blockName) return unit;
      affectedCount += 1;
      const updatedMilestones: MilestoneStage[] = unit.milestones.map(ms => {
        if (ms.order !== params.stageOrder) return ms;
        const pct = Math.max(0, Math.min(100, params.progressPercent));
        const nextStatus: MilestoneStatus =
          pct === 100 ? 'completed' : pct > 0 ? 'in_progress' : 'pending';
        return {
          ...ms,
          progressPercent: pct,
          status: nextStatus,
          approvalStatus: 'pending_pm' as const,
          notes: params.notes || ms.notes,
        };
      });
      return recalculateUnitProgress({
        ...unit,
        milestones: updatedMilestones,
      });
    });

    if (affectedCount === 0) {
      return wrapDummy(
        unitsStore,
        `Tidak ada unit pada ${params.blockName}.`,
        'warning',
        false,
      );
    }

    return wrapDummy(
      unitsStore,
      `Update massal diterapkan ke ${affectedCount} unit di ${params.blockName}.`,
      'success',
    );
  },

  // MEDIA & GEOTAG CAMERA (FR-B3, FR-L3)
  async fetchMedia(unitId?: string): Promise<ApiResponse<ProgressMedia[]>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<ProgressMedia[]>> =
        await apiClient.get('/media', { params: { unitId } });
      return res.data;
    }
    const items = unitId
      ? mediaStore.filter(m => m.unitId === unitId)
      : mediaStore;
    return wrapDummy(items, 'Galeri foto bergeotag dimuat.', 'info');
  },

  async uploadGeotagMedia(params: {
    unitId: string;
    unitCode: string;
    milestoneId: string;
    milestoneName: string;
    caption: string;
    takenAt: string;
    coordinate: GeoCoordinate;
    imageUrl: string;
    isOfflineMode: boolean;
  }): Promise<ApiResponse<ProgressMedia>> {
    if (!USE_DUMMY_API && !params.isOfflineMode) {
      const res: AxiosResponse<ApiResponse<ProgressMedia>> =
        await apiClient.post('/media/geotag', params);
      return res.data;
    }

    const created: ProgressMedia = {
      id: `med-${Date.now()}`,
      unitId: params.unitId,
      unitCode: params.unitCode,
      milestoneId: params.milestoneId,
      milestoneName: params.milestoneName,
      mediaType: 'photo',
      imageUrl: params.imageUrl,
      caption: params.caption,
      takenAt: params.takenAt,
      takenTimeWib: getCurrentTimeWib(),
      takenBy: MOCK_USERS.field_supervisor.name,
      coordinate: params.coordinate,
      approvalStatus: 'pending_pm',
    };
    mediaStore = [created, ...mediaStore];

    if (params.isOfflineMode) {
      offlineQueueStore = [
        {
          id: `sync-${Date.now()}`,
          unitId: params.unitId,
          unitCode: params.unitCode,
          actionType: 'geotag_photo',
          summary: `Foto watermark GPS (${params.milestoneName})`,
          createdAt: `${params.takenAt} ${created.takenTimeWib}`,
          coordinate: params.coordinate,
          status: 'queued',
        },
        ...offlineQueueStore,
      ];
      return wrapDummy(
        created,
        'Foto bergeotag disimpan lokal & masuk antrian sinkronisasi offline.',
        'warning',
      );
    }

    return wrapDummy(
      created,
      `Foto bergeotag ${params.unitCode} berhasil diunggah dengan watermark GPS.`,
      'success',
    );
  },

  // DOCUMENTS & PAYMENTS (FR-B5, FR-B7)
  async fetchDocuments(): Promise<ApiResponse<UnitDocument[]>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<UnitDocument[]>> =
        await apiClient.get('/documents');
      return res.data;
    }
    return wrapDummy(documentsStore, 'Dokumen unit siap.', 'info');
  },

  async fetchPayments(): Promise<ApiResponse<PaymentTermin[]>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<PaymentTermin[]>> =
        await apiClient.get('/payments');
      return res.data;
    }
    return wrapDummy(paymentsStore, 'Jadwal termin dimuat.', 'info');
  },

  // TICKETS & SITE VISITS & HANDOVER (FR-B6, FR-B8, FR-B10)
  async fetchTickets(): Promise<ApiResponse<ComplaintTicket[]>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<ComplaintTicket[]>> =
        await apiClient.get('/tickets');
      return res.data;
    }
    return wrapDummy(ticketsStore, 'Daftar tiket komplain dimuat.', 'info');
  },

  async createTicket(payload: {
    unitId: string;
    unitCode: string;
    category: ComplaintTicket['category'];
    title: string;
    description: string;
    targetDate: string;
    priority: ComplaintTicket['priority'];
  }): Promise<ApiResponse<ComplaintTicket>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<ComplaintTicket>> =
        await apiClient.post('/tickets', payload);
      return res.data;
    }
    const created: ComplaintTicket = {
      id: `tkt-${Date.now()}`,
      ticketCode: `MBT-2026-0${ticketsStore.length + 15}`,
      unitId: payload.unitId,
      unitCode: payload.unitCode,
      category: payload.category,
      title: payload.title,
      description: payload.description,
      status: 'open',
      priority: payload.priority,
      createdAt: getTodayIso(),
      targetDate: payload.targetDate,
      assignedTo: 'Tim Customer Care Midland',
      lastReply: 'Tiket diterima, sedang diteruskan ke Pengawas Lapangan.',
    };
    ticketsStore = [created, ...ticketsStore];
    return wrapDummy(
      created,
      `Tiket ${created.ticketCode} berhasil diajukan.`,
      'success',
    );
  },

  async fetchVisits(): Promise<ApiResponse<SiteVisitRequest[]>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<SiteVisitRequest[]>> =
        await apiClient.get('/site-visits');
      return res.data;
    }
    return wrapDummy(visitsStore, 'Jadwal kunjungan dimuat.', 'info');
  },

  async requestSiteVisit(payload: {
    unitId: string;
    unitCode: string;
    visitDate: string;
    timeSlot: SiteVisitRequest['timeSlot'];
    visitorCount: number;
    notes: string;
  }): Promise<ApiResponse<SiteVisitRequest>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<SiteVisitRequest>> =
        await apiClient.post('/site-visits', payload);
      return res.data;
    }
    const created: SiteVisitRequest = {
      id: `vis-${Date.now()}`,
      ...payload,
      status: 'requested',
    };
    visitsStore = [created, ...visitsStore];
    return wrapDummy(
      created,
      `Permintaan kunjungan lokasi ${payload.unitCode} pada ${payload.visitDate} telah dikirim ke Marketing/PM.`,
      'success',
    );
  },

  async signDigitalHandover(params: {
    unitId: string;
    signerName: string;
    handoverDate: string;
    notes: string;
  }): Promise<ApiResponse<PropertyUnit | null>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<PropertyUnit | null>> =
        await apiClient.post(`/units/${params.unitId}/handover`, params);
      return res.data;
    }
    const idx = unitsStore.findIndex(u => u.id === params.unitId);
    if (idx === -1) {
      return wrapDummy(null, 'Unit tidak ditemukan.', 'error', false);
    }
    const bastNumber = `BAST/MLD/2026/${String(idx + 101)}`;
    unitsStore[idx] = {
      ...unitsStore[idx],
      overallProgress: 100,
      scheduleStatus: 'completed',
      handover: {
        unitId: params.unitId,
        scheduledDate: params.handoverDate,
        signed: true,
        signedAt: params.handoverDate,
        signerName: params.signerName,
        bastNumber,
        notes: params.notes,
      },
    };
    return wrapDummy(
      unitsStore[idx],
      `Berita Acara Serah Terima (${bastNumber}) berhasil ditandatangani secara digital.`,
      'success',
    );
  },

  // NOTIFICATIONS (FR-B4)
  async fetchNotifications(): Promise<ApiResponse<AppNotification[]>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<AppNotification[]>> =
        await apiClient.get('/notifications');
      return res.data;
    }
    return wrapDummy(notificationsStore, 'Notifikasi diperbarui.', 'info');
  },

  async markAllNotificationsRead(): Promise<ApiResponse<AppNotification[]>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<AppNotification[]>> =
        await apiClient.post('/notifications/read-all');
      return res.data;
    }
    notificationsStore = notificationsStore.map(n => ({ ...n, read: true }));
    return wrapDummy(
      notificationsStore,
      'Semua notifikasi ditandai sudah dibaca.',
      'success',
    );
  },

  // OFFLINE SYNC QUEUE (FR-L4)
  async fetchOfflineQueue(): Promise<ApiResponse<OfflineSyncItem[]>> {
    return wrapDummy(offlineQueueStore, 'Antrian sinkronisasi dimuat.', 'info');
  },

  async syncOfflineQueue(): Promise<ApiResponse<OfflineSyncItem[]>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<OfflineSyncItem[]>> =
        await apiClient.post('/sync/batch', { items: offlineQueueStore });
      return res.data;
    }
    const pendingCount = offlineQueueStore.filter(i => i.status === 'queued').length;
    if (pendingCount === 0) {
      return wrapDummy(
        offlineQueueStore,
        'Seluruh data lapangan sudah tersinkronisasi.',
        'info',
      );
    }
    offlineQueueStore = offlineQueueStore.map(item => ({
      ...item,
      status: 'synced',
    }));
    return wrapDummy(
      offlineQueueStore,
      `${pendingCount} data offline berhasil disinkronisasi ke server Midland.`,
      'success',
    );
  },

  // DAILY FIELD REPORTS (FR-L5)
  async fetchDailyReports(): Promise<ApiResponse<DailyFieldReport[]>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<DailyFieldReport[]>> =
        await apiClient.get('/field/daily-reports');
      return res.data;
    }
    return wrapDummy(dailyReportsStore, 'Laporan harian dimuat.', 'info');
  },

  async createDailyReport(payload: {
    reportDate: string;
    projectName: string;
    clusterName: string;
    weather: DailyFieldReport['weather'];
    workerCount: number;
    activeUnitsCount: number;
    obstacles: string;
    notes: string;
    isOfflineMode: boolean;
  }): Promise<ApiResponse<DailyFieldReport>> {
    if (!USE_DUMMY_API && !payload.isOfflineMode) {
      const res: AxiosResponse<ApiResponse<DailyFieldReport>> =
        await apiClient.post('/field/daily-reports', payload);
      return res.data;
    }
    const created: DailyFieldReport = {
      id: `dr-${Date.now()}`,
      reportDate: payload.reportDate,
      projectName: payload.projectName,
      clusterName: payload.clusterName,
      weather: payload.weather,
      workerCount: payload.workerCount,
      activeUnitsCount: payload.activeUnitsCount,
      obstacles: payload.obstacles,
      notes: payload.notes,
      submittedBy: MOCK_USERS.field_supervisor.name,
      synced: !payload.isOfflineMode,
    };
    dailyReportsStore = [created, ...dailyReportsStore];

    if (payload.isOfflineMode) {
      offlineQueueStore = [
        {
          id: `sync-${Date.now()}`,
          unitId: 'all',
          unitCode: payload.clusterName,
          actionType: 'daily_report',
          summary: `Laporan harian ${payload.reportDate} (${payload.workerCount} pekerja)`,
          createdAt: `${payload.reportDate} ${getCurrentTimeWib()}`,
          status: 'queued',
        },
        ...offlineQueueStore,
      ];
      return wrapDummy(
        created,
        'Laporan harian tersimpan lokal (Mode Offline).',
        'warning',
      );
    }

    return wrapDummy(
      created,
      `Laporan harian tanggal ${payload.reportDate} berhasil dikirim.`,
      'success',
    );
  },

  // DEFECT / SNAGGING (FR-L7)
  async fetchDefects(): Promise<ApiResponse<DefectItem[]>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<DefectItem[]>> =
        await apiClient.get('/field/defects');
      return res.data;
    }
    return wrapDummy(defectsStore, 'Daftar defect dimuat.', 'info');
  },

  async createDefect(payload: {
    unitId: string;
    unitCode: string;
    area: string;
    description: string;
    severity: DefectItem['severity'];
    targetFixDate: string;
    coordinate: GeoCoordinate;
    isOfflineMode: boolean;
  }): Promise<ApiResponse<DefectItem>> {
    if (!USE_DUMMY_API && !payload.isOfflineMode) {
      const res: AxiosResponse<ApiResponse<DefectItem>> = await apiClient.post(
        '/field/defects',
        payload,
      );
      return res.data;
    }
    const created: DefectItem = {
      id: `def-${Date.now()}`,
      unitId: payload.unitId,
      unitCode: payload.unitCode,
      area: payload.area,
      description: payload.description,
      severity: payload.severity,
      status: 'open',
      reportedDate: getTodayIso(),
      targetFixDate: payload.targetFixDate,
      photoUrl:
        'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=800&q=80',
      coordinate: payload.coordinate,
    };
    defectsStore = [created, ...defectsStore];
    return wrapDummy(
      created,
      payload.isOfflineMode
        ? `Defect ${payload.unitCode} disimpan di antrian offline.`
        : `Defect baru untuk ${payload.unitCode} berhasil dicatat.`,
      payload.isOfflineMode ? 'warning' : 'success',
    );
  },

  async cycleDefectStatus(defectId: string): Promise<ApiResponse<DefectItem | null>> {
    if (!USE_DUMMY_API) {
      const res: AxiosResponse<ApiResponse<DefectItem | null>> =
        await apiClient.patch(`/field/defects/${defectId}/status`);
      return res.data;
    }
    const idx = defectsStore.findIndex(d => d.id === defectId);
    if (idx === -1) {
      return wrapDummy(null, 'Data defect tidak ditemukan.', 'error', false);
    }
    const nextMap: Record<DefectItem['status'], DefectItem['status']> = {
      open: 'fixing',
      fixing: 'verified',
      verified: 'open',
    };
    defectsStore[idx] = {
      ...defectsStore[idx],
      status: nextMap[defectsStore[idx].status],
    };
    return wrapDummy(
      defectsStore[idx],
      `Status defect diperbarui ke "${defectsStore[idx].status.toUpperCase()}".`,
      'success',
    );
  },
};
