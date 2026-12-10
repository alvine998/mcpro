import { USE_DUMMY_API } from './apiClient';
import { demoBuildTrackerService } from './demoBuildTrackerService';
import { liveBuildTrackerService } from './liveBuildTrackerService';

export const buildTrackerService = USE_DUMMY_API
  ? demoBuildTrackerService
  : liveBuildTrackerService;
