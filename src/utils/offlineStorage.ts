interface PendingAttendance {
  id: string;
  sessionId: string;
  studentId: string;
  qrVerified: boolean;
  faceVerified: boolean;
  locationVerified: boolean;
  studentLatitude: number;
  studentLongitude: number;
  timestamp: number;
}

const STORAGE_KEY = 'pending_attendance';

export const savePendingAttendance = (attendance: PendingAttendance) => {
  const pending = getPendingAttendances();
  pending.push(attendance);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
};

export const getPendingAttendances = (): PendingAttendance[] => {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored ? JSON.parse(stored) : [];
};

export const clearPendingAttendance = (id: string) => {
  const pending = getPendingAttendances();
  const filtered = pending.filter(a => a.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
};

export const clearAllPendingAttendances = () => {
  localStorage.removeItem(STORAGE_KEY);
};

export const isOnline = () => navigator.onLine;