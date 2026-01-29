import { useCallback } from 'react';
import type { ApiClient } from '../../../utils/apiClient';
import type { Task, StockMovement } from '../types';
import { withCompletionStatus } from '../utils';

interface UseTaskHandlersProps {
  apiClient: ApiClient | null;
  setEvents: React.Dispatch<React.SetStateAction<Task[]>>;
  activeEvent: Task | null;
  setActiveEvent: React.Dispatch<React.SetStateAction<Task | null>>;
  fetchInventory: () => Promise<void>;
  setDrawerMode: React.Dispatch<React.SetStateAction<'TASK' | 'LOG_DELIVERY' | 'USE_ITEMS' | 'RETURN_ITEMS'>>;
}

export interface UseTaskHandlersReturn {
  handleCreateTask: (newTask: Task) => Promise<void>;
  handleDeleteTask: (taskId: number) => Promise<void>;
  handleUpdateTask: (taskId: number, updates: { name?: string; description?: string }) => Promise<void>;
  completeTaskWithNote: (taskId: number, transactionLog: StockMovement[], note: string | null) => Promise<void>;
}

export function useTaskHandlers({
  apiClient,
  setEvents,
  activeEvent,
  setActiveEvent,
  fetchInventory,
  setDrawerMode,
}: UseTaskHandlersProps): UseTaskHandlersReturn {
  const handleCreateTask = useCallback(
    async (newTask: Task) => {
      if (!apiClient) return;

      try {
        // Task is already created by CreateEventModal, just add it to the list
        const taskWithStatus = withCompletionStatus(newTask);
        setEvents(previous => [...previous, taskWithStatus]);
      } catch (err) {
        console.error('Error adding task to list:', err);
      }
    },
    [apiClient, setEvents],
  );

  const handleDeleteTask = useCallback(
    async (taskId: number) => {
      if (!apiClient) return;

      try {
        await apiClient.deleteTask(taskId.toString());
        setEvents(previous => previous.filter(task => task.id !== taskId));
      } catch (err) {
        console.error('Error deleting task:', err);
      }
    },
    [apiClient, setEvents],
  );

  const handleUpdateTask = useCallback(
    async (taskId: number, updates: { name?: string; description?: string }) => {
      if (!apiClient) return;

      try {
        const updatedTask = await apiClient.updateTask(taskId.toString(), updates);
        const taskWithStatus = withCompletionStatus(updatedTask);
        setEvents(previous =>
          previous.map(task => (task.id === taskId ? taskWithStatus : task)),
        );
        if (activeEvent && activeEvent.id === taskId) {
          setActiveEvent(taskWithStatus);
        }
      } catch (err) {
        console.error('Error updating task:', err);
      }
    },
    [apiClient, activeEvent, setEvents, setActiveEvent],
  );

  const completeTaskWithNote = useCallback(
    async (taskId: number, transactionLog: StockMovement[], note: string | null) => {
      if (!apiClient) return;

      const completionTime: string = new Date().toISOString();

      try {
        const createdMovements = await Promise.all(
          transactionLog.map(async (movement) => {
            return await apiClient.createStockMovement({
              itemId: movement.itemId,
              movementTypeName: movement.movementType?.name || 'WITHDRAWAL',
              quantity: movement.quantity,
              notes: note || movement.notes || undefined,
              taskId: taskId,
            });
          })
        );

        setEvents(previous =>
          previous.map(task => {
            if (task.id === taskId) {
              const updatedTask = {
                ...task,
                endDate: completionTime,
                stockMovements: createdMovements as Task['stockMovements'],
              };
              return withCompletionStatus(updatedTask);
            }
            return task;
          }),
        );

        await fetchInventory();

        setActiveEvent(null);
        setDrawerMode('TASK');
      } catch (err) {
        console.error('Error completing task:', err);
      }
    },
    [apiClient, fetchInventory, setEvents, setActiveEvent, setDrawerMode]
  );

  return {
    handleCreateTask,
    handleDeleteTask,
    handleUpdateTask,
    completeTaskWithNote,
  };
}
