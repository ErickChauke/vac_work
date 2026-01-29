import { Request, Response } from "express";
import prisma from "../config/prisma";
import { StockTake, StockTakeItem } from "../types/StockTake";
import {
  createMultipleNotifications,
  getUserIdsByRoleAndOffice,
} from "../utils/notification";
import { getQueryParam } from "../utils/queryHelper";

const STOCK_TAKE_MOVEMENT_TYPE_ID = 5;

// Helper type to handle optional taskId and notes
type StockTakeInput = Omit<StockTake, "userId" | "officeId"> & { 
    taskId?: number;
    notes?: string; 
};

export const createStockTake = async (req: Request, res: Response) => {
  try {
    const userId = req.user.id;
    const officeId = req.user.officeId;

    if (!officeId) {
      return res.status(400).json({ error: "User must be assigned to an office" });
    }

    const { stockMovements, stockTake } = req.body as {
      stockMovements: StockTakeItem[];
      stockTake: StockTakeInput;
    };

    if (!stockMovements || !Array.isArray(stockMovements) || stockMovements.length === 0) {
      return res.status(400).json({ error: "stockMovements array is required" });
    }

    if (!stockTake || !stockTake.dateStart || !stockTake.dateEnd) {
      return res.status(400).json({ error: "stockTake with dateStart and dateEnd is required" });
    }

    // Validate end date
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const endDate = new Date(stockTake.dateEnd);
    if (endDate > today) {
      return res.status(400).json({ error: "End date cannot be in the future" });
    }

    let finalTaskId: number;

    // [MERGE] Logic to reuse existing task ID (From your branch)
    if (stockTake.taskId) {
      const existingTask = await prisma.task.findUnique({
        where: { id: stockTake.taskId },
      });

      if (!existingTask) {
        return res.status(404).json({ error: "Linked task not found" });
      }
      if (existingTask.officeId !== officeId) {
        return res.status(403).json({ error: "Task does not belong to your office" });
      }
      
      finalTaskId = stockTake.taskId;
    } else {
      // [MERGE] Look up the Task Type ID for 'STOCK_TAKING' (From your branch)
      const taskType = await prisma.taskTypeEnum.findUnique({
        where: { name: 'STOCK_TAKING' },
        select: { id: true }
      });

      // Create new task (fallback)
      const newTask = await prisma.task.create({
        data: {
          name: "Stock Take",
          priorityId: 1, 
          typeId: taskType ? taskType.id : null, 
          startDate: new Date(stockTake.dateStart),
          endDate: new Date(stockTake.dateEnd),
          createdBy: userId,
          officeId,
        },
      });
      finalTaskId = newTask.id;
    }

    // Create StockTake record linked to Task
    const stockTakeRecord = await prisma.stockTake.create({
      data: {
        officeId,
        taskId: finalTaskId,
        dateStart: new Date(stockTake.dateStart),
        dateEnd: new Date(stockTake.dateEnd),
        createdBy: userId,
        // We do not save notes on the StockTake record itself if the schema doesn't support it,
        // but we pass it to the movements below.
      },
    });

    // Create StockTakeItem snapshot records
    const stockTakeItemsData = stockMovements.map((movement) => ({
      stockTakeId: stockTakeRecord.id,
      itemId: movement.itemId,
      expectedStock: movement.expected,
      actualStock: movement.actualStock,
      discrepancy: movement.actualStock - movement.expected,
    }));

    await prisma.stockTakeItem.createMany({ data: stockTakeItemsData });

    const fullStockTake: StockTake = {
      ...stockTake,
      userId,
      officeId,
    };

    // [MERGE] Pass the notes logic (From your branch)
    await createMultipleStockMovements(
        stockMovements, 
        fullStockTake, 
        finalTaskId, 
        stockTake.notes 
    );

    const userIds = await getUserIdsByRoleAndOffice(
      req.user.officeId || 0,
      ["PROCURER"],
      req.user.id
    );

    await createMultipleNotifications(
      userIds,
      "New stock take",
      "A stock take was performed in your office"
    );

    res.status(201).json(stockTakeRecord);
  } catch (error) {
    console.error("Error creating stock take:", error);
    res.status(500).json({
      error: `Failed to create stock take: ${error instanceof Error ? error.message : "Unknown error"}`,
    });
  }
} 

