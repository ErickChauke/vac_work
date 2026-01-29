import type { Task } from './types';

/**
 * Single source of truth for whether a task is "Done".
 * Used by both Procurer (Scheduled Tasks) and Packer (My Tasks) views.
 */
export const isTaskCompleted = (task: Task): boolean => {
  // 1. Check backend computed flags (if available)
  if ((task as any).isCompleted === true || task.status === 'COMPLETED') {
    return true;
  }

  // 2. Safely access arrays
  const stockMovements = task.stockMovements || [];
  const stockTakes = (task as any).stockTakes || []; // Handle potential undefined

  const hasMovements = stockMovements.length > 0;
  const hasStockTakes = stockTakes.length > 0;

  // 3. Non-Recurring Logic: Any record means it's done
  if (!task.rrule) {
    return hasMovements || hasStockTakes;
  }

  // 4. Recurring Logic: Check if action occurred TODAY
  const todayStr = new Date().toDateString();
  
  // Check movements done today
  const movementDoneToday = stockMovements.some(movement => {
    const moveDate = new Date(movement.createdAt).toDateString();
    return moveDate === todayStr;
  });

  // Check stock takes done today
  const stockTakeDoneToday = stockTakes.some((st: any) => {
      // Use dateStart or createdAt depending on what backend sends
      const rawDate = st.createdAt || st.dateStart;
      const stDate = new Date(rawDate).toDateString();
      return stDate === todayStr;
  });

  if (movementDoneToday || stockTakeDoneToday) {
    return true;
  }

  // 5. Expiry Check (If task ended in the past, consider it complete/expired)
  if (task.endDate) {
    const end = new Date(task.endDate).getTime();
    const now = new Date().getTime();
    if (end < now) {
      return true;
    }
  }

  return false;
};

export const parseSearchDate = (searchTerm: string): Date | null => {
  const trimmed = searchTerm.trim();
  if (!trimmed) return null;

  const ddmmyyyyPattern = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/;
  const match = trimmed.match(ddmmyyyyPattern);

  if (match) {
    const day = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const year = parseInt(match[3], 10);

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const date = new Date(year, month - 1, day);
      date.setHours(0, 0, 0, 0);
      if (date.getDate() === day && date.getMonth() === month - 1) {
        return date;
      }
    }
  }

  const date = new Date(trimmed);
  if (!Number.isNaN(date.getTime())) {
    date.setHours(0, 0, 0, 0);
    return date;
  }

  return null;
};

export const doesDateMatchRecurrence = (
  targetDate: Date,
  task: Task,
): boolean => {
  if (!task.startDate || !task.rrule) return false;

  const start = new Date(task.startDate);
  start.setHours(0, 0, 0, 0);

  const end = task.endDate ? new Date(task.endDate) : new Date('2099-12-31');
  end.setHours(0, 0, 0, 0);

  const target = new Date(targetDate);
  target.setHours(0, 0, 0, 0);

  if (target < start || target > end) return false;

  const rrule = task.rrule.toUpperCase();

  if (rrule.includes('FREQ=DAILY')) return true;
  if (rrule.includes('FREQ=WEEKLY')) return start.getDay() === target.getDay();
  if (rrule.includes('FREQ=MONTHLY')) return start.getDate() === target.getDate();
  if (rrule.includes('FREQ=YEARLY')) {
    return start.getMonth() === target.getMonth() && start.getDate() === target.getDate();
  }

  return false;
};

export const isTaskScheduledForToday = (task: Task): boolean => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (!task.startDate) return true;
  const start = new Date(task.startDate);
  if (Number.isNaN(start.getTime())) return true;
  start.setHours(0, 0, 0, 0);

  if (!task.rrule) return start.getTime() === today.getTime();
  return doesDateMatchRecurrence(today, task);
};

export const doesTaskMatchDate = (task: Task, searchDate: Date): boolean => {
  if (!task.startDate) return false;
  const start = new Date(task.startDate);
  start.setHours(0, 0, 0, 0);

  if (start.getTime() === searchDate.getTime()) return true;

  if (task.endDate) {
    const end = new Date(task.endDate);
    end.setHours(0, 0, 0, 0);
    if (end.getTime() === searchDate.getTime()) return true;
  }

  if (task.rrule) return doesDateMatchRecurrence(searchDate, task);
  return false;
};

export const formatDate = (iso?: string | null): string => {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-GB');
};