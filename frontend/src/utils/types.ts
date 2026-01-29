// Enum types - matching the backend enum tables
export type UserTypeName = 'PENDING' | 'PROCURER' | 'PACKER' | 'USER_MANAGER';
export type TaskPriorityName = 'NORMAL' | 'URGENT';
export type MovementTypeName = 'WITHDRAWAL' | 'RETURN' | 'REPLENISHMENT' | 'NEW_ITEM';
export type AttributeDataTypeName = 'TEXT' | 'NUMBER' | 'DATE' | 'BOOLEAN' | 'LOOKUP';

// Updated to include the new User Management tabs
export type TabType = 'events' | 'inventory' | 'history' | 'alerts' | 'tasks' | 'pending' | 'assigned';

// Enum entities
export interface UserTypeEnum {
  id: number;
  name: UserTypeName;
  description: string | null;
  createdAt: string;
}

export interface TaskPriorityEnum {
  id: number;
  name: TaskPriorityName;
  description: string | null;
  createdAt: string;
}

export interface MovementTypeEnum {
  id: number;
  name: MovementTypeName;
  description: string | null;
  createdAt: string;
}

export interface AttributeDataTypeEnum {
  id: number;
  name: AttributeDataTypeName;
  createdAt: string;
}

// Core entities
export interface Office {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  // Relations
  users?: User[];
  items?: Item[];
  tasks?: Task[];
  stockMovements?: StockMovement[];
}

export interface User {
  id: number;
  microsoftId: string;
  officeId: number | null;
  createdAt: string;
  createdBy: number | null;
  replacedById: number | null;
  deletedAt: string | null;
  deletedBy: number | null;
  // Relations
  office?: Office | null;
  userRoles?: UserRole[];
  createdTasks?: Task[];
  stockMovements?: StockMovement[];
  createdStockMovements?: StockMovement[];
  createdItems?: Item[];
}

export interface UserRole {
  id: number;
  userId: number;
  userTypeId: number;
  createdAt: string;
  // Relations
  user?: User;
  userType?: UserTypeEnum;
}

export interface ItemType {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  // Relations
  items?: Item[];
  itemTypeAttributes?: ItemTypeAttribute[];
}

export interface ItemTypeAttribute {
  id: number;
  itemTypeId: number;
  name: string;
  dataTypeId: number;
  createdAt: string;
  updatedAt: string;
  // Relations
  itemType?: ItemType;
  dataType?: AttributeDataTypeEnum;
  itemAttributes?: ItemAttribute[];
  itemTypeAttributeValues?: ItemTypeAttributeValue[];
}

export interface ItemTypeAttributeValue {
  id: number;
  itemTypeAttributeId: number;
  value: string;
  createdAt: string;
  // Relations
  itemTypeAttribute?: ItemTypeAttribute;
}

export interface Item {
  id: number;
  name: string;
  barcode: string | null;
  itemTypeId: number;
  stockCount: number;
  lowStockThreshold: number;
  officeId: number;
  createdAt: string;
  createdBy: number;
  imageUrl: string | null;
  imagePublicId: string | null;
  perishable: boolean;
  replacedById: number | null;
  deletedAt: string | null;
  deletedBy: number | null;
  // Relations - as returned by backend
  office?: Office;
  itemType?: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
  };
  creator?: User;
  itemAttributes?: Array<{
    id: number;
    itemId: number;
    itemTypeAttributeId: number;
    value: string;
    createdAt: string;
    updatedAt: string;
    itemTypeAttribute: {
      id: number;
      itemTypeId: number;
      name: string;
      dataTypeId: number;
      createdAt: string;
      updatedAt: string;
    };
  }>;
  stockMovements?: StockMovement[];
}

export interface Task {
  id: number;
  name: string;
  description: string | null;
  priorityId: number;
  typeId: number | null;
  rrule: string | null;
  startDate: string;
  endDate: string | null;
  officeId: number;
  supplierId: number | null;
  createdAt: string;
  createdBy: number;
  replacedById: number | null;
  deletedAt: string | null;
  deletedBy: number | null;
  isCompleted?: boolean; // Computed field from backend
  status?: string | null;
  stockTakes?: Array<{
    id: number;
    officeId: number;
    taskId?: number | null;
    dateStart: string;
    dateEnd: string | null;
    notes?: string | null;
    createdAt: string;
    createdBy: number;
  }>;
  // Relations - as returned by backend
  office?: {
    id: number;
    name: string;
  };
  priority?: {
    id: number;
    name: TaskPriorityName;
  };
  type?: {
    id: number;
    name: string;
  };
  supplier?: Supplier | null;
  creator?: {
    id: number;
    microsoftId: string;
  };
  stockMovements?: Array<{
    id: number;
    itemId: number;
    movementTypeId: number;
    quantity: number;
    notes: string | null;
    userId: number;
    officeId: number;
    taskId: number | null;
    createdAt: string;
    item: {
      id: number;
      name: string;
    };
    user?: {
      id: number;
      microsoftId: string;
    };
  }>;
}

