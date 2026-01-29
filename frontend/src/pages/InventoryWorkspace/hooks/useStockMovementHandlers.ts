import { useCallback } from 'react';
import type { ApiClient } from '../../../utils/apiClient';
import type { Task } from '../types';
import { withCompletionStatus } from '../utils';

interface UseStockMovementHandlersProps {
  apiClient: ApiClient | null;
  setEvents: React.Dispatch<React.SetStateAction<Task[]>>;
  activeEvent: Task | null;
  setActiveEvent: React.Dispatch<React.SetStateAction<Task | null>>;
  fetchInventory: () => Promise<void>;
}

export interface UseStockMovementHandlersReturn {
  handleUpdateStockMovement: (
    movementId: number,
    updates: { quantity?: number; notes?: string; movementTypeName?: string }
  ) => Promise<void>;
  handleDeleteStockMovement: (movementId: number) => Promise<void>;
}

export function useStockMovementHandlers({
  apiClient,
  setEvents,
  activeEvent,
  setActiveEvent,
  fetchInventory,
}: UseStockMovementHandlersProps): UseStockMovementHandlersReturn {
  const handleUpdateStockMovement = useCallback(
    async (movementId: number, updates: { quantity?: number; notes?: string; movementTypeName?: string }) => {
      if (!apiClient) return;

      try {
        const updatedMovement = await apiClient.updateStockMovement(movementId.toString(), updates);

        setEvents(previous =>
          previous.map(task => {
            if (task.stockMovements) {
              const updatedMovements = task.stockMovements.map(movement =>
                movement.id === movementId ? updatedMovement : movement
              );
              const updatedTask = { ...task, stockMovements: updatedMovements as Task['stockMovements'] };
              return withCompletionStatus(updatedTask);
            }
            return task;
          })
        );

        if (activeEvent?.stockMovements) {
          const updatedMovements = activeEvent.stockMovements.map(movement =>
            movement.id === movementId ? updatedMovement : movement
          );
          setActiveEvent({ ...activeEvent, stockMovements: updatedMovements as Task['stockMovements'] });
        }

        await fetchInventory();
      } catch (err) {
        console.error('Error updating stock movement:', err);
      }
    },
    [apiClient, activeEvent, fetchInventory, setEvents, setActiveEvent],
  );

  const handleDeleteStockMovement = useCallback(
    async (movementId: number) => {
      if (!apiClient) return;

      try {
        await apiClient.deleteStockMovement(movementId.toString());

        setEvents(previous =>
          previous.map(task => {
            if (task.stockMovements) {
              const updatedMovements = task.stockMovements.map(movement =>
                movement.id === movementId ? { ...movement, deletedAt: new Date().toISOString() } : movement
              );
              const updatedTask = { ...task, stockMovements: updatedMovements as Task['stockMovements'] };
              return withCompletionStatus(updatedTask);
            }
            return task;
          })
        );

        if (activeEvent?.stockMovements) {
          const updatedMovements = activeEvent.stockMovements.map(movement =>
            movement.id === movementId ? { ...movement, deletedAt: new Date().toISOString() } : movement
          );
          setActiveEvent({ ...activeEvent, stockMovements: updatedMovements as Task['stockMovements'] });
        }

        await fetchInventory();
      } catch (err) {
        console.error('Error deleting stock movement:', err);
      }
    },
    [apiClient, activeEvent, fetchInventory, setEvents, setActiveEvent],
  );

  return {
    handleUpdateStockMovement,
    handleDeleteStockMovement,
  };
}
