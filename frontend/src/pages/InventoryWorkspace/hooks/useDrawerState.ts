import { useCallback, useState } from 'react';
import type { Task, StockMovement, DrawerMode } from '../types';

export interface UseDrawerStateReturn {
  // State
  activeEvent: Task | null;
  drawerMode: DrawerMode;
  isCreateOpen: boolean;
  isExecuteOpen: boolean;
  isAddOpen: boolean;
  isAddInventoryItemOpen: boolean;
  isUpdateReasonOpen: boolean;
  isNoteOpen: boolean;
  stagedUpdates: Record<number, StockMovement>;
  pendingCompletion: { taskId: number; transactionLog: StockMovement[] } | null;
  // Setters
  setActiveEvent: React.Dispatch<React.SetStateAction<Task | null>>;
  setDrawerMode: React.Dispatch<React.SetStateAction<DrawerMode>>;
  setCreateOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setExecuteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAddOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAddInventoryItemOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setUpdateReasonOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setNoteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setStagedUpdates: React.Dispatch<React.SetStateAction<Record<number, StockMovement>>>;
  setPendingCompletion: React.Dispatch<React.SetStateAction<{ taskId: number; transactionLog: StockMovement[] } | null>>;
  // Handlers
  handleOpenCreateModal: () => void;
  handleCloseCreateModal: () => void;
  handleOpenTaskDrawer: (task: Task) => void;
  handleCloseExecuteDrawer: () => void;
  handleCloseAddItemDialog: () => void;
  handleOpenAddInventoryItemModal: () => void;
  handleCloseAddInventoryItemModal: () => void;
  handleCloseUpdateReasonDialog: () => void;
}

export function useDrawerState(): UseDrawerStateReturn {
  const [activeEvent, setActiveEvent] = useState<Task | null>(null);
  const [drawerMode, setDrawerMode] = useState<DrawerMode>('TASK');
  const [isCreateOpen, setCreateOpen] = useState<boolean>(false);
  const [isExecuteOpen, setExecuteOpen] = useState<boolean>(false);
  const [isAddOpen, setAddOpen] = useState<boolean>(false);
  const [isAddInventoryItemOpen, setAddInventoryItemOpen] = useState<boolean>(false);
  const [isUpdateReasonOpen, setUpdateReasonOpen] = useState<boolean>(false);
  const [isNoteOpen, setNoteOpen] = useState<boolean>(false);
  const [stagedUpdates, setStagedUpdates] = useState<Record<number, StockMovement>>({});
  const [pendingCompletion, setPendingCompletion] = useState<{
    taskId: number;
    transactionLog: StockMovement[];
  } | null>(null);

  const handleOpenCreateModal = useCallback(() => {
    setCreateOpen(true);
  }, []);

  const handleCloseCreateModal = useCallback(() => {
    setCreateOpen(false);
  }, []);

  const handleOpenTaskDrawer = useCallback((task: Task) => {
    setActiveEvent(task);

    const name = (task.name ?? '').toLowerCase();

    if (name.includes('delivery')) {
      setDrawerMode('LOG_DELIVERY');
    } else if (name.includes('return')) {
      setDrawerMode('RETURN_ITEMS');
    } else if (name.includes('use')) {
      setDrawerMode('USE_ITEMS');
    } else {
      setDrawerMode('TASK');
    }

    setExecuteOpen(true);
  }, []);

  const handleCloseExecuteDrawer = useCallback(() => {
    setExecuteOpen(false);
    setActiveEvent(null);
    setDrawerMode('TASK');
  }, []);

  const handleCloseAddItemDialog = useCallback(() => {
    setAddOpen(false);
  }, []);

  const handleOpenAddInventoryItemModal = useCallback(() => {
    setAddInventoryItemOpen(true);
  }, []);

  const handleCloseAddInventoryItemModal = useCallback(() => {
    setAddInventoryItemOpen(false);
  }, []);

  const handleCloseUpdateReasonDialog = useCallback(() => {
    setUpdateReasonOpen(false);
  }, []);

  return {
    // State
    activeEvent,
    drawerMode,
    isCreateOpen,
    isExecuteOpen,
    isAddOpen,
    isAddInventoryItemOpen,
    isUpdateReasonOpen,
    isNoteOpen,
    stagedUpdates,
    pendingCompletion,
    // Setters
    setActiveEvent,
    setDrawerMode,
    setCreateOpen,
    setExecuteOpen,
    setAddOpen,
    setAddInventoryItemOpen,
    setUpdateReasonOpen,
    setNoteOpen,
    setStagedUpdates,
    setPendingCompletion,
    // Handlers
    handleOpenCreateModal,
    handleCloseCreateModal,
    handleOpenTaskDrawer,
    handleCloseExecuteDrawer,
    handleCloseAddItemDialog,
    handleOpenAddInventoryItemModal,
    handleCloseAddInventoryItemModal,
    handleCloseUpdateReasonDialog,
  };
}
