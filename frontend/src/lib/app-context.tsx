import { createContext, useContext } from 'react';
import type { Semester, Settings } from './types';
export type Page = 'home' | 'auth' | 'semester' | 'timetable' | 'course-form' | 'preference' | 'camera' | 'archive' | 'course' | 'import' | 'classify' | 'week' | 'photos' | 'settings' | 'schedule' | 'timetable-upload' | 'course-settings' | 'semester-settings' | 'preference-settings';
export interface Route { page: Page; courseId?: string; week?: number; scheduleId?: string; view?: 'weeks' | 'gallery'; photoId?: string }
export interface AppContextValue {
  semester: Semester | null; settings: Settings;
  go: (route: Route) => void; back: () => void; reset: (route: Route) => void;
  toast: string; reload: () => Promise<void>; notify: (message: string) => void; logout: () => void;
}
export const AppContext = createContext<AppContextValue | null>(null);
export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('App context is unavailable');
  return context;
}
