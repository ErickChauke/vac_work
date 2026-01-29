import React from 'react';
import { useNavigate } from 'react-router-dom'; // [NEW] Import useNavigate
import { TasksView } from './tasksView';
import { InventoryView } from './inventoryView';
import { LowStockView } from './lowStockView';
import { HistoryView } from '../history/historyView';

import type { Task, Item, TabType } from '../../utils/types';

interface ProcurerPortalProps {
  activeTab: TabType;
  events: Task[];
  inventory: Item[];
  onUpdateItem: (itemId: number, updates: Partial<Item>) => void;
  onOpenTask: (task: Task) => void;
  onAddItem?: () => void;
}

export const ProcurerPortal: React.FC<ProcurerPortalProps> = ({
  activeTab,
  events,
  inventory,
  onUpdateItem,
  onOpenTask,
  onAddItem,
}) => {
  const navigate = useNavigate(); // [NEW]

  // [NEW] Custom handler to intercept task clicks for Procurer
  const handleTaskClick = (task: Task) => {
    const taskType = task.type?.name;
    const isCompleted = (task as any).isCompleted; // Backend logic

    // --- STOCK TAKE LOGIC ---
    if (taskType === 'STOCK_TAKING') {
      if (isCompleted) {
        // [FIX] Navigate to READ-ONLY Details Page if complete
        const stockTakes = (task as any).stockTakes;
        if (stockTakes && stockTakes.length > 0) {
             navigate(`/inventory/stock-take/${stockTakes[0].id}`);
        } else {
             console.warn("Task is complete but no linked Stock Take ID found in task object.");
        }
      } else {
        // [FIX] Navigate to ACTION Page with task ID if pending
        navigate(`/inventory/stock-take?taskId=${task.id}`);
      }
      return;
    }

    // Default behavior (opens drawer for standard tasks)
    onOpenTask(task);
  };

  switch (activeTab) {
    case 'events':
      return <TasksView events={events} onOpenTask={handleTaskClick}/>; // [UPDATED]

    case 'inventory':
      return <InventoryView inventory={inventory} onUpdate={onUpdateItem} onAddItem={onAddItem} />;

    case 'alerts':
      return <LowStockView inventory={inventory}/>;

    case 'history':
      return <HistoryView />;

    default:
      return null;
  }
};