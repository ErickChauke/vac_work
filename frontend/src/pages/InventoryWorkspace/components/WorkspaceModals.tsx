import type {
  Task,
  Item,
  ItemType,
  ItemTypeAttribute,
  StockMovement,
  AuthMeResponse,
  DrawerMode,
} from '../types';
import { CreateEventModal } from '../../../components/CreateEventModal';
import { ExecuteEventDrawer } from '../../../components/ExecuteEventDrawer';
import { AddItemDialog, UpdateReasonDialog, AddNoteDialog } from '../../../components/AddItemDialog';
import { AddInventoryItemModal } from '../../../components/AddInventoryItemModal';
import type { NewItemInput } from '../../../components/AddInventoryItemModal';
import { DEFAULT_CATEGORIES, DEFAULT_UNITS } from '../../../utils/mockData';
import type { ApiClient } from '../../../utils/apiClient';

interface WorkspaceModalsProps {
  // Current user
  currentUser: AuthMeResponse;
  // Data
  inventory: Item[];
  itemTypes: ItemType[];
  apiClient: ApiClient | null;
  // Active event/drawer state
  activeEvent: Task | null;
  drawerMode: DrawerMode;
  // Modal open states
  isCreateOpen: boolean;
  isExecuteOpen: boolean;
  isAddOpen: boolean;
  isAddInventoryItemOpen: boolean;
  isUpdateReasonOpen: boolean;
  isNoteOpen: boolean;
  // Modal handlers
  handleCloseCreateModal: () => void;
  handleCloseExecuteDrawer: () => void;
  handleCloseAddItemDialog: () => void;
  handleCloseAddInventoryItemModal: () => void;
  handleCloseUpdateReasonDialog: () => void;
  handleCloseNoteDialog: () => void;
  // Task handlers
  handleCreateTask: (task: Task) => Promise<void>;
  handleDeleteTask: (taskId: number) => Promise<void>;
  handleUpdateTask: (taskId: number, updates: { name?: string; description?: string }) => Promise<void>;
  handleTaskComplete: (taskId: number, transactionLog: StockMovement[]) => Promise<void>;
  // Item handlers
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
  // Stock movement handlers
  handleUpdateStockMovement: (
    movementId: number,
    updates: { quantity?: number; notes?: string; movementTypeName?: string }
  ) => Promise<void>;
  handleDeleteStockMovement: (movementId: number) => Promise<void>;
  // Other
  handleBatchUpdate: (reason: string) => Promise<void>;
  handleSaveNote: (note: string) => Promise<void>;
  loadItemTypeAttributes: (itemTypeId: number) => Promise<ItemTypeAttribute[]>;
}

export function WorkspaceModals({
  currentUser,
  inventory,
  itemTypes,
  apiClient,
  activeEvent,
  drawerMode,
  isCreateOpen,
  isExecuteOpen,
  isAddOpen,
  isAddInventoryItemOpen,
  isUpdateReasonOpen,
  isNoteOpen,
  handleCloseCreateModal,
  handleCloseExecuteDrawer,
  handleCloseAddItemDialog,
  handleCloseAddInventoryItemModal,
  handleCloseUpdateReasonDialog,
  handleCloseNoteDialog,
  handleCreateTask,
  handleDeleteTask,
  handleUpdateTask,
  handleTaskComplete,
  handleReceiveItem,
  handleConsumeItem,
  handleAddItem,
  handleCreateItemFromDrawer,
  handleUpdateStockMovement,
  handleDeleteStockMovement,
  handleBatchUpdate,
  handleSaveNote,
  loadItemTypeAttributes,
}: WorkspaceModalsProps) {
  return (
    <>
      <CreateEventModal
        open={isCreateOpen}
        onClose={handleCloseCreateModal}
        onSave={handleCreateTask}
        currentUser={currentUser}
      />

      <ExecuteEventDrawer
        event={activeEvent}
        inventory={inventory}
        open={isExecuteOpen}
        mode={drawerMode}
        onClose={handleCloseExecuteDrawer}
        onComplete={handleTaskComplete}
        onReceiveItem={handleReceiveItem}
        onConsumeItem={handleConsumeItem}
        onCreateItem={handleCreateItemFromDrawer}
        onDeleteTask={handleDeleteTask}
        onUpdateTask={handleUpdateTask}
        onUpdateStockMovement={handleUpdateStockMovement}
        onDeleteStockMovement={handleDeleteStockMovement}
        itemTypes={itemTypes}
        onLoadAttributes={loadItemTypeAttributes}
        currentUser={currentUser}
        apiClient={apiClient}
      />

      <AddItemDialog
        open={isAddOpen}
        onClose={handleCloseAddItemDialog}
        onSave={handleAddItem}
        categories={DEFAULT_CATEGORIES}
        units={DEFAULT_UNITS}
        currentUser={currentUser}
      />

      <AddInventoryItemModal
        open={isAddInventoryItemOpen}
        onClose={handleCloseAddInventoryItemModal}
        onSave={handleCreateItemFromDrawer}
        itemTypes={itemTypes}
        onLoadAttributes={loadItemTypeAttributes}
        currentUser={currentUser}
      />

      <UpdateReasonDialog
        open={isUpdateReasonOpen}
        onClose={handleCloseUpdateReasonDialog}
        onFinish={handleBatchUpdate}
      />

      <AddNoteDialog
        open={isNoteOpen}
        onClose={handleCloseNoteDialog}
        onSave={handleSaveNote}
      />
    </>
  );
}
