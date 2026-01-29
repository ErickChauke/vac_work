import { useCallback, useEffect, useState } from 'react';
import type { ApiClient } from '../../../utils/apiClient';
import type { Task, Item, ItemType, ItemTypeAttribute, UserTypeName } from '../types';
import { withCompletionStatus } from '../utils';

export interface UseInventoryDataReturn {
  // State
  inventory: Item[];
  events: Task[];
  itemTypes: ItemType[];
  isLoadingTasks: boolean;
  isLoadingInventory: boolean;
  tasksError: string | null;
  inventoryError: string | null;
  // Setters
  setInventory: React.Dispatch<React.SetStateAction<Item[]>>;
  setEvents: React.Dispatch<React.SetStateAction<Task[]>>;
  // Actions
  fetchTasks: () => Promise<void>;
  fetchInventory: () => Promise<void>;
  loadItemTypeAttributes: (itemTypeId: number) => Promise<ItemTypeAttribute[]>;
}

export function useInventoryData(apiClient: ApiClient | null, userRoles?: UserTypeName[]): UseInventoryDataReturn {
  const [inventory, setInventory] = useState<Item[]>([]);
  const [events, setEvents] = useState<Task[]>([]);
  const [itemTypes, setItemTypes] = useState<ItemType[]>([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(true);
  const [isLoadingInventory, setIsLoadingInventory] = useState(true);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [inventoryError, setInventoryError] = useState<string | null>(null);

  const fetchTasks = useCallback(async () => {
    if (!apiClient) return;

    try {
      setIsLoadingTasks(true);
      setTasksError(null);
      const tasks = await apiClient.getTasks();
      const tasksWithStatus = tasks.map(withCompletionStatus);
      setEvents(tasksWithStatus);
    } catch (err) {
      console.error('Error fetching tasks:', err);
      setTasksError(err instanceof Error ? err.message : 'Failed to fetch tasks');
    } finally {
      setIsLoadingTasks(false);
    }
  }, [apiClient]);

  const fetchInventory = useCallback(async () => {
    if (!apiClient) return;

    try {
      setIsLoadingInventory(true);
      setInventoryError(null);
      const items = await apiClient.getItems();
      setInventory(items);
    } catch (err) {
      console.error('Error fetching inventory:', err);
      setInventoryError(err instanceof Error ? err.message : 'Failed to fetch inventory');
    } finally {
      setIsLoadingInventory(false);
    }
  }, [apiClient]);

  const fetchItemTypes = useCallback(async () => {
    if (!apiClient) return;

    try {
      const types = await apiClient.getItemTypes();
      setItemTypes(types);
    } catch (err) {
      console.error('Error fetching item types:', err);
    }
  }, [apiClient]);

  const loadItemTypeAttributes = useCallback(
    async (itemTypeId: number): Promise<ItemTypeAttribute[]> => {
      if (!apiClient) return [];

      try {
        const attributes = await apiClient.getItemTypeAttributes(itemTypeId.toString());
        return attributes;
      } catch (err) {
        console.error('Error fetching item type attributes:', err);
        return [];
      }
    },
    [apiClient],
  );

  // Initial data fetch - only fetch data the user has access to
  useEffect(() => {
    const hasInventoryAccess = userRoles?.some(role => role === 'PACKER' || role === 'PROCURER');
    const hasTaskAccess = userRoles?.some(role => role === 'PACKER' || role === 'PROCURER');

    if (hasTaskAccess) {
      void fetchTasks();
    } else {
      // Set loading to false immediately if user doesn't have access
      setIsLoadingTasks(false);
    }

    if (hasInventoryAccess) {
      void fetchInventory();
      void fetchItemTypes();
    } else {
      // Set loading to false immediately if user doesn't have access
      setIsLoadingInventory(false);
    }
  }, [fetchTasks, fetchInventory, fetchItemTypes, userRoles]);

  return {
    inventory,
    events,
    itemTypes,
    isLoadingTasks,
    isLoadingInventory,
    tasksError,
    inventoryError,
    setInventory,
    setEvents,
    fetchTasks,
    fetchInventory,
    loadItemTypeAttributes,
  };
}