export interface StockMovement {
  id: number;
  itemId: number;
  movementTypeId: number;
  quantity: number;
  notes: string | null;
  userId: number;
  officeId: number;
  taskId: number | null;
  createdAt: string;
  createdBy: number;
  replacedById: number | null;
  deletedAt: string | null;
  deletedBy: number | null;
  // Relations - as returned by backend
  item?: {
    id: number;
    name: string;
    stockCount: number;
  };
  movementType?: {
    id: number;
    name: MovementTypeName;
  };
  user?: {
    id: number;
    microsoftId: string;
  };
  creator?: User;
  office?: Office;
  task?: {
    id: number;
    name: string;
  } | null;
}

export interface ItemAttribute {
  id: number;
  itemId: number;
  itemTypeAttributeId: number;
  value: string;
  createdAt: string;
  updatedAt: string;
  // Relations
  item?: Item;
  itemTypeAttribute?: ItemTypeAttribute;
}

export interface Supplier {
  id: number;
  name: string;
  contactEmail: string | null;
  contactPhone: string | null;
  notes: string | null;
  officeId: number;
  createdAt: string;
  createdBy: number;
  deletedAt: string | null;
  deletedBy: number | null;
  // Relations
  office?: {
    id: number;
    name: string;
  };
}

export interface DeliveryContent {
  id: number;
  taskId: number;
  itemId: number;
  plannedQuantity: number;
  packedQuantity: number | null;
  status: 'PENDING' | 'PACKED' | 'VERIFIED';
  createdAt: string;
  updatedAt: string;
  createdBy: number;
  deletedAt: string | null;
  deletedBy: number | null;
  // Relations - as returned by backend
  task?: {
    id: number;
    name: string;
    startDate: string;
  };
  item?: {
    id: number;
    name: string;
    stockCount: number;
    itemType?: {
      id: number;
      name: string;
    };
  };
  creator?: {
    id: number;
    microsoftId: string;
    firstName: string | null;
    lastName: string | null;
  };
  deleter?: {
    id: number;
    microsoftId: string;
    firstName: string | null;
    lastName: string | null;
  } | null;
}

// API Response types
export interface AuthMeResponse {
  id: number;
  microsoftId: string;
  userTypes: Array<{
    id: number;
    name: UserTypeName;
  }>;
  officeId: number | null;
  office: {
    id: number;
    name: string;
  } | null;
  createdAt: string;
  onboardingComplete: boolean;
}

export interface OnboardingRequest {
  officeId: number;
}



export interface RegisterRequest {
  email: string;
  firstName: string;
  lastName: string;
  microsoftId: string;
  type?: UserTypeName;
  officeId?: number;
}

// Create types - omit versioning and auto-generated fields
export type CreateOffice = Omit<Office, 'id' | 'createdAt' | 'updatedAt'>;
export type CreateUser = Omit<User, 'id' | 'createdAt' | 'createdBy' | 'replacedById' | 'deletedAt' | 'deletedBy'>;
export type CreateUserRole = Omit<UserRole, 'id' | 'createdAt'>;
export type CreateItemType = Omit<ItemType, 'id' | 'createdAt' | 'updatedAt'>;
export type CreateItemTypeAttribute = Omit<ItemTypeAttribute, 'id' | 'createdAt' | 'updatedAt'>;
export type CreateItem = Omit<Item, 'id' | 'createdAt' | 'createdBy' | 'replacedById' | 'deletedAt' | 'deletedBy'>;
export type CreateTask = Omit<Task, 'id' | 'createdAt' | 'createdBy' | 'replacedById' | 'deletedAt' | 'deletedBy'>;
export type CreateStockMovement = Omit<StockMovement, 'id' | 'createdAt' | 'createdBy' | 'replacedById' | 'deletedAt' | 'deletedBy'>;
export type CreateItemAttribute = Omit<ItemAttribute, 'id' | 'createdAt' | 'updatedAt'>;

// Add CRUD types
export type CreateSupplier = Omit<Supplier, 'id' | 'createdAt' | 'createdBy' | 'deletedAt' | 'deletedBy'>;
export type UpdateSupplier = Partial<Omit<Supplier, 'id' | 'createdAt' | 'createdBy'>>;

