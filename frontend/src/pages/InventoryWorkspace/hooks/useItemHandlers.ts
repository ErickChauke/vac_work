import { useCallback } from 'react';
import type { ApiClient } from '../../../utils/apiClient';
import type { Item, AuthMeResponse } from '../types';
import type { NewItemInput } from '../../../components/AddInventoryItemModal';

interface UseItemHandlersProps {
  apiClient: ApiClient | null;
  currentUser: AuthMeResponse;
  setInventory: React.Dispatch<React.SetStateAction<Item[]>>;
  fetchInventory: () => Promise<void>;
}

export interface UseItemHandlersReturn {
  handleUpdateItem: (itemId: number, updates: Partial<Item>) => Promise<void>;
  handleReceiveItem: (itemId: number, quantity: number) => Promise<void>;
  handleConsumeItem: (itemId: number, quantity: number) => Promise<void>;
  handleAddItem: (item: NewItemInput) => Promise<void>;
  handleCreateItemFromDrawer: (item: {
    name: string;
    itemTypeName: string;
    lowStockThreshold: number;
    initialStockCount: number;
    itemAttributes?: Array<{ itemTypeAttributeName: string; value: string }>;
    perishable: boolean;
  }) => Promise<void>;
}

export function useItemHandlers({
  apiClient,
  currentUser,
  setInventory,
  fetchInventory,
}: UseItemHandlersProps): UseItemHandlersReturn {
  const handleUpdateItem = useCallback(
    async (itemId: number, updates: Partial<Item>) => {
      if (!apiClient) return;

      try {
        let updatedItem: Item;
        // Procurers can only update thresholds
        if (currentUser.userTypes.some(t => t.name === 'PROCURER') && updates.lowStockThreshold !== undefined) {
          updatedItem = await apiClient.updateItemThreshold(
            itemId.toString(),
            updates.lowStockThreshold
          );
        }
        // Packers can update all fields
        else if (currentUser.userTypes.some(t => t.name === 'PACKER')) {
          const apiUpdates: {
            name?: string;
            lowStockThreshold?: number;
            stockCount?: number;
            itemAttributes?: Array<{ itemTypeAttributeName: string; value: string }>;
          } = {};

          if (updates.name !== undefined) apiUpdates.name = updates.name;
          if (updates.lowStockThreshold !== undefined) apiUpdates.lowStockThreshold = updates.lowStockThreshold;
          if (updates.stockCount !== undefined) apiUpdates.stockCount = updates.stockCount;

          updatedItem = await apiClient.updateItem(itemId.toString(), apiUpdates);
        } else {
          console.warn('Unauthorized update attempt:', { userTypes: currentUser.userTypes, updates });
          return;
        }

        setInventory(previous =>
          previous.map(item =>
            item.id === itemId ? { ...item, ...updatedItem } : item,
          ),
        );
      } catch (err) {
        console.error('Error updating item:', err);
      }
    },
    [apiClient, currentUser.userTypes, setInventory],
  );

  const handleReceiveItem = useCallback(async (itemId: number, quantity: number) => {
    setInventory(previous =>
      previous.map(item =>
        item.id === itemId
          ? { ...item, stockCount: item.stockCount + quantity }
          : item,
      ),
    );
  }, [setInventory]);

  const handleConsumeItem = useCallback(async (itemId: number, quantity: number) => {
    setInventory(previous =>
      previous.map(item =>
        item.id === itemId
          ? {
              ...item,
              stockCount: Math.max(0, item.stockCount - quantity),
            }
          : item,
      ),
    );
  }, [setInventory]);

  const handleAddItem = useCallback(
    async (item: NewItemInput) => {
      if (!apiClient) return;

      try {
        const newItem = await apiClient.createItem({
          name: item.name,
          itemTypeName: 'General',
          lowStockThreshold: item.lowStockThreshold ?? 0,
          initialStockCount: item.stockCount ?? 0,
          itemAttributes: undefined,
          perishable: false,
        });
        setInventory(previous => [...previous, newItem]);
      } catch (err) {
        console.error('Error creating item:', err);
      }
    },
    [apiClient, setInventory],
  );

  const handleCreateItemFromDrawer = useCallback(
    async (item: {
      name: string;
      itemTypeName: string;
      lowStockThreshold: number;
      initialStockCount: number;
      itemAttributes?: Array<{ itemTypeAttributeName: string; value: string }>;
      image?: File;
      perishable: boolean;
    }) => {
      if (!apiClient) {
        throw new Error('API client not initialized');
      }

      try {
        await apiClient.createItem(item);
        await fetchInventory();
      } catch (err) {
        console.error('Error creating item:', err);
        // Re-throw the error so the modal can handle it
        throw err;
      }
    },
    [apiClient, fetchInventory],
  );

  return {
    handleUpdateItem,
    handleReceiveItem,
    handleConsumeItem,
    handleAddItem,
    handleCreateItemFromDrawer,
  };
}
