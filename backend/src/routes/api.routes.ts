import { Router } from "express";
import {
  msalAuthenticate,
  authorize,
  requireOnboarding,
} from "../middleware/msalAuth";
import { upload } from '../middleware/upload';

import {
  createItem,
  updateItem,
  deleteItem,
  getItemsByOffice,
  getItemByBarcode,
  updateItemThreshold,
  getItemTypes,
  getItemTypeAttributes,
} from "../logic/item";
import {
  getHistory,
  getHistoryVendors,
} from "../logic/history";
import {
  createTask,
  getAllTasks,
  getTaskById,
  updateTask,
  deleteTask,
} from '../logic/task'; 
import {
  createSupplier,
  getAllSuppliers,
  getSupplier,
  updateSupplier,
  deleteSupplier
} from "../logic/supplier";
import {
  createDeliveryContent,
  getDeliveryContents,
  getDeliveryContentById,
  updateDeliveryContentWithStockMovement,
  deleteDeliveryContent
} from "../logic/deliveryContent";

import { fetchNotifications, deleteNotification, readNotification } from "../logic/notification";
import { createStockTake, getAllStockTakes, getStockTakeItems } from "../logic/stockTake";
import { getQueryParam } from '../utils/queryHelper';
import { createStockMovement, getAllStockMovements, updateStockMovement, deleteStockMovement } from "../logic/stockMovement";
import { getUsers, getUserById, updateUserRoles, updateUserOffice, deactivateUser, reactivateUser, getUserTypes, getOffices } from "../logic/user";


const router = Router();

// Use cached authentication for API routes (refreshes every 5 minutes)
router.use(msalAuthenticate());
router.use(requireOnboarding);

// ITEM ROUTES
router.post("/items", authorize("PACKER"), upload.single('image'), createItem);
router.get("/items", authorize("PROCURER", "PACKER"), getItemsByOffice);
router.get("/items/barcode/:barcode", authorize("PROCURER", "PACKER"), getItemByBarcode);
router.get("/item-types", authorize("PROCURER", "PACKER"), getItemTypes);
router.put("/items/:id", authorize("PACKER"), upload.single("image"), updateItem);
router.put("/items/:id/threshold", authorize("PROCURER"), updateItemThreshold);
router.delete("/items/:id", authorize("PACKER"), deleteItem);
router.get(
  "/item-types/:id/attributes",
  authorize("PROCURER", "PACKER"),
  getItemTypeAttributes
);

// TASK ROUTES
router.post("/tasks", authorize("PROCURER", "PACKER"), createTask);
router.get("/tasks", authorize("PROCURER", "PACKER"), getAllTasks);
router.get("/tasks/:id", authorize("PROCURER", "PACKER"), getTaskById);
router.put("/tasks/:id", authorize("PROCURER"), updateTask);
router.delete("/tasks/:id", authorize("PROCURER"), deleteTask);

// STOCK MOVEMENT ROUTES
router.post("/stock-movements", authorize("PACKER"), createStockMovement);
router.get(
  "/stock-movements",
  authorize("PROCURER", "PACKER"),
  getAllStockMovements
);
router.put("/stock-movements/:id", authorize("PACKER"), updateStockMovement);
router.delete("/stock-movements/:id", authorize("PACKER"), deleteStockMovement);

// STOCK TAKE ROUTES
router.post("/stock-takes", authorize("PACKER"), createStockTake);
router.get("/stock-takes", authorize("PROCURER", "PACKER"), getAllStockTakes);
router.get("/stock-takes/:id/items", authorize("PROCURER", "PACKER"), getStockTakeItems);

// USER ROUTES
router.get('/users', authorize('USER_MANAGER'), getUsers);
router.get('/users/:id', authorize('USER_MANAGER'), getUserById);
router.post('/users/:id/roles', authorize('USER_MANAGER'), updateUserRoles);
router.put('/users/:id/office', authorize('USER_MANAGER'), updateUserOffice);
router.put('/users/:id/deactivate', authorize('USER_MANAGER'), deactivateUser);
router.put('/users/:id/reactivate', authorize('USER_MANAGER'), reactivateUser);
router.get('/user-types', authorize('USER_MANAGER'), getUserTypes);
router.get('/offices', authorize('USER_MANAGER'), getOffices);

//SUPPLIER ROUTES
router.get("/suppliers", authorize("PROCURER"), getAllSuppliers);
router.get("/suppliers/:id", authorize("PROCURER"), getSupplier);
router.post("/suppliers", authorize("PROCURER"), createSupplier);
router.put("/suppliers/:id", authorize("PROCURER"), updateSupplier);
router.delete("/suppliers/:id", authorize("PROCURER"), deleteSupplier);

//DELIVERY CONTENT ROUTES
router.post("/delivery-contents", authorize("PROCURER", "PACKER"), async (req, res) => {
  // [FIX] Extract taskId from body, not params
  const { itemId, plannedQuantity, taskId } = req.body;
  const taskIdNum = parseInt(taskId, 10); 
  
  if (isNaN(taskIdNum)) {
      return res.status(400).json({ error: "Invalid taskId provided" });
  }

  const result = await createDeliveryContent(taskIdNum, itemId, plannedQuantity, req.user.id);
  res.json(result);
});

router.get("/delivery-contents/task/:taskId", authorize("PROCURER", "PACKER"), async (req, res) => {
  const taskIdNum = parseInt(getQueryParam(req.params.taskId), 10);
  const result = await getDeliveryContents(taskIdNum);
  res.json(result);
});

router.get("/delivery-contents/:id", authorize("PROCURER", "PACKER"), async (req, res) => {
  const idNum = parseInt(getQueryParam(req.params.id), 10);
  const result = await getDeliveryContentById(idNum);
  res.json(result);
});

router.put("/delivery-contents/:id", authorize("PROCURER", "PACKER"), async (req, res) => {
  try {
    const idNum = parseInt(getQueryParam(req.params.id), 10);
    const { packedQuantity, status, plannedQuantity } = req.body;
    
    // Use the new function that handles stock movement creation
    const result = await updateDeliveryContentWithStockMovement(
      idNum,
      packedQuantity,
      status,
      plannedQuantity,
      req.user.id
    );
    res.json(result);
  } catch (error) {
    console.error('Error updating delivery content:', error);
    res.status(400).json({
      error: `Failed to update delivery content: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
});

router.delete("/delivery-contents/:id", authorize("PROCURER", "PACKER"), async (req, res) => {
  const idNum = parseInt(getQueryParam(req.params.id), 10);
  const result = await deleteDeliveryContent(idNum, req.user.id);
  res.json(result);
});

router.get(
  "/notifications",
  authorize("USER_MANAGER", "PROCURER", "PACKER"),
  fetchNotifications
);
router.delete(
  "/notifications/:id",
  authorize("USER_MANAGER", "PROCURER", "PACKER"),
  deleteNotification
);
router.put(
  "/notifications/read/:id",
  authorize("USER_MANAGER", "PROCURER", "PACKER"),
  readNotification
);

// HISTORY ROUTES
router.get(
  "/history",
  authorize("USER_MANAGER", "PROCURER", "PACKER"),
  getHistory
);
router.get(
  "/history/vendors",
  authorize("USER_MANAGER", "PROCURER", "PACKER"),
  getHistoryVendors
);

export default router;