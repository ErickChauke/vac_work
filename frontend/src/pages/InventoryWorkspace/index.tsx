import { useCallback, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { HowToReg as HowToRegIcon, People as PeopleIcon, Business as BusinessIcon } from '@mui/icons-material';

import { useApi } from '../../contexts';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { PackerPortal } from '../packer/packerPortal';
import { ProcurerPortal } from '../procurer/procurerPortal';
import UserManagerContent from '../userManager/UserManagerContent';
import { WorkspaceModals } from './components/WorkspaceModals';
import { HistoryView } from '../history/historyView';

import {
  useInventoryData,
  useTaskHandlers,
  useStockMovementHandlers,
  useItemHandlers,
  useDrawerState,
} from './hooks';

import { withCompletionStatus } from './utils';
import type {
  InventoryWorkspaceProps,
  TabType,
  Task,
  StockMovement,
} from './types';

const getDefaultConfig = (currentUser: InventoryWorkspaceProps['currentUser']) => {
  const roles = currentUser.userTypes.map(t => t.name);
  const isUserManagerOnly = roles.includes('USER_MANAGER') && !roles.includes('PACKER') && !roles.includes('PROCURER');

  if (isUserManagerOnly) {
    return { tab: 'events' as TabType, managerTab: 'pending' as 'pending' | 'assigned' | 'offices' };
  }

  return {
    tab: roles.includes('PACKER') ? ('tasks' as TabType) : ('events' as TabType),
    managerTab: null
  };
};

const InventoryWorkspaceOverride: React.FC<InventoryWorkspaceProps> = ({
  currentUser,
  availableRoles,
  overrideContent,
  disableContentScroll,
}) => {
  const navigate = useNavigate();

  const defaultConfig = useMemo(() => getDefaultConfig(currentUser), [currentUser]);
  const [activeTab, setActiveTab] = useState<TabType>(() => defaultConfig.tab);
  const [userManagerTab, setUserManagerTab] = useState<'pending' | 'assigned' | 'offices' | null>(() => defaultConfig.managerTab);

  const handleCreateNavigation = useCallback(() => {
    navigate('/tasks/create');
  }, [navigate]);

  const handleTabChange = useCallback((nextTab: TabType) => {
    setActiveTab(nextTab);
    setUserManagerTab(null);
    navigate('/', { state: { tab: nextTab } });
  }, [navigate]);

  const handleUserManagerNavClick = useCallback((value: string) => {
    const managerTab = value as 'pending' | 'assigned' | 'offices';
    setUserManagerTab(managerTab);
    navigate('/', { state: { managerTab } });
  }, [navigate]);

  return (
    <DashboardLayout
      activeTab={activeTab}
      setActiveTab={handleTabChange}
      pendingTaskCount={0}
      lowStockCount={0}
      onCreateClick={handleCreateNavigation}
      availableRoles={availableRoles}
      currentUser={currentUser}
      contentPadding={{ desktop: 2, mobile: 1 }}
      disableContentScroll={disableContentScroll}
      customNavItems={availableRoles.includes('USER_MANAGER') ? [
        { label: 'Pending Approvals', value: 'pending', icon: <HowToRegIcon /> },
        { label: 'All Assigned Users', value: 'assigned', icon: <PeopleIcon /> },
        { label: 'Office Assignment', value: 'offices', icon: <BusinessIcon /> },
      ] : undefined}
      customActive={userManagerTab}
      onCustomNavClick={handleUserManagerNavClick}
    >
      {overrideContent}
    </DashboardLayout>
  );
};

const InventoryWorkspaceFull: React.FC<InventoryWorkspaceProps> = ({
  currentUser,
  availableRoles,
}) => {
  const { apiClient } = useApi();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as { tab?: TabType; managerTab?: 'pending' | 'assigned' | 'offices' | null } | null;

  const defaultConfig = useMemo(() => getDefaultConfig(currentUser), [currentUser]);
  const [activeTab, setActiveTab] = useState<TabType>(() => locationState?.tab ?? defaultConfig.tab);
  const [userManagerTab, setUserManagerTab] = useState<'pending' | 'assigned' | 'offices' | null>(
    () => locationState?.managerTab ?? defaultConfig.managerTab
  );

  const inventoryData = useInventoryData(apiClient, availableRoles);
  const drawerState = useDrawerState();

  const taskHandlers = useTaskHandlers({
    apiClient,
    setEvents: inventoryData.setEvents,
    activeEvent: drawerState.activeEvent,
    setActiveEvent: drawerState.setActiveEvent,
    fetchInventory: inventoryData.fetchInventory,
    setDrawerMode: drawerState.setDrawerMode,
  });

  const stockMovementHandlers = useStockMovementHandlers({
    apiClient,
    setEvents: inventoryData.setEvents,
    activeEvent: drawerState.activeEvent,
    setActiveEvent: drawerState.setActiveEvent,
    fetchInventory: inventoryData.fetchInventory,
  });

  const itemHandlers = useItemHandlers({
    apiClient,
    currentUser,
    setInventory: inventoryData.setInventory,
    fetchInventory: inventoryData.fetchInventory,
  });

  const handleCreateNavigation = useCallback(() => {
    navigate('/tasks/create');
  }, [navigate]);

  const handleTabChange = useCallback((nextTab: TabType) => {
    setActiveTab(nextTab);
    setUserManagerTab(null);

    const hasInventoryAccess = availableRoles.some(role => role === 'PACKER' || role === 'PROCURER');
    const hasTaskAccess = availableRoles.some(role => role === 'PACKER' || role === 'PROCURER');

    switch (nextTab) {
      case 'tasks':
      case 'events':
        if (hasTaskAccess) {
          void inventoryData.fetchTasks();
        }
        break;

      case 'inventory':
        if (hasInventoryAccess) {
          void inventoryData.fetchInventory();
        }
        break;

      case 'alerts':
        if (hasInventoryAccess) {
          void inventoryData.fetchInventory();
        }
        break;

      case 'history':
        if (hasTaskAccess) {
          void inventoryData.fetchTasks();
        }
        if (hasInventoryAccess) {
          void inventoryData.fetchInventory();
        }
        break;
    }
  }, [inventoryData, availableRoles]);

  const handleUserManagerNavClick = useCallback((value: string) => {
    setUserManagerTab(value as 'pending' | 'assigned' | 'offices');
  }, []);

  const handleTaskComplete = useCallback(
    async (taskId: number, transactionLog: StockMovement[]) => {
      if (!apiClient) return;

      const createdByCurrentUser =
        drawerState.activeEvent != null && drawerState.activeEvent.createdBy === currentUser.id;

      drawerState.setExecuteOpen(false);

      if (createdByCurrentUser) {
        drawerState.setPendingCompletion({ taskId, transactionLog });
        drawerState.setNoteOpen(true);
        return;
      }

      await taskHandlers.completeTaskWithNote(taskId, transactionLog, null);
    },
    [drawerState, currentUser.id, apiClient, taskHandlers],
  );

  const handleSaveNote = useCallback(
    async (note: string) => {
      if (!drawerState.pendingCompletion) {
        drawerState.setNoteOpen(false);
        return;
      }

      const { taskId, transactionLog } = drawerState.pendingCompletion;
      await taskHandlers.completeTaskWithNote(taskId, transactionLog, note.trim() || null);

      drawerState.setPendingCompletion(null);
      drawerState.setNoteOpen(false);
    },
    [drawerState, taskHandlers],
  );

  const handleCloseNoteDialog = useCallback(() => {
    if (drawerState.pendingCompletion) {
      const { taskId, transactionLog } = drawerState.pendingCompletion;
      taskHandlers.completeTaskWithNote(taskId, transactionLog, null);
      drawerState.setPendingCompletion(null);
    }
    drawerState.setNoteOpen(false);
  }, [drawerState, taskHandlers]);

  const handleBatchUpdate = useCallback(
    async (reason: string) => {
      const stagedItems: StockMovement[] = Object.values(drawerState.stagedUpdates);

      if (stagedItems.length === 0) {
        drawerState.setUpdateReasonOpen(false);
        return;
      }

      const timestamp: string = new Date().toISOString();
      const description = reason.trim() || 'Inventory update from staged changes.';

      const batchTask: Task = {
        id: Date.now(),
        name: 'Inventory Update',
        description,
        priorityId: 0,
        typeId: null,
        rrule: null,
        startDate: timestamp,
        endDate: timestamp,
        officeId: currentUser.officeId ?? 0,
        supplierId: null,
        createdAt: timestamp,
        createdBy: currentUser.id,
        replacedById: null,
        deletedAt: null,
        deletedBy: null,
        stockMovements: stagedItems as Task['stockMovements'],
      };

      const batchTaskWithStatus = withCompletionStatus(batchTask);
      inventoryData.setEvents(previous => [batchTaskWithStatus, ...previous]);

      const deltas = stagedItems.reduce<Record<number, number>>((acc, movement) => {
        acc[movement.itemId] = (acc[movement.itemId] || 0) + movement.quantity;
        return acc;
      }, {});

      inventoryData.setInventory(previous =>
        previous.map(item => {
          const delta = deltas[item.id];
          if (!delta) {
            return item;
          }

          const nextCount = Math.max(0, item.stockCount + delta);
          return { ...item, stockCount: nextCount };
        }),
      );

      drawerState.setStagedUpdates({});
      drawerState.setUpdateReasonOpen(false);
    },
    [drawerState, currentUser, inventoryData],
  );

  const handleOpenAddItem = useCallback(() => {
    drawerState.handleOpenAddInventoryItemModal();
  }, [drawerState]);

  const pendingTaskCount: number = Array.isArray(inventoryData.events)
    ? inventoryData.events.filter(eventItem => !eventItem.endDate).length
    : 0;

  const lowStockCount: number = currentUser.userTypes.some(t => t.name === 'PROCURER') && Array.isArray(inventoryData.inventory)
    ? inventoryData.inventory.filter(item => item && item.stockCount <= item.lowStockThreshold).length
    : 0;

  const renderContent = () => {
    if (userManagerTab !== null) {
      const managerTabSafe: 'pending' | 'assigned' = userManagerTab === 'offices' ? 'assigned' : userManagerTab;
      return <UserManagerContent activeTab={managerTabSafe} />;
    }

    if (inventoryData.isLoadingTasks || inventoryData.isLoadingInventory) {
      return (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '400px' }}>
          Loading {inventoryData.isLoadingTasks && inventoryData.isLoadingInventory ? 'tasks and inventory' : inventoryData.isLoadingTasks ? 'tasks' : 'inventory'}...
        </div>
      );
    }

    if (inventoryData.tasksError) {
      return (
        <div style={{ padding: '20px', color: '#d32f2f' }}>
          <strong>Error loading tasks:</strong> {inventoryData.tasksError}
          <button type="button" onClick={inventoryData.fetchTasks} style={{ marginLeft: '10px', padding: '5px 10px' }}>
            Retry
          </button>
        </div>
      );
    }

    if (inventoryData.inventoryError) {
      return (
        <div style={{ padding: '20px', color: '#d32f2f' }}>
          <strong>Error loading inventory:</strong> {inventoryData.inventoryError}
          <button type="button" onClick={inventoryData.fetchInventory} style={{ marginLeft: '10px', padding: '5px 10px' }}>
            Retry
          </button>
        </div>
      );
    }

    if (activeTab === 'history') {
      // Render the dedicated History page (fetches data and feeds the legacy view)
      return <HistoryView />;
    }

    if (activeTab === 'events' || activeTab === 'alerts') {
      return (
        <ProcurerPortal
          activeTab={activeTab}
          events={inventoryData.events}
          inventory={inventoryData.inventory}
          onUpdateItem={itemHandlers.handleUpdateItem}
          onOpenTask={drawerState.handleOpenTaskDrawer}
          onAddItem={handleOpenAddItem}
        />
      );
    }

    if (activeTab === 'inventory' && availableRoles.includes('PROCURER')) {
      return (
        <ProcurerPortal
          activeTab={activeTab}
          events={inventoryData.events}
          inventory={inventoryData.inventory}
          onUpdateItem={itemHandlers.handleUpdateItem}
          onOpenTask={drawerState.handleOpenTaskDrawer}
          onAddItem={handleOpenAddItem}
        />
      );
    }

    return (
      <PackerPortal
        activeTab={activeTab}
        events={inventoryData.events}
        inventory={inventoryData.inventory}
        onOpenTask={drawerState.handleOpenTaskDrawer}
        onUpdateItem={itemHandlers.handleUpdateItem}
        onAddItem={handleOpenAddItem}
      />
    );
  };

  return (
    <>
      <DashboardLayout
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        pendingTaskCount={pendingTaskCount}
        lowStockCount={lowStockCount}
        onCreateClick={handleCreateNavigation}
        availableRoles={availableRoles}
        currentUser={currentUser}
        customNavItems={availableRoles.includes('USER_MANAGER') ? [
          { label: 'Pending Approvals', value: 'pending', icon: <HowToRegIcon /> },
          { label: 'All Assigned Users', value: 'assigned', icon: <PeopleIcon /> },
          { label: 'Office Assignment', value: 'offices', icon: <BusinessIcon /> },
        ] : undefined}
        customActive={userManagerTab}
        onCustomNavClick={handleUserManagerNavClick}
      >
        {renderContent()}
      </DashboardLayout>

      <WorkspaceModals
        currentUser={currentUser}
        inventory={inventoryData.inventory}
        itemTypes={inventoryData.itemTypes}
        apiClient={apiClient}
        activeEvent={drawerState.activeEvent}
        drawerMode={drawerState.drawerMode}
        isCreateOpen={drawerState.isCreateOpen}
        isExecuteOpen={drawerState.isExecuteOpen}
        isAddOpen={drawerState.isAddOpen}
        isAddInventoryItemOpen={drawerState.isAddInventoryItemOpen}
        isUpdateReasonOpen={drawerState.isUpdateReasonOpen}
        isNoteOpen={drawerState.isNoteOpen}
        handleCloseCreateModal={drawerState.handleCloseCreateModal}
        handleCloseExecuteDrawer={drawerState.handleCloseExecuteDrawer}
        handleCloseAddItemDialog={drawerState.handleCloseAddItemDialog}
        handleCloseAddInventoryItemModal={drawerState.handleCloseAddInventoryItemModal}
        handleCloseUpdateReasonDialog={drawerState.handleCloseUpdateReasonDialog}
        handleCloseNoteDialog={handleCloseNoteDialog}
        handleCreateTask={taskHandlers.handleCreateTask}
        handleDeleteTask={taskHandlers.handleDeleteTask}
        handleUpdateTask={taskHandlers.handleUpdateTask}
        handleTaskComplete={handleTaskComplete}
        handleReceiveItem={itemHandlers.handleReceiveItem}
        handleConsumeItem={itemHandlers.handleConsumeItem}
        handleAddItem={itemHandlers.handleAddItem}
        handleCreateItemFromDrawer={itemHandlers.handleCreateItemFromDrawer}
        handleUpdateStockMovement={stockMovementHandlers.handleUpdateStockMovement}
        handleDeleteStockMovement={stockMovementHandlers.handleDeleteStockMovement}
        handleBatchUpdate={handleBatchUpdate}
        handleSaveNote={handleSaveNote}
        loadItemTypeAttributes={inventoryData.loadItemTypeAttributes}
      />
    </>
  );
};

export const InventoryWorkspace: React.FC<InventoryWorkspaceProps> = (props) => {
  if (props.overrideContent) {
    return <InventoryWorkspaceOverride {...props} />;
  }
  return <InventoryWorkspaceFull {...props} />;
};
