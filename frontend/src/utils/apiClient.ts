import { DefaultApi, Configuration } from '../api-client/index';
import type { ApiUsersIdOfficePutRequest, ApiUsersIdRolesPostRequest } from '../api-client';
import { apiConfig } from '../authConfig';
import axios from 'axios';
import type {
  AuthMeResponse,
  Item,
  StockMovement,
  Task,
  ApiListResponse,
  UserListResponse,
  UserDetailResponse,
  UserTypeListResponse,
  OfficeListResponse,
  ItemType,
  ItemTypeAttribute,
  Notification,
  Supplier,
  CreateSupplier,
  UpdateSupplier,
  // Stock Take imports
  StockTake,
  StockTakeItem,
  CreateStockTakeRequest,
  DeliveryContent,
  // History imports
  HistoryItem,
} from './types';

export function createApiClient(accessToken: string): DefaultApi {
  const configuration = new Configuration({
    basePath: apiConfig.baseUrl.replace('/api', ''),
    accessToken: accessToken,
    baseOptions: {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      },
    },
  });

  return new DefaultApi(configuration);
}

export class ApiClient {
  private api: DefaultApi;
  private accessToken: string;

  constructor(accessToken: string) {
    this.accessToken = accessToken;
    this.api = createApiClient(accessToken);
  }

  // AUTH ROUTES (from auth.routes.ts)

  async getMe(): Promise<AuthMeResponse> {
    const response = await this.api.apiAuthMeGet();
    return response.data as unknown as AuthMeResponse;
  }

  // ITEM ROUTES (from api.routes.ts)

  async getItems(lowStockOnly?: boolean, search?: string): Promise<Item[]> {
    const response = await this.api.apiItemsGet(
      lowStockOnly ? 'true' : undefined,
      undefined, // barcode parameter
      search // search parameter
    );
    const result = response.data as unknown as ApiListResponse<Item> | Item[];
    return Array.isArray(result) ? result : result.data;
  }

  async createItem(item: {
    name: string;
    itemTypeName: string;
    lowStockThreshold: number;
    initialStockCount: number;
    itemAttributes?: Array<{ itemTypeAttributeName: string; value: string }>;
    image?: File;
    perishable: boolean;
    barcode?: string;
  }): Promise<Item> {
    try {
      // Use FormData for file upload
      const formData = new FormData();
      formData.append('name', item.name);
      formData.append('itemTypeName', item.itemTypeName);
      formData.append('lowStockThreshold', item.lowStockThreshold.toString());
      formData.append('initialStockCount', item.initialStockCount.toString());
      formData.append('perishable', item.perishable.toString());

      if (item.itemAttributes && item.itemAttributes.length > 0) {
        formData.append('itemAttributes', JSON.stringify(item.itemAttributes));
      }

      if (item.image) {
        formData.append('image', item.image);
      }

      if (item.barcode) {
        formData.append('barcode', item.barcode);
      }

      const response = await axios.post(
        `${apiConfig.baseUrl}/items`,
        formData,
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );
      return response.data as unknown as Item;
    } catch (error: any) {
      // Extract error message from response
      const errorMessage = error.response?.data?.error || error.message || 'Failed to create item';
      throw new Error(errorMessage);
    }
  }

  async updateItem(itemId: string, updates: {
    name?: string;
    lowStockThreshold?: number;
    stockCount?: number;
    itemAttributes?: Array<{ itemTypeAttributeName: string; value: string }>;
  }): Promise<Item> {
    const response = await this.api.apiItemsIdPut(
      itemId,
      {
        name: updates.name,
        lowStockThreshold: updates.lowStockThreshold,
        stockCount: updates.stockCount,
        itemAttributes: updates.itemAttributes,
      }
    );
    return response.data as unknown as Item;
  }

  async updateItemThreshold(itemId: string, lowStockThreshold: number): Promise<Item> {
    const response = await this.api.apiItemsIdThresholdPut(
      itemId,
      { lowStockThreshold }
    );
    return response.data as unknown as Item;
  }

  async deleteItem(itemId: string): Promise<void> {
    await this.api.apiItemsIdDelete(itemId);
  }

  async getItemTypes(): Promise<ItemType[]> {
    const response = await this.api.apiItemTypesGet();
    const result = response.data as unknown as ApiListResponse<ItemType> | ItemType[];
    return Array.isArray(result) ? result : result.data;
  }

  async getItemTypeAttributes(itemTypeId: string): Promise<ItemTypeAttribute[]> {
    const response = await this.api.apiItemTypesIdAttributesGet(itemTypeId);
    const result = response.data as unknown as ApiListResponse<ItemTypeAttribute> | ItemTypeAttribute[];
    return Array.isArray(result) ? result : result.data;
  }

  // STOCK MOVEMENT ROUTES (from api.routes.ts)

