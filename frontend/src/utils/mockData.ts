import type { Item, Task, StockMovement } from './types';

export const DEFAULT_CATEGORIES: string[] = [
  'Pantry',
  'Cleaning',
  'Bathroom',
  'Stationery',
];

export const DEFAULT_UNITS: string[] = [
  'pcs',
  'kg',
  'liters',
  'boxes',
  'rolls',
  'bottles',
  'reams',
  'pads',
];

const TODAY: string = new Date().toISOString();

// -----------------------------------------------------------------------------
// MOCK INVENTORY
// -----------------------------------------------------------------------------

export const MOCK_INVENTORY: Item[] = [
  {
    id: 1,
    name: 'Coffee Beans',
    itemTypeId: 0, // placeholder for UI
    stockCount: 4,
    lowStockThreshold: 5,
    officeId: 1,
    createdAt: TODAY,
    createdBy: 1,
    replacedById: null,
    deletedAt: null,
    deletedBy: null,
    barcode: null,
    imageUrl: null,
    imagePublicId: null,
    perishable: false,
  },
  {
    id: 2,
    name: 'Milk (UHT)',
    itemTypeId: 0,
    stockCount: 24,
    lowStockThreshold: 10,
    officeId: 1,
    createdAt: TODAY,
    createdBy: 1,
    replacedById: null,
    deletedAt: null,
    deletedBy: null,
    barcode: null,
    imageUrl: null,
    imagePublicId: null,
    perishable: false,
  },
  {
    id: 3,
    name: 'Paper Towels',
    itemTypeId: 0,
    stockCount: 8,
    lowStockThreshold: 12,
    officeId: 1,
    createdAt: TODAY,
    createdBy: 1,
    replacedById: null,
    deletedAt: null,
    deletedBy: null,
    barcode: null,
    imageUrl: null,
    imagePublicId: null,
    perishable: false,
  },
  {
    id: 4,
    name: 'A4 Paper',
    itemTypeId: 0,
    stockCount: 25,
    lowStockThreshold: 10,
    officeId: 1,
    createdAt: TODAY,
    createdBy: 1,
    replacedById: null,
    deletedAt: null,
    deletedBy: null,
    barcode: null,
    imageUrl: null,
    imagePublicId: null,
    perishable: false,
  },
  {
    id: 5,
    name: 'Hand Soap',
    itemTypeId: 0,
    stockCount: 1,
    lowStockThreshold: 3,
    officeId: 1,
    createdAt: TODAY,
    createdBy: 1,
    replacedById: null,
    deletedAt: null,
    deletedBy: null,
    barcode: null,
    imageUrl: null,
    imagePublicId: null,
    perishable: false,
  },
];

// -----------------------------------------------------------------------------
// COMPLETED MOVEMENTS (USED BY MOCK_TASKS)
// -----------------------------------------------------------------------------

const COMPLETED_MOVEMENTS: StockMovement[] = [
  {
    id: 999,
    itemId: 1,
    movementTypeId: 1,
    quantity: 10,
    notes: 'Initial coffee delivery',
    userId: 1,
    officeId: 1,
    taskId: 103,
    createdAt: TODAY,
    createdBy: 1,
    replacedById: null,
    deletedAt: null,
    deletedBy: null,
    // Relations (optional, but handy for UI that reads movementType.name)
    movementType: {
      id: 1,
      name: 'REPLENISHMENT',
    },
  },
];

// -----------------------------------------------------------------------------
// MOCK TASKS
// -----------------------------------------------------------------------------

export const MOCK_TASKS: Task[] = [
  {
    id: 101,
    name: 'Weekly Fruit Delivery',
    description: 'Apples & bananas for the office.',
    priorityId: 1,
    typeId: 1,
    supplierId: null,
    rrule: 'FREQ=WEEKLY',
    startDate: '2025-12-09T09:00:00.000Z',
    endDate: null,
    officeId: 1,
    createdAt: TODAY,
    createdBy: 1,
    replacedById: null,
    deletedAt: null,
    deletedBy: null,
    stockMovements: [],
    priority: {
      id: 1,
      name: 'NORMAL',
    },
  },
  {
    id: 102,
    name: 'Restock Bathrooms',
    description: 'Soap dispensers and paper towels.',
    priorityId: 2,
    typeId: 1,
    supplierId: null,
    rrule: null,
    startDate: TODAY,
    endDate: null,
    officeId: 1,
    createdAt: TODAY,
    createdBy: 1,
    replacedById: null,
    deletedAt: null,
    deletedBy: null,
    stockMovements: [],
    priority: {
      id: 2,
      name: 'URGENT',
    },
  },
  {
    id: 103,
    name: 'Monthly Coffee Supply',
    description: '10kg beans received & stored.',
    priorityId: 1,
    typeId: 1,
    supplierId: null,
    rrule: 'FREQ=MONTHLY',
    startDate: '2025-12-01T09:00:00.000Z',
    endDate: TODAY,
    officeId: 1,
    createdAt: TODAY,
    createdBy: 1,
    replacedById: null,
    deletedAt: null,
    deletedBy: null,
    stockMovements: COMPLETED_MOVEMENTS.map(m => ({
      ...m,
      item: m.item ? { id: m.item.id, name: m.item.name } : undefined,
    })) as any,
    priority: {
      id: 1,
      name: 'NORMAL',
    },
  },
];