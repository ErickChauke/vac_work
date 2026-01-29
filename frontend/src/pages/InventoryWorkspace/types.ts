import type {
  AuthMeResponse,
  UserTypeName,
  TabType,
  Task,
  Item,
  StockMovement,
  ItemType,
  ItemTypeAttribute,
} from '../../utils/types';

export type QuickActionMode = 'LOG_DELIVERY' | 'USE_ITEMS' | 'RETURN_ITEMS';
export type DrawerMode = 'TASK' | QuickActionMode;

export interface InventoryWorkspaceProps {
  currentUser: AuthMeResponse;
  availableRoles: UserTypeName[];
  selectedRole: UserTypeName;
  onRoleChange: (role: UserTypeName) => void;
  overrideContent?: React.ReactNode;
  disableContentScroll?: boolean;
}

export interface InventoryDataState {
  inventory: Item[];
  events: Task[];
  itemTypes: ItemType[];
  isLoadingTasks: boolean;
  isLoadingInventory: boolean;
  tasksError: string | null;
  inventoryError: string | null;
}

export interface InventoryDataActions {
  setInventory: React.Dispatch<React.SetStateAction<Item[]>>;
  setEvents: React.Dispatch<React.SetStateAction<Task[]>>;
  fetchTasks: () => Promise<void>;
  fetchInventory: () => Promise<void>;
  loadItemTypeAttributes: (itemTypeId: number) => Promise<ItemTypeAttribute[]>;
}

export interface DrawerState {
  activeEvent: Task | null;
  drawerMode: DrawerMode;
  isCreateOpen: boolean;
  isExecuteOpen: boolean;
  isAddOpen: boolean;
  isUpdateReasonOpen: boolean;
  isNoteOpen: boolean;
  stagedUpdates: Record<number, StockMovement>;
  pendingCompletion: { taskId: number; transactionLog: StockMovement[] } | null;
}

export interface DrawerActions {
  setActiveEvent: React.Dispatch<React.SetStateAction<Task | null>>;
  setDrawerMode: React.Dispatch<React.SetStateAction<DrawerMode>>;
  setCreateOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setExecuteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAddOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setUpdateReasonOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setNoteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setStagedUpdates: React.Dispatch<React.SetStateAction<Record<number, StockMovement>>>;
  setPendingCompletion: React.Dispatch<React.SetStateAction<{ taskId: number; transactionLog: StockMovement[] } | null>>;
  handleOpenCreateModal: () => void;
  handleCloseCreateModal: () => void;
  handleOpenTaskDrawer: (task: Task) => void;
  handleCloseExecuteDrawer: () => void;
  handleCloseAddItemDialog: () => void;
  handleCloseUpdateReasonDialog: () => void;
  handleCloseNoteDialog: () => void;
}

// Re-export common types for convenience
export type {
  AuthMeResponse,
  UserTypeName,
  TabType,
  Task,
  Item,
  StockMovement,
  ItemType,
  ItemTypeAttribute,
};
