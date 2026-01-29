import React from 'react';
import { useNavigate } from 'react-router-dom'; 

import { TasksView } from './tasksView';
import { InventoryView } from '../procurer/inventoryView';
import { HistoryView } from '../history/historyView';

import type { Task, Item, TabType } from '../../utils/types';
import { isTaskCompleted } from '../../utils/taskHelpers'; 

interface PackerPortalProps {
  activeTab: TabType;
  events: Task[];
  inventory: Item[];
  onOpenTask: (task: Task) => void;
  onUpdateItem: (itemId: number, updates: Partial<Item>) => void;
  onAddItem?: () => void;
}

export const PackerPortal: React.FC<PackerPortalProps> = ({
  activeTab,
  events,
  inventory,
  onOpenTask,
  onUpdateItem,
  onAddItem,
}) => {
  const navigate = useNavigate(); 

  const handleTaskClick = (task: Task) => {
    // 1. COMPLETED TASKS -> Always open Sidebar (Read-Only Details)
    if (isTaskCompleted(task)) {
      onOpenTask(task);
      return;
    }

    const taskType = task.type?.name;

    // 2. PENDING TASKS -> Route to specific Input Forms
    
    if (taskType === 'STOCK_TAKING') {
      navigate(`/inventory/stock-take?taskId=${task.id}`);
      return;
    }

    if (taskType === 'RETURN_ITEMS') {
      navigate(`/inventory/return?taskId=${task.id}`);
      return;
    }

    if (taskType === 'USE_ITEMS') {
      navigate(`/inventory/use?taskId=${task.id}`);
      return;
    }

    // [FIX] Ensure Pending Delivery tasks go to the Log page, not the Sidebar
    if (taskType === 'DELIVERY') {
      navigate(`/tasks/${task.id}/log`);
      return;
    }

    // 3. Fallback -> Open Sidebar (e.g., for unknown types or generic view)
    onOpenTask(task);
  };

  if (activeTab === 'tasks') {
    return (
      <TasksView
        events={events}
        onOpenTask={handleTaskClick} 
      />
    );
  }

  if (activeTab === 'inventory') {
    return <InventoryView inventory={inventory} onUpdate={onUpdateItem} onAddItem={onAddItem} />;
  }

  if (activeTab === 'history') {
    return <HistoryView />;
  }

  return null;
};