  async createStockMovement(movement: {
    itemId: number;
    movementTypeName: string;
    quantity: number;
    notes?: string;
    taskId?: number;
  }): Promise<StockMovement> {
    const response = await this.api.apiStockMovementsPost(
      {
        itemId: movement.itemId,
        movementTypeName: movement.movementTypeName,
        quantity: movement.quantity,
        notes: movement.notes,
        taskId: movement.taskId,
      }
    );
    return response.data as unknown as StockMovement;
  }

  async getStockMovements(params?: {
    itemId?: string;
    movementType?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<StockMovement[]> {
    const response = await this.api.apiStockMovementsGet(
      params?.itemId,
      params?.movementType,
      params?.startDate,
      params?.endDate
    );
    const result = response.data as unknown as ApiListResponse<StockMovement> | StockMovement[];
    return Array.isArray(result) ? result : result.data;
  }

  // TASK ROUTES (from api.routes.ts)

  async getTasks(params?: {
    priority?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<Task[]> {
    const response = await this.api.apiTasksGet(
      params?.priority,
      params?.startDate,
      params?.endDate
    );
    const result = response.data as unknown as ApiListResponse<Task> | Task[];
    return Array.isArray(result) ? result : result.data;
  }

  async createTask(task: {
    name: string;
    description?: string;
    priority?: string;
    startDate?: string;
    endDate?: string;
    rrule?: string;
    supplierId?: number | null; // backend supports supplierId though swagger spec omitted it
    type?: string; // task type: DELIVERY, RETURN_ITEMS, USE_ITEMS, STOCK_TAKING
  }): Promise<Task> {
    const response = await this.api.apiTasksPost({
      name: task.name,
      description: task.description,
      priority: task.priority,
      startDate: task.startDate,
      endDate: task.endDate,
      rrule: task.rrule,
      supplierId: task.supplierId ?? null,
      type: task.type,
    } as any); // cast because generated ApiTasksPostRequest is missing supplierId and type in swagger
    return response.data as unknown as Task;
  }

  async getTask(taskId: string): Promise<Task> {
    const response = await this.api.apiTasksIdGet(taskId);
    return response.data as unknown as Task;
  }

  async updateTask(taskId: string, updates: {
    name?: string;
    description?: string;
    priority?: string;
    startDate?: string;
    endDate?: string;
    rrule?: string;
  }): Promise<Task> {
    const response = await this.api.apiTasksIdPut(
      taskId,
      {
        name: updates.name,
        description: updates.description,
        priority: updates.priority,
        startDate: updates.startDate,
        endDate: updates.endDate,
        rrule: updates.rrule,
      }
    );
    return response.data as unknown as Task;
  }

  async deleteTask(taskId: string): Promise<void> {
    await this.api.apiTasksIdDelete(taskId);
  }

  //NEW: SUPPLIER ROUTES
  async getSuppliers(): Promise<Supplier[]> {
    const response = await this.api.apiSuppliersGet();
    const result = response.data as unknown as ApiListResponse<Supplier> | Supplier[];
    return Array.isArray(result) ? result : result.data;
  }

  async getSupplier(id: string): Promise<Supplier> {
    const response = await this.api.apiSuppliersIdGet(id);
    return response.data as unknown as Supplier;
  }

  async createSupplier(supplier: CreateSupplier): Promise<Supplier> {
    const response = await this.api.apiSuppliersPost({
      name: supplier.name,
      contactEmail: supplier.contactEmail,
      contactPhone: supplier.contactPhone,
      notes: supplier.notes
    });
    return response.data as unknown as Supplier;
  }

  async updateSupplier(id: string, supplier: UpdateSupplier): Promise<Supplier> {
    const response = await this.api.apiSuppliersIdPut(
      id,
      {
        name: supplier.name,
        contactEmail: supplier.contactEmail,
        contactPhone: supplier.contactPhone,
        notes: supplier.notes
      } as any
    );
    return response.data as unknown as Supplier;
  }

  async deleteSupplier(id: string): Promise<void> {
    await this.api.apiSuppliersIdDelete(id);
  }

  //DELIVERY CONTENT METHODS
  async createDeliveryContent(
    deliveryContent: {
      taskId: number;
      itemId: number;
      plannedQuantity: number;
    }
  ): Promise<DeliveryContent> {
    const response = await this.api.apiDeliveryContentsPost(deliveryContent as any);
    return response.data as unknown as DeliveryContent;
  }

  async getDeliveryContents(taskId: number): Promise<DeliveryContent[]> {
    const response = await axios.get(
      `${apiConfig.baseUrl}/delivery-contents/task/${taskId}`,
      {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
      }
    );
    return response.data as DeliveryContent[];
  }

  async getDeliveryContentById(id: number): Promise<DeliveryContent> {
    const response = await this.api.apiDeliveryContentsIdGet(id.toString());
    return response.data as unknown as DeliveryContent;
  }

  async updateDeliveryContent(
    id: number,
    updates: {
      packedQuantity?: number;
      status?: 'PENDING' | 'PACKED' | 'VERIFIED';
      plannedQuantity?: number;
    }
  ): Promise<DeliveryContent> {
    const response = await this.api.apiDeliveryContentsIdPut(
      id.toString(),
      updates as any
    );
    return response.data as unknown as DeliveryContent;
  }

  async deleteDeliveryContent(id: number): Promise<void> {
    await this.api.apiDeliveryContentsIdDelete(id.toString());
  }

  // USER MANAGEMENT ROUTES (from api.routes.ts) 

  async getUsers(params?: {
    officeId?: number;
    role?: number; // userTypeId
  }): Promise<UserListResponse> {
    const response = await this.api.apiUsersGet(
      params?.officeId?.toString(),
      params?.role?.toString()
    );
    return response.data as unknown as UserListResponse;
  }

  async getUserById(userId: string): Promise<UserDetailResponse> {
    const response = await this.api.apiUsersIdGet(userId);
    return response.data as unknown as UserDetailResponse;
  }

  async updateUserRoles(userId: string, roleUpdates: ApiUsersIdRolesPostRequest): Promise<void> {
    await this.api.apiUsersIdRolesPost(
      userId,
      roleUpdates
    );
  }

  async updateUserOffice(userId: string, officeId: number): Promise<void> {
    const request: ApiUsersIdOfficePutRequest = { officeId };
    await this.api.apiUsersIdOfficePut(
      userId,
      request
    );
  }

  async deactivateUser(userId: string): Promise<void> {
    await this.api.apiUsersIdDeactivatePut(userId);
  }

  async reactivateUser(userId: string): Promise<void> {
    await this.api.apiUsersIdReactivatePut(userId);
  }

  async getUserTypes(): Promise<UserTypeListResponse> {
    const response = await this.api.apiUserTypesGet();
    return response.data as unknown as UserTypeListResponse;
  }

  async getAllOffices(): Promise<OfficeListResponse> {
    const response = await this.api.apiOfficesGet();
    return response.data as unknown as OfficeListResponse;
  }

  async updateStockMovement(
    movementId: string,
    updates: {
      quantity?: number;
      notes?: string;
      movementTypeName?: string;
    }
  ): Promise<StockMovement> {
    const response = await this.api.apiStockMovementsIdPut(
      movementId,
      {
        quantity: updates.quantity,
        notes: updates.notes,
        movementTypeName: updates.movementTypeName,
      } as any
    );
    return response.data as unknown as StockMovement;
  }

  async deleteStockMovement(movementId: string): Promise<void> {
    await this.api.apiStockMovementsIdDelete(movementId);
  }

  // NOTIFICATION ROUTES

  async getNotifications(): Promise<Notification[]> {
    const response = await this.api.apiNotificationsGet();
    return response.data as unknown as Notification[];
  }

  async markNotificationAsRead(notificationId: number): Promise<Notification> {
    const response = await this.api.apiNotificationsReadIdPut(notificationId.toString());
    return response.data as unknown as Notification;
  }

  async deleteNotification(notificationId: number): Promise<void> {
    await this.api.apiNotificationsIdDelete(notificationId.toString());
  }

  // STOCK TAKE ROUTES

  async getStockTakes(): Promise<StockTake[]> {
    const response = await axios.get(
      `${apiConfig.baseUrl}/stock-takes`,
      {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
        },
      }
    );
    const result = response.data as ApiListResponse<StockTake> | StockTake[];
    return Array.isArray(result) ? result : result.data;
  }

  async getStockTakeItems(stockTakeId: number): Promise<StockTakeItem[]> {
    const response = await axios.get(
      `${apiConfig.baseUrl}/stock-takes/${stockTakeId}/items`,
      {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
        },
      }
    );
    const result = response.data as ApiListResponse<StockTakeItem> | StockTakeItem[];
    return Array.isArray(result) ? result : result.data;
  }

  async createStockTake(request: CreateStockTakeRequest): Promise<StockTake> {
    const response = await axios.post(
      `${apiConfig.baseUrl}/stock-takes`,
      request,
      {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data as StockTake;
  }

  // HISTORY ROUTES

  async getHistory(params?: {
    supplierId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<HistoryItem[]> {
    const response = await axios.get(
      `${apiConfig.baseUrl}/history`,
      {
        params: {
          supplierId: params?.supplierId,
          startDate: params?.startDate,
          endDate: params?.endDate,
        },
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
        },
      }
    );
    const result = response.data as ApiListResponse<HistoryItem> | HistoryItem[];
    return Array.isArray(result) ? result : result.data;
  }

  async getHistoryVendors(): Promise<string[]> {
    const response = await axios.get(
      `${apiConfig.baseUrl}/history/vendors`,
      {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
        },
      }
    );
    return response.data as string[];
  }
}
