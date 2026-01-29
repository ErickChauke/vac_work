import type { Task } from './types';

/**
 * Determines if a task should be considered completed based on its movements and recurrence
 */
export const calculateTaskCompletion = (task: Task): boolean => {
  const hasMovements = task.stockMovements && task.stockMovements.length > 0;

  // Non-recurring task with movements is complete
  if (!task.rrule && hasMovements) {
    return true;
  }

  // Recurring task completed today
  if (task.rrule && hasMovements) {
    const today = new Date().toDateString();
    const doneToday = task.stockMovements!.some((movement) => {
      const moveDate = new Date(movement.createdAt).toDateString();
      return moveDate === today;
    });
    if (doneToday) {
      return true;
    }
  }

  // Recurring task past end date
  if (task.rrule && task.endDate) {
    const end = new Date(task.endDate).getTime();
    const now = new Date().getTime();
    if (end < now) {
      return true;
    }
  }

  return false;
};

/**
 * Adds completion status to a task
 */
export const withCompletionStatus = <T extends Task>(task: T): T & { isCompleted: boolean } => ({
  ...task,
  isCompleted: calculateTaskCompletion(task),
});