// Update types - partial, excluding id and versioning fields
export type UpdateOffice = Partial<Omit<Office, 'id' | 'createdAt' | 'updatedAt'>>;
export type UpdateUser = Partial<Omit<User, 'id' | 'microsoftId' | 'createdAt' | 'createdBy' | 'replacedById' | 'deletedAt' | 'deletedBy'>>;
export type UpdateItemType = Partial<Omit<ItemType, 'id' | 'createdAt' | 'updatedAt'>>;
export type UpdateItemTypeAttribute = Partial<Omit<ItemTypeAttribute, 'id' | 'createdAt' | 'updatedAt'>>;
export type UpdateItem = Partial<Omit<Item, 'id' | 'createdAt' | 'createdBy' | 'replacedById' | 'deletedAt' | 'deletedBy'>>;
export type UpdateTask = Partial<Omit<Task, 'id' | 'createdAt' | 'createdBy' | 'replacedById' | 'deletedAt' | 'deletedBy'>>;
export type UpdateItemAttribute = Partial<Omit<ItemAttribute, 'id' | 'createdAt' | 'updatedAt'>>;

// Frontend-specific request/response types
export interface TaskCreateRequest {
  name: string;
  description?: string;
  priority?: TaskPriorityName;
  startDate: string;
  endDate?: string;
  rrule?: string;
  supplierId?: number | null;
}

export interface TaskUpdateRequest {
  name?: string;
  description?: string;
  priority?: TaskPriorityName;
  startDate?: string;
  endDate?: string;
  rrule?: string;
  supplierId?: number | null;
}

export interface ItemThresholdUpdateRequest {
  lowStockThreshold: number;
}

export interface StockMovementQueryParams {
  itemId?: number;
  movementType?: MovementTypeName;
  startDate?: string;
  endDate?: string;
}

export interface TaskQueryParams {
  priority?: TaskPriorityName;
  startDate?: string;
  endDate?: string;
}

export interface ItemQueryParams {
  lowStockOnly?: boolean;
}

// API response wrappers
export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface ApiListResponse<T> {
  data: T[];
  count: number;
}

export interface ApiErrorResponse {
  error: string;
  required?: string[];
}

// API Response types for user management
export interface UserListResponse {
  data: Array<{
    id: number;
    microsoftId: string;
    firstName: string | null;
    lastName: string | null;
    email: string | null;
    officeId: number | null;
    office: { id: number; name: string } | null;
    roles: string[];
    createdAt: string;
    deletedAt: string | null;
  }>;
  count: number;
}

export interface UserDetailResponse {
  data: {
    id: number;
    microsoftId: string;
    officeId: number | null;
    office: { id: number; name: string } | null;
    roles: string[];
    createdAt: string;
  };
}

export interface UserTypeListResponse {
  data: Array<{
    id: number;
    name: string;
    description: string;
    createdAt: string;
  }>;
  count: number;
}
export interface OfficeListResponse {
  data: Array<{
    id: number;
    name: string;
  }>;
  count: number;
}

export interface UserRoleUpdateRequest {
  addRoleIds?: number[];
  removeRoleIds?: number[];
}

// Notification types
export interface Notification {
  id: number;
  userId: number;
  title: string;
  description: string;
  createdAt: string;
  readAt: string | null;
}

// Stock Take types
export interface StockTake {
  id: number;
  officeId: number;
  taskId: number | null;
  dateStart: string;
  dateEnd: string;
  notes: string | null;
  createdAt: string;
  createdBy: number;
  deletedAt: string | null;
  deletedBy: number | null;
  // Relations
  task?: {
    id: number;
    name: string;
  } | null;
  creator?: {
    id: number;
    microsoftId: string;
  };
  _count?: {
    stockTakeItems: number;
  };
}

export interface StockTakeItem {
  id: number;
  stockTakeId: number;
  itemId: number;
  expectedStock: number;
  actualStock: number;
  discrepancy: number;
  createdAt: string;
  // Relations
  item?: {
    id: number;
    name: string;
    barcode: string | null;
    stockCount: number;
  };
}

export interface CreateStockTakeRequest {
  stockTake: {
    dateStart: string;
    dateEnd: string;
    taskId?: number | null; // Optional task linkage for stock take
  };
  stockMovements: Array<{
    itemId: number;
    expected: number;
    actualStock: number;
  }>;
}

// HISTORY TYPES
export interface HistoryDetail {
  user: string;
  action: 'Added' | 'Removed' | string;
  qty: number;
  reason: string;
  timestamp: string;
}

export interface HistoryItem {
  item: string;
  vendor?: string;
  start: number; // Opening Stock
  mon?: number | string | null;
  tue?: number | string | null;
  wed?: number | string | null;
  thu?: number | string | null;
  fri?: number | string | null;
  monClosing?: number; // Daily closing balance after Monday
  tueClosing?: number; // Daily closing balance after Tuesday
  wedClosing?: number; // Daily closing balance after Wednesday
  thuClosing?: number; // Daily closing balance after Thursday
  friClosing?: number; // Daily closing balance after Friday (used for comparison)
  expected: number;
  actual: number;
  details?: HistoryDetail[];
}

