import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { createMultipleNotifications, getUserIdsByRoleAndOffice } from '../utils/notification';
import { getQueryParam } from '../utils/queryHelper';

// Helper function to check if a stock movement can be modified
const canModifyStockMovement = async (stockMovementId: number, userId: number, officeId: number) => {
  const movement = await prisma.stockMovement.findUnique({
    where: { id: stockMovementId },
    select: {
      id: true,
      officeId: true,
      deletedAt: true,
      replacedById: true,
    },
  });

  if (!movement) {
    return { canModify: false, error: 'Stock movement not found' };
  }

  if (movement.deletedAt) {
    return { canModify: false, error: 'Cannot modify a deleted stock movement' };
  }

  if (movement.replacedById) {
    return { canModify: false, error: 'Cannot modify a stock movement that has been replaced' };
  }

  if (movement.officeId !== officeId) {
    return { canModify: false, error: 'You can only modify stock movements for your office' };
  }

  return { canModify: true, movement };
};

export const createStockMovement = async (req: Request, res: Response) => {
  try {
    const userId = req.user.id;
    const officeId = req.user.officeId;

    if (!officeId) {
      return res.status(400).json({
        error: 'User office ID is missing. Please ensure you are assigned to an office.',
      });
    }

    const allowedFields = ['itemId', 'movementTypeName', 'quantity', 'notes', 'taskId'];
    const providedFields = Object.keys(req.body);
    const invalidFields = providedFields.filter(field => !allowedFields.includes(field));

    if (invalidFields.length > 0) {
      return res.status(400).json({
        error: `Invalid field(s) provided: ${invalidFields.join(', ')}. Allowed fields are: ${allowedFields.join(', ')}`
      });
    }

    const { itemId, movementTypeName, quantity, notes, taskId } = req.body;

    if (!itemId || !movementTypeName || quantity === undefined || quantity === null) {
      return res.status(400).json({
        error: 'itemId, movementTypeName, and quantity are required',
      });
    }

    const parsedQuantity = parseInt(quantity);
    if (isNaN(parsedQuantity) || parsedQuantity <= 0) {
      return res.status(400).json({
        error: 'quantity must be a positive integer',
      });
    }

    const movementType = await prisma.movementTypeEnum.findUnique({
      where: { name: movementTypeName },
      select: { id: true, name: true },
    });

    if (!movementType) {
      return res.status(400).json({
        error: `Movement type "${movementTypeName}" not found`,
      });
    }

    const item = await prisma.item.findUnique({
      where: { id: itemId },
      select: { id: true, name: true, stockCount: true, officeId: true, lowStockThreshold: true },
    });

    if (!item) {
      return res.status(404).json({
        error: 'Item not found',
      });
    }

    if (item.officeId !== officeId) {
      return res.status(403).json({
        error: 'You can only create stock movements for items in your office',
      });
    }

    if (taskId) {
      const task = await prisma.task.findUnique({
        where: { id: taskId },
        select: { officeId: true },
      });

      if (!task) {
        return res.status(404).json({
          error: 'Task not found',
        });
      }

      if (task.officeId !== officeId) {
        return res.status(403).json({
          error: 'Task does not belong to your office',
        });
      }
    }

    let newStockCount = item.stockCount;
    const isPositive = movementType.name === 'REPLENISHMENT' ||
                      movementType.name === 'RETURN' ||
                      movementType.name === 'NEW_ITEM';

    if (isPositive) {
      newStockCount += parsedQuantity;
    } else {
      newStockCount -= parsedQuantity;
      if (newStockCount < 0) {
        return res.status(400).json({
          error: 'Insufficient stock. Cannot withdraw more than available.',
        });
      }
    }

    const result = await prisma.$transaction(async (tx: any) => {
      const stockMovement = await tx.stockMovement.create({
        data: {
          itemId,
          movementTypeId: movementType.id,
          quantity: parsedQuantity,
          notes: notes || null,
          userId,
          officeId,
          taskId: taskId || null,
          createdBy: userId,
        },
        include: {
          item: {
            select: {
              id: true,
              name: true,
              stockCount: true,
              lowStockThreshold: true,
            },
          },
          movementType: {
            select: {
              id: true,
              name: true,
            },
          },
          user: {
            select: {
              id: true,
              microsoftId: true,
            },
          },
          task: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      await tx.item.update({
        where: { id: itemId },
        data: { stockCount: newStockCount },
      });

      return stockMovement;
    });

    // Notify PROCURERs in the office (excluding creator)
    const procurerIds = await getUserIdsByRoleAndOffice(officeId, ['PROCURER'], userId);
    await createMultipleNotifications(
      procurerIds,
      'Stock movement recorded',
      `${movementType.name}: ${parsedQuantity} units of "${item.name}"`
    );

    // Low stock alert - notify both PROCURERs and PACKERs
    if (newStockCount <= item.lowStockThreshold) {
      const alertUserIds = await getUserIdsByRoleAndOffice(officeId, ['PROCURER', 'PACKER'], userId);
      const alertTitle = newStockCount === 0 ? 'Out of stock alert' : 'Low stock alert';
      const alertDesc = newStockCount === 0
        ? `Item "${item.name}" is out of stock and requires immediate replenishment`
        : `Item "${item.name}" is below threshold (${newStockCount}/${item.lowStockThreshold} units)`;
      await createMultipleNotifications(alertUserIds, alertTitle, alertDesc);
    }

    res.status(201).json(result);
  } catch (error) {
    console.error('Error creating stock movement:', error);
    res.status(500).json({
      error: `Failed to create stock movement: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};

// Retrieve all stock movements for the procurer's office
export const getAllStockMovements = async (req: Request, res: Response) => {
  try {
    const officeId = req.user.officeId;
    const itemIdStr = getQueryParam(req.query.itemId);
    const movementType = getQueryParam(req.query.movementType);
    const startDateStr = getQueryParam(req.query.startDate);
    const endDateStr = getQueryParam(req.query.endDate);

    type StockMovementWhereInput = {
      officeId: number;
      itemId?: number;
      deletedAt?: null;
      movementType?: {
        name?: string;
      };
      createdAt?: {
        gte?: Date;
        lte?: Date;
      };
    };

    const whereClause: StockMovementWhereInput = {
      officeId: officeId!,
      deletedAt: null, // Exclude soft-deleted stock movements
    };


    if (itemIdStr) {
      const parsed = parseInt(itemIdStr, 10);
      if (!isNaN(parsed)) whereClause.itemId = parsed;
    }


    if (movementType) {
      whereClause.movementType = {
        name: movementType,
      };
    }


    if (startDateStr || endDateStr) {
      whereClause.createdAt = {};
      if (startDateStr) {
        whereClause.createdAt.gte = new Date(startDateStr);
      }
      if (endDateStr) {
        whereClause.createdAt.lte = new Date(endDateStr);
      }
    }

    const stockMovements = await prisma.stockMovement.findMany({
      where: whereClause,
      include: {
        item: {
          select: {
            id: true,
            name: true,
            stockCount: true,
          },
        },
        movementType: {
          select: {
            id: true,
            name: true,
          },
        },
        user: {
          select: {
            id: true,
            microsoftId: true,
          },
        },
        task: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({
      data: stockMovements,
      count: stockMovements.length,
    });
  } catch (error) {
    console.error('Error retrieving stock movements:', error);
    res.status(500).json({
      error: `Failed to retrieve stock movements: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};

// Update a stock movement (creates a new version, marks old one as replaced)
export const updateStockMovement = async (req: Request, res: Response) => {
  try {
    const userId = req.user.id;
    const officeId = req.user.officeId;
    const stockMovementId = parseInt(getQueryParam(req.params.id), 10);

    if (!officeId) {
      return res.status(400).json({
        error: 'User office ID is missing. Please ensure you are assigned to an office.',
      });
    }

    if (isNaN(stockMovementId)) {
      return res.status(400).json({
        error: 'Invalid stock movement ID',
      });
    }

    const allowedFields = ['quantity', 'notes', 'movementTypeName'];
    const providedFields = Object.keys(req.body);
    const invalidFields = providedFields.filter(field => !allowedFields.includes(field));

    if (invalidFields.length > 0) {
      return res.status(400).json({
        error: `Invalid field(s) provided: ${invalidFields.join(', ')}. Allowed fields are: ${allowedFields.join(', ')}`,
      });
    }

    // Check if stock movement can be modified
    const checkResult = await canModifyStockMovement(stockMovementId, userId, officeId);
    if (!checkResult.canModify) {
      return res.status(403).json({ error: checkResult.error });
    }

    // Get the original stock movement with full details
    const originalMovement = await prisma.stockMovement.findUnique({
      where: { id: stockMovementId },
      include: {
        movementType: true,
        item: {
          select: { id: true, name: true, stockCount: true, lowStockThreshold: true },
        },
      },
    });

    if (!originalMovement) {
      return res.status(404).json({ error: 'Stock movement not found' });
    }

    const { quantity, notes, movementTypeName } = req.body;

    // Validate new values
    let newQuantity = originalMovement.quantity;
    if (quantity !== undefined) {
      const parsedQuantity = parseInt(quantity);
      if (isNaN(parsedQuantity) || parsedQuantity <= 0) {
        return res.status(400).json({
          error: 'quantity must be a positive integer',
        });
      }
      newQuantity = parsedQuantity;
    }

    let newMovementTypeId = originalMovement.movementTypeId;
    let newMovementType = originalMovement.movementType;
    if (movementTypeName) {
      const movementType = await prisma.movementTypeEnum.findUnique({
        where: { name: movementTypeName },
      });

      if (!movementType) {
        return res.status(400).json({
          error: `Movement type "${movementTypeName}" not found`,
        });
      }
      newMovementTypeId = movementType.id;
      newMovementType = movementType;
    }

    const newNotes = notes !== undefined ? notes : originalMovement.notes;

    // Calculate stock adjustments
    const wasPositive = originalMovement.movementType.name === 'REPLENISHMENT' ||
                       originalMovement.movementType.name === 'RETURN' ||
                       originalMovement.movementType.name === 'NEW_ITEM';

    const isPositive = newMovementType.name === 'REPLENISHMENT' ||
                      newMovementType.name === 'RETURN' ||
                      newMovementType.name === 'NEW_ITEM';

    // Revert the original movement's effect on stock
    let currentStock = originalMovement.item.stockCount;
    if (wasPositive) {
      currentStock -= originalMovement.quantity;
    } else {
      currentStock += originalMovement.quantity;
    }

    // Apply the new movement's effect
    let newStockCount = currentStock;
    if (isPositive) {
      newStockCount += newQuantity;
    } else {
      newStockCount -= newQuantity;
      if (newStockCount < 0) {
        return res.status(400).json({
          error: 'Insufficient stock. Cannot withdraw more than available.',
        });
      }
    }

    // Create new version and update relationships
    const result = await prisma.$transaction(async (tx: any) => {
      // Create the new version
      const newMovement = await tx.stockMovement.create({
        data: {
          itemId: originalMovement.itemId,
          movementTypeId: newMovementTypeId,
          quantity: newQuantity,
          notes: newNotes,
          userId: originalMovement.userId,
          officeId: originalMovement.officeId,
          taskId: originalMovement.taskId,
          createdBy: userId,
        },
        include: {
          item: {
            select: {
              id: true,
              name: true,
              stockCount: true,
            },
          },
          movementType: {
            select: {
              id: true,
              name: true,
            },
          },
          user: {
            select: {
              id: true,
              microsoftId: true,
            },
          },
          task: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      // Mark the original as replaced
      await tx.stockMovement.update({
        where: { id: stockMovementId },
        data: { replacedById: newMovement.id },
      });

      // Update item stock count
      await tx.item.update({
        where: { id: originalMovement.itemId },
        data: { stockCount: newStockCount },
      });

      return newMovement;
    });

    // Notify PROCURERs in the office (excluding updater)
    const procurerIds = await getUserIdsByRoleAndOffice(officeId, ['PROCURER'], userId);
    await createMultipleNotifications(
      procurerIds,
      'Stock movement updated',
      `Movement for "${originalMovement.item.name}" has been corrected`
    );

    // Low stock alert - notify both PROCURERs and PACKERs
    if (newStockCount <= originalMovement.item.lowStockThreshold) {
      const alertUserIds = await getUserIdsByRoleAndOffice(officeId, ['PROCURER', 'PACKER'], userId);
      const alertTitle = newStockCount === 0 ? 'Out of stock alert' : 'Low stock alert';
      const alertDesc = newStockCount === 0
        ? `Item "${originalMovement.item.name}" is out of stock and requires immediate replenishment`
        : `Item "${originalMovement.item.name}" is below threshold (${newStockCount}/${originalMovement.item.lowStockThreshold} units)`;
      await createMultipleNotifications(alertUserIds, alertTitle, alertDesc);
    }

    res.json(result);
  } catch (error) {
    console.error('Error updating stock movement:', error);
    res.status(500).json({
      error: `Failed to update stock movement: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};

// Soft delete a stock movement (marks as deleted, preserves audit trail)
export const deleteStockMovement = async (req: Request, res: Response) => {
  try {
    const userId = req.user.id;
    const officeId = req.user.officeId;
    const stockMovementId = parseInt(getQueryParam(req.params.id), 10);

    if (!officeId) {
      return res.status(400).json({
        error: 'User office ID is missing. Please ensure you are assigned to an office.',
      });
    }

    if (isNaN(stockMovementId)) {
      return res.status(400).json({
        error: 'Invalid stock movement ID',
      });
    }

    // Check if stock movement can be modified
    const checkResult = await canModifyStockMovement(stockMovementId, userId, officeId);
    if (!checkResult.canModify) {
      return res.status(403).json({ error: checkResult.error });
    }

    // Get the stock movement with full details
    const movement = await prisma.stockMovement.findUnique({
      where: { id: stockMovementId },
      include: {
        movementType: true,
        item: {
          select: { id: true, name: true, stockCount: true, lowStockThreshold: true },
        },
      },
    });

    if (!movement) {
      return res.status(404).json({ error: 'Stock movement not found' });
    }

    // Calculate stock adjustment (revert the movement's effect)
    const wasPositive = movement.movementType.name === 'REPLENISHMENT' ||
                       movement.movementType.name === 'RETURN' ||
                       movement.movementType.name === 'NEW_ITEM';

    let newStockCount = movement.item.stockCount;
    if (wasPositive) {
      newStockCount -= movement.quantity;
      if (newStockCount < 0) {
        return res.status(400).json({
          error: 'Cannot delete this movement: would result in negative stock',
        });
      }
    } else {
      newStockCount += movement.quantity;
    }

    // Mark as deleted and update stock
    const result = await prisma.$transaction(async (tx: any) => {
      // Soft delete the movement
      const deletedMovement = await tx.stockMovement.update({
        where: { id: stockMovementId },
        data: {
          deletedAt: new Date(),
          deletedBy: userId,
        },
        include: {
          item: {
            select: {
              id: true,
              name: true,
              stockCount: true,
            },
          },
          movementType: {
            select: {
              id: true,
              name: true,
            },
          },
          user: {
            select: {
              id: true,
              microsoftId: true,
            },
          },
          task: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      // Update item stock count
      await tx.item.update({
        where: { id: movement.itemId },
        data: { stockCount: newStockCount },
      });

      return deletedMovement;
    });

    // Notify PROCURERs in the office (excluding deleter)
    const procurerIds = await getUserIdsByRoleAndOffice(officeId, ['PROCURER'], userId);
    await createMultipleNotifications(
      procurerIds,
      'Stock movement deleted',
      `Movement for "${movement.item.name}" has been reversed`
    );

    // Low stock alert - notify both PROCURERs and PACKERs
    if (newStockCount <= movement.item.lowStockThreshold) {
      const alertUserIds = await getUserIdsByRoleAndOffice(officeId, ['PROCURER', 'PACKER'], userId);
      const alertTitle = newStockCount === 0 ? 'Out of stock alert' : 'Low stock alert';
      const alertDesc = newStockCount === 0
        ? `Item "${movement.item.name}" is out of stock and requires immediate replenishment`
        : `Item "${movement.item.name}" is below threshold (${newStockCount}/${movement.item.lowStockThreshold} units)`;
      await createMultipleNotifications(alertUserIds, alertTitle, alertDesc);
    }

    res.json(result);
  } catch (error) {
    console.error('Error deleting stock movement:', error);
    res.status(500).json({
      error: `Failed to delete stock movement: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};