export const getAllStockTakes = async (req: Request, res: Response) => {
  try {
    const officeId = req.user.officeId;

    if (!officeId) {
      return res.status(400).json({ error: "User must be assigned to an office" });
    }

    const stockTakes = await prisma.stockTake.findMany({
      where: {
        officeId,
        deletedAt: null,
      },
      include: {
        task: {
          select: {
            id: true,
            name: true,
          },
        },
        creator: {
          select: {
            id: true,
            microsoftId: true,
          },
        },
        _count: {
          select: {
            stockTakeItems: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json({ data: stockTakes, count: stockTakes.length });
  } catch (error) {
    console.error("Error fetching stock takes:", error);
    res.status(500).json({
      error: `Failed to fetch stock takes: ${error instanceof Error ? error.message : "Unknown error"}`,
    });
  }
};

export const getStockTakeItems = async (req: Request, res: Response) => {
  try {
    const officeId = req.user.officeId;
    const stockTakeId = parseInt(getQueryParam(req.params.id));

    if (!officeId) {
      return res.status(400).json({ error: "User must be assigned to an office" });
    }

    if (isNaN(stockTakeId)) {
      return res.status(400).json({ error: "Invalid stock take ID" });
    }

    const stockTake = await prisma.stockTake.findFirst({
      where: {
        id: stockTakeId,
        officeId,
        deletedAt: null,
      },
    });

    if (!stockTake) {
      return res.status(404).json({ error: "Stock take not found" });
    }

    const items = await prisma.stockTakeItem.findMany({
      where: {
        stockTakeId,
      },
      include: {
        item: {
          select: {
            id: true,
            name: true,
            barcode: true,
            stockCount: true,
          },
        },
      },
      orderBy: {
        createdAt: "asc",
      },
    });

    res.json({ data: items, count: items.length });
  } catch (error) {
    console.error("Error fetching stock take items:", error);
    res.status(500).json({
      error: `Failed to fetch stock take items: ${error instanceof Error ? error.message : "Unknown error"}`,
    });
  }
};

// [MERGE] Signature with optional userNotes (From your branch)
export const createMultipleStockMovements = async (
    stockMovements: StockTakeItem[], 
    stockTake: StockTake, 
    taskId: number,
    userNotes?: string 
) => {
  const itemsWithDiscrepancy = stockMovements.filter(
    (movement) => movement.expected !== movement.actualStock
  );

  if (itemsWithDiscrepancy.length === 0) {
    return { count: 0 };
  }

  // [MERGE] Notes Logic
  let movementNote = `Stock Take Discrepancy - ${new Date().toLocaleDateString()}`;
  
  if (userNotes && userNotes.trim() !== '') {
      movementNote = userNotes;
  } else {
      if (taskId) {
        const task = await prisma.task.findUnique({
          where: { id: taskId },
          select: { name: true, description: true }
        });
        
        if (task) {
          if (task.description && task.description.trim() !== '') {
            movementNote = task.description;
          } else {
            movementNote = `Stock Take: ${task.name}`;
          }
        }
      }
  }

  const movementData = itemsWithDiscrepancy.map((movement) => ({
    itemId: movement.itemId,
    movementTypeId: STOCK_TAKE_MOVEMENT_TYPE_ID,
    quantity: movement.actualStock - movement.expected,
    officeId: stockTake.officeId,
    userId: stockTake.userId,
    createdBy: stockTake.userId,
    taskId,
    notes: movementNote
  }));

  const itemUpdates = itemsWithDiscrepancy.map((movement) =>
    prisma.item.update({
      where: { id: movement.itemId },
      data: { stockCount: movement.actualStock },
    })
  );

  const [movementResult] = await prisma.$transaction([
    prisma.stockMovement.createMany({ data: movementData }),
    ...itemUpdates,
  ]);

  return movementResult;
};