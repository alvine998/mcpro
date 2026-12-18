import {
  ApiResponse,
  AppNotification,
  ComplaintTicket,
  DailyFieldReport,
  DefectItem,
  PaymentTermin,
  ProgressMedia,
  PropertyUnit,
  SiteVisitRequest,
  UnitDocument,
  UserProfile,
} from '../types/models';
import { getTodayIso } from '../utils/formatters';
import { apiClient, listAll } from './apiClient';
import type { demoBuildTrackerService } from './demoBuildTrackerService';
import { saveSession } from './mobileSession';
import { enqueue, readQueue, syncQueue } from './offlineQueue';

type DemoService = typeof demoBuildTrackerService;
type Input<K extends keyof DemoService> = Parameters<DemoService[K]>[0];

async function request<T>(
  method: 'get' | 'post' | 'put' | 'patch',
  url: string,
  data?: unknown,
) {
  return (await apiClient.request<ApiResponse<T>>({ method, url, data })).data;
}

export const liveBuildTrackerService = {
  requestOtp: (email: string) =>
    request<{ accepted: boolean }>('post', '/auth/request-otp', { email }),

  async verifyOtpLogin(
    email: string,
    otpCode: string,
    role: UserProfile['role'],
  ) {
    const result = await request<{
      user: UserProfile;
      token: string;
      expiresIn: number;
    }>('post', '/auth/verify-otp', { email, otpCode, role });
    await saveSession({
      ...result.data,
      expiresAt: Date.now() + result.data.expiresIn * 1000,
    });
    return result;
  },

  async updateProfile(profile: UserProfile) {
    return request<UserProfile>('put', '/users/me', {
      phone: profile.phone,
      biometricEnabled: profile.biometricEnabled,
      whatsappNotifEnabled: profile.whatsappNotifEnabled,
      pushNotifEnabled: profile.pushNotifEnabled,
      ...(profile.whatsappNotifEnabled &&
        !profile.consentAt && { consentVersion: 'whatsapp-v1' }),
      ...(!profile.whatsappNotifEnabled &&
        profile.consentAt && { revokeConsent: true }),
    });
  },

  fetchUnits: (_role: UserProfile['role']) => listAll<PropertyUnit>('/units'),
  fetchUnitById: (id: string) => request<PropertyUnit>('get', `/units/${id}`),
  fetchMedia: (unitId?: string) => listAll<ProgressMedia>('/media', { unitId }),
  fetchDocuments: () => listAll<UnitDocument>('/documents'),
  fetchPayments: () => listAll<PaymentTermin>('/payments'),
  fetchTickets: () => listAll<ComplaintTicket>('/tickets'),
  fetchVisits: () => listAll<SiteVisitRequest>('/site-visits'),
  fetchNotifications: () => listAll<AppNotification>('/notifications'),
  fetchOfflineQueue: readQueue,
  syncOfflineQueue: syncQueue,
  fetchDailyReports: () => listAll<DailyFieldReport>('/field/daily-reports'),
  fetchDefects: () => listAll<DefectItem>('/field/defects'),

  createTicket: (payload: Input<'createTicket'>) =>
    request<ComplaintTicket>('post', '/tickets', payload),
  requestSiteVisit: (payload: Input<'requestSiteVisit'>) =>
    request<SiteVisitRequest>('post', '/site-visits', payload),
  signDigitalHandover: ({ unitId, ...payload }: Input<'signDigitalHandover'>) =>
    request<PropertyUnit>('post', `/units/${unitId}/handover`, payload),

  async markAllNotificationsRead() {
    await request('post', '/notifications/read-all', {});
    return this.fetchNotifications();
  },

  updateMilestoneProgress({
    isOfflineMode,
    unitCode,
    ...payload
  }: Input<'updateMilestoneProgress'> & { unitCode?: string }) {
    return enqueue(
      {
        unitId: payload.unitId,
        unitCode: unitCode ?? 'Unit',
        milestoneId: payload.milestoneId,
        actionType: 'progress_update',
        summary: `Pengajuan progres ${payload.progressPercent}%`,
        payload,
      },
      isOfflineMode,
    );
  },

  bulkUpdateBlockProgress({
    isOfflineMode,
    blockName,
    ...payload
  }: Input<'bulkUpdateBlockProgress'>) {
    if (!payload.projectId || !payload.clusterId)
      throw new Error('Pilih blok proyek.');
    return enqueue(
      {
        unitId: payload.clusterId,
        unitCode: blockName,
        actionType: 'bulk_progress',
        summary: `Progres blok ${payload.progressPercent}%`,
        payload: { ...payload, updateDate: getTodayIso(payload.timezone) },
      },
      isOfflineMode,
    );
  },

  uploadGeotagMedia({
    imageUrl,
    isOfflineMode,
    unitCode,
    milestoneName,
    coordinate,
    fileName,
    fileType,
    ...payload
  }: Input<'uploadGeotagMedia'>) {
    if (
      !imageUrl.startsWith('file://') ||
      coordinate.latitude === null ||
      coordinate.longitude === null
    ) {
      throw new Error('Ambil foto dan lokasi GPS perangkat terlebih dahulu.');
    }
    return enqueue(
      {
        unitId: payload.unitId,
        unitCode,
        milestoneId: payload.milestoneId,
        actionType: 'geotag_photo',
        summary: `Foto tahap ${milestoneName}`,
        coordinate,
        payload: { ...payload, ...coordinate, mediaType: 'photo' },
        file: {
          uri: imageUrl,
          name: fileName ?? 'foto.jpg',
          type: fileType ?? 'image/jpeg',
        },
      },
      isOfflineMode,
    );
  },

  createDailyReport({
    isOfflineMode,
    projectName,
    clusterName,
    ...payload
  }: Input<'createDailyReport'>) {
    if (!payload.projectId || !payload.clusterId)
      throw new Error('Pilih blok proyek.');
    return enqueue(
      {
        unitId: payload.clusterId,
        unitCode: clusterName,
        actionType: 'daily_report',
        summary: `Laporan harian ${projectName}`,
        payload,
      },
      isOfflineMode,
    );
  },

  createDefect({
    isOfflineMode,
    unitCode,
    timezone,
    ...payload
  }: Input<'createDefect'>) {
    if (
      payload.coordinate.latitude === null ||
      payload.coordinate.longitude === null
    ) {
      throw new Error('Koordinat unit belum tersedia.');
    }
    return enqueue(
      {
        unitId: payload.unitId,
        unitCode,
        actionType: 'defect_log',
        summary: `Temuan ${payload.area}`,
        coordinate: payload.coordinate,
        payload: { ...payload, reportedDate: getTodayIso(timezone) },
      },
      isOfflineMode,
    );
  },

  cycleDefectStatus(
    id: string,
    status: DefectItem['status'],
    defect: DefectItem,
    isOfflineMode: boolean,
  ) {
    return enqueue(
      {
        unitId: defect.unitId,
        unitCode: defect.unitCode,
        defectId: id,
        actionType: 'defect_status',
        summary:
          status === 'fixing'
            ? `Mulai perbaikan: ${defect.area}`
            : `Verifikasi perbaikan: ${defect.area}`,
        payload: { defectId: id, status },
      },
      isOfflineMode,
    );
  },
};
