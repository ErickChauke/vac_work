//import { Request, Response } from 'express';
import type { Request, Response }from "express";
//import Request from "express";
//import express from "express";
import prisma from '../config/prisma';
//import type { Request, Response, NextFunction } from 'express-serve-static-core';
import { uploadToCloudinary, deleteFromCloudinary } from '../utils/fileUpload';
import {
  validateFields,
  validateRequiredString,
  validateOptionalString,
  validateRequiredInteger,
  validateOptionalInteger,
  validateItemAttributes,
  validateBarcode,
  handleValidationError,
  validateOfficeAccess,
} from '../utils/validation';
import { createMultipleNotifications, getUserIdsByRoleAndOffice } from '../utils/notification';
import { getQueryParam } from '../utils/queryHelper';

function parseOptionalInt(value: any, fieldName: string): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const n = typeof value === 'number' ? value : parseInt(String(value), 10);
  return validateOptionalInteger(n, fieldName);
}

function parseRequiredInt(value: any, fieldName: string): number {
  const n = typeof value === 'number' ? value : parseInt(String(value), 10);
  return validateRequiredInteger(n, fieldName);
}

function parseItemAttributesMaybeJson(value: any) {
  if (value === undefined || value === null || value === '') return undefined;

  // If coming from multipart/form-data, it may be a JSON string
  if (typeof value === 'string') {
    try {
      return validateItemAttributes(JSON.parse(value));
    } catch {
      // If it wasn't JSON, fall through to validation (will likely error)
      return validateItemAttributes(value);
    }
  }

  return validateItemAttributes(value);
}

export const createItem = async (req: Request, res: Response) => {
  try {
    const userId: number = req.user.id;
    const officeId = validateOfficeAccess(req.user.officeId);

    const allowedFields = [
      'name',
      'barcode',
      'itemTypeName',
      'lowStockThreshold',
      'initialStockCount',
      'itemAttributes',
      'perishable',
      'price'
    ];
    validateFields(req.body, allowedFields);

    const name = validateRequiredString(req.body.name, 'name');
    const barcode = validateBarcode(req.body.barcode, 'barcode');
    const itemTypeName = validateRequiredString(req.body.itemTypeName, 'itemTypeName');
    const price = req.body.price ? parseFloat(req.body.price) : null;

    const lowStockThreshold = parseRequiredInt(req.body.lowStockThreshold, 'lowStockThreshold');
    const initialStockCount = parseOptionalInt(req.body.initialStockCount, 'initialStockCount');

    // Parse perishable field (comes as string 'true' or 'false' in form data)
    const perishable = req.body.perishable === 'true';

    // Parse itemAttributes JSON string if present
    const itemAttributesInput = parseItemAttributesMaybeJson(req.body.itemAttributes);

    const itemType = await prisma.itemType.findFirst({
      where: { name: itemTypeName },
      select: { id: true },
    });

    if (!itemType) {
      res.status(404).json({
        error: `Item type with name "${itemTypeName}" not found.`,
      });
      return;
    }

    const itemTypeId = itemType.id;

    let itemAttributesForDb: Array<{ itemTypeAttributeId: number; value: string }> = [];

    if (itemAttributesInput && itemAttributesInput.length > 0) {
      const attributeNames = itemAttributesInput.map(
        (a: { itemTypeAttributeName: string; value: string }) => a.itemTypeAttributeName
      );

      const itemTypeAttributes = await prisma.itemTypeAttribute.findMany({
        where: {
          itemTypeId: itemTypeId,
          name: { in: attributeNames },
        },
        select: { id: true, name: true },
      });

      const attributeMap = new Map<string, number>(itemTypeAttributes.map((attr: any) => [attr.name, attr.id]));

      const missingAttributes = attributeNames.filter((n: string) => !attributeMap.has(n));
      if (missingAttributes.length > 0) {
        res.status(404).json({
          error: `Item type attribute(s) not found for item type "${itemTypeName}": ${missingAttributes.join(
            ', '
          )}`,
        });
        return;
      }

      itemAttributesForDb = itemAttributesInput.map(
        (a: { itemTypeAttributeName: string; value: string }) => ({
          itemTypeAttributeId: attributeMap.get(a.itemTypeAttributeName)!,
          value: a.value,
        })
      );
    }

    const initialQuantity =
      typeof initialStockCount === 'number' && initialStockCount > 0 ? initialStockCount : 0;

    // Check barcode uniqueness
    const barcodeExists = await prisma.item.findFirst({
      where: { barcode, officeId, deletedAt: null },
      select: { id: true, name: true },
    });
    if (barcodeExists) {
      res.status(409).json({
        error: `Barcode "${barcode}" already exists in this office (used by item: "${barcodeExists.name}")`
      });
      return;
    }

    const existing = await prisma.item.findFirst({
      where: { name, officeId, deletedAt: null },
      select: { id: true },
    });
    if (existing) {
      res.status(409).json({ error: `Item with name "${name}" already exists in this office` });
      return;
    }

    // Handle optional image upload
    let imageUrl: string | undefined;
    let imagePublicId: string | undefined;

    if (req.file) {
      try {
        const uploadResult = await uploadToCloudinary(req.file.buffer);
        imageUrl = uploadResult.secure_url;
        imagePublicId = uploadResult.public_id;
      } catch (error) {
        console.error('Cloudinary upload failed:', error);
        res.status(500).json({ error: 'Failed to upload image. Please try again.' });
        return;
      }
    }

    try {
      await prisma.$transaction(async (tx: any) => {
        const item = await tx.item.create({
          data: {
            name,
            barcode,
            price,
            itemTypeId: itemTypeId,
            lowStockThreshold,
            stockCount: initialQuantity,
            officeId,
            createdBy: userId,
            imageUrl: imageUrl || null,
            imagePublicId: imagePublicId || null,
            perishable,
          },
        });

        if (itemAttributesForDb.length > 0) {
          await tx.itemAttribute.createMany({
            data: itemAttributesForDb.map((a) => ({
              itemId: item.id,
              itemTypeAttributeId: a.itemTypeAttributeId,
              value: a.value,
            })),
            skipDuplicates: true,
          });
        }

        // Only create NEW_ITEM stock movement if there's initial stock
        if (initialQuantity > 0) {
          const newItemMovementType = await tx.movementTypeEnum.findFirst({
            where: { name: 'NEW_ITEM' },
            select: { id: true },
          });

          if (newItemMovementType) {
            await tx.stockMovement.create({
              data: {
                itemId: item.id,
                movementTypeId: newItemMovementType.id,
                quantity: initialQuantity,
                userId: userId,
                officeId,
                createdBy: userId,
              },
            });
          }
        }
      });
    } catch (error) {
      // If database transaction fails, clean up uploaded image (only safe on create)
      if (imagePublicId) {
        await deleteFromCloudinary(imagePublicId);
      }
      throw error;
    }

    // Notify PROCURERs in the office (excluding creator)
    const procurerIds = await getUserIdsByRoleAndOffice(officeId, ['PROCURER'], userId);
    await createMultipleNotifications(
      procurerIds,
      'New item created',
      `Item "${name}" (${itemTypeName}) has been added to inventory`
    );

    res.status(201).json({});
  } catch (error) {
    handleValidationError(error, res, 'Error creating item');
  }
};

export const updateItem = async (req: Request, res: Response) => {
  try {
    const itemId: number = parseInt(getQueryParam(req.params.id), 10);
    const userId: number = req.user.id;
    const officeId = validateOfficeAccess(req.user.officeId);


    const allowedFields = ['name', 'barcode', 'itemAttributes', 'lowStockThreshold', 'stockCount', 'price'];
    validateFields(req.body, allowedFields);

    const name = validateOptionalString(req.body.name, 'name');
    const barcode = validateBarcode(req.body.barcode, 'barcode');
    const lowStockThreshold = validateOptionalInteger(req.body.lowStockThreshold, 'lowStockThreshold');
    const stockCount = validateOptionalInteger(req.body.stockCount, 'stockCount');
    const itemAttributes = validateItemAttributes(req.body.itemAttributes);
    const price = req.body.price !== undefined ? parseFloat(req.body.price) : undefined;

    if (!itemId) {
      res.status(400).json({ error: 'Item ID is missing in request path' });
      return;
    }

    const existingItem = await prisma.item.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        officeId: true,
        name: true,
        barcode: true,
        deletedAt: true,
        itemTypeId: true,
        imagePublicId: true,
      },
    });

    if (!existingItem) {
      res.status(404).json({ error: `Item with ID ${itemId} not found` });
      return;
    }
    if (existingItem.officeId !== officeId) {
      res.status(403).json({ error: `Access denied: Item ${itemId} does not belong to your office` });
      return;
    }
    if (existingItem.deletedAt) {
      res.status(404).json({ error: `Item "${existingItem.name}" (ID: ${itemId}) has been deleted` });
      return;
    }

    // Check barcode uniqueness if being updated
    if (barcode && barcode !== existingItem.barcode) {
      const barcodeExists = await prisma.item.findFirst({
        where: { barcode, officeId, deletedAt: null },
        select: { id: true, name: true }
      });
      if (barcodeExists) {
        res.status(409).json({
          error: `Barcode "${barcode}" already exists in this office (used by item: "${barcodeExists.name}")`
        });
        return;
      }
    }

    if (name && name !== existingItem.name) {
      const dup = await prisma.item.findFirst({
        where: { name, officeId, deletedAt: null },
        select: { id: true },
      });
      if (dup) {
        res
          .status(409)
          .json({ error: `Another item with name "${name}" already exists in this office` });
        return;
      }
    }

    // If an image is included, upload and overwrite the existing image (stable publicId)
    let newImageUrl: string | undefined;
    let newImagePublicId: string | undefined;

    if (req.file) {
      try {
        const stablePublicId =
          existingItem.imagePublicId || `sms/items/item-${itemId}`;

        // Overwrite to avoid duplicates
        const uploadResult = await uploadToCloudinary(req.file.buffer, {
          publicId: stablePublicId,
          overwrite: true,
        } as any);

        newImageUrl = uploadResult.secure_url;
        newImagePublicId = uploadResult.public_id;
      } catch (error) {
        console.error('Cloudinary upload failed:', error);
        res.status(500).json({ error: 'Failed to upload image. Please try again.' });
        return;
      }
    }

    let itemAttributesData: Array<{ itemTypeAttributeId: number; value: string }> = [];
    if (itemAttributes && itemAttributes.length > 0) {
      const attributeNames = itemAttributes.map(
        (a: { itemTypeAttributeName: string; value: string }) => a.itemTypeAttributeName
      );

      const itemTypeAttributes = await prisma.itemTypeAttribute.findMany({
        where: {
          itemTypeId: existingItem.itemTypeId,
          name: { in: attributeNames },
        },
        select: { id: true, name: true },
      });

      const attributeMap = new Map<string, number>(itemTypeAttributes.map((attr: any) => [attr.name, attr.id]));

      const missingAttributes = attributeNames.filter((n: string) => !attributeMap.has(n));
      if (missingAttributes.length > 0) {
        res.status(404).json({
          error: `Item type attribute(s) not found for this item's type: ${missingAttributes.join(
            ', '
          )}`,
        });
        return;
      }

      itemAttributesData = itemAttributes.map(
        (a: { itemTypeAttributeName: string; value: string }) => ({
          itemTypeAttributeId: attributeMap.get(a.itemTypeAttributeName)!,
          value: a.value,
        })
      );
    }

    await prisma.$transaction(async (tx: any) => {
      await tx.item.update({
        where: { id: itemId },
        data: {
          ...(name !== undefined ? { name } : {}),
          barcode, // Barcode is now required for updates
          ...(lowStockThreshold !== undefined ? { lowStockThreshold } : {}),
          ...(stockCount !== undefined ? { stockCount } : {}),
          ...(price !== undefined ? { price } : {}),
          ...(newImageUrl !== undefined ? { imageUrl: newImageUrl } : {}),
          ...(newImagePublicId !== undefined ? { imagePublicId: newImagePublicId } : {}),
        },
      });

      if (itemAttributes !== undefined) {
        await tx.itemAttribute.deleteMany({ where: { itemId } });
        if (itemAttributesData.length > 0) {
          await tx.itemAttribute.createMany({
            data: itemAttributesData.map((a) => ({
              itemId,
              itemTypeAttributeId: a.itemTypeAttributeId,
              value: a.value,
            })),
            skipDuplicates: true,
          });
        }
      }
    });

    const updatedItem = await prisma.item.findUnique({
      where: { id: itemId },
      include: {
        itemType: true,
        itemAttributes: {
          include: {
            itemTypeAttribute: true,
          },
        },
      },
    });

    // Notify PROCURERs in the office (excluding updater)
    const procurerIds = await getUserIdsByRoleAndOffice(officeId, ['PROCURER'], userId);
    await createMultipleNotifications(
      procurerIds,
      'Item updated',
      `Item "${existingItem.name}" has been updated`
    );

    res.status(200).json(updatedItem);
  } catch (error) {
    handleValidationError(error, res, 'Error updating item');
  }
};

export const deleteItem = async (req: Request, res: Response) => {
  try {
    const itemId: number = parseInt(getQueryParam(req.params.id), 10);
    const userId: number = req.user.id;
    const officeId = validateOfficeAccess(req.user.officeId);

    if (!itemId) {
      res.status(400).json({ error: 'Item ID is missing in request path' });
      return;
    }

    const item = await prisma.item.findUnique({
      where: { id: itemId },
      select: { id: true, officeId: true, name: true },
    });

    if (!item) {
      res.status(404).json({ error: `Item with ID ${itemId} not found` });
      return;
    }
    if (item.officeId !== officeId) {
      res.status(403).json({ error: `Access denied: Item ${itemId} does not belong to your office` });
      return;
    }
    const notDeleted = await (prisma as any).item.count({ where: { id: itemId, deletedAt: null } });
    if (notDeleted === 0) {
      res
        .status(400)
        .json({ error: `Item "${item.name}" (ID: ${itemId}) has already been deleted` });
      return;
    }

    await prisma.item.update({
      where: { id: itemId },
      data: { deletedAt: new Date(), deletedBy: userId },
    });

    // Notify PROCURERs in the office (excluding deleter)
    const procurerIds = await getUserIdsByRoleAndOffice(officeId, ['PROCURER'], userId);
    await createMultipleNotifications(
      procurerIds,
      'Item deleted',
      `Item "${item.name}" has been removed from inventory`
    );

    res.status(200).json({});
  } catch (error) {
    handleValidationError(error, res, 'Error deleting item');
  }
};

// Retrieve all items in the procurer's office
export const getItemsByOffice = async (req: Request, res: Response) => {
  try {
    const officeId = validateOfficeAccess(req.user.officeId);

    const lowStockOnly = getQueryParam(req.query.lowStockOnly) || "false";
    const barcode = getQueryParam(req.query.barcode);
    const search = getQueryParam(req.query.search);

    // If exact barcode provided, use optimized single-item lookup
    if (barcode && barcode.trim()) {
      const item = await findItemByBarcode(barcode, officeId);

      if (!item) {
        res.status(404).json({
          error: `Item with barcode "${barcode}" not found in your office`,
        });
        return;
      }

      res.json({
        data: [item], // Return as array for consistent response format
        count: 1,
      });
      return;
    }

    type ItemWhereInput = {
      officeId: number;
      stockCount?: {
        lte: number;
      };
      deletedAt?: null;
      OR?: Array<{
        name?: { contains: string; mode: "insensitive" };
        barcode?: { contains: string; mode: "insensitive" };
      }>;
    };

    const whereClause: ItemWhereInput = {
      officeId: officeId!,
      deletedAt: null,
    };

    // Add search filter for name and barcode
    if (search && typeof search === "string" && search.trim()) {
      const searchTerm = search.trim();
      whereClause.OR = [
        { name: { contains: searchTerm, mode: "insensitive" } },
        { barcode: { contains: searchTerm, mode: "insensitive" } },
      ];
    }

    const items = await prisma.item.findMany({
      where: whereClause,
      include: {
        itemType: true,
        itemAttributes: {
          include: {
            itemTypeAttribute: true,
          },
        },
      },
      orderBy: [{ stockCount: 'asc' }, { name: 'asc' }],
    });

    let filteredItems = items;
    if (lowStockOnly === 'true') {
      filteredItems = items.filter((item: any) => item.stockCount <= item.lowStockThreshold);
    }

    res.json({
      data: filteredItems,
      count: filteredItems.length,
    });
  } catch (error) {
    handleValidationError(error, res, 'Error retrieving items');
  }
};

/**
 * Get item by barcode (dedicated endpoint)
 * GET /items/barcode/:barcode
 */
export const getItemByBarcode = async (req: Request, res: Response) => {
  try {
    const officeId = validateOfficeAccess(req.user.officeId);
    const barcode = validateRequiredString(req.params.barcode, 'barcode');

    const item = await findItemByBarcode(barcode, officeId);

    if (!item) {
      res.status(404).json({
        error: `Item with barcode "${barcode}" not found in your office`
      });
      return;
    }

    res.json(item);
  } catch (error) {
    handleValidationError(error, res, 'Error retrieving item by barcode');
  }
};

// Update low stock threshold for an item
export const updateItemThreshold = async (req: Request, res: Response) => {
  try {
    const id = parseInt(getQueryParam(req.params.id), 10);
    const officeId = validateOfficeAccess(req.user.officeId);

    const lowStockThreshold = validateRequiredInteger(req.body.lowStockThreshold, 'lowStockThreshold');

    const existingItem = await prisma.item.findUnique({
      where: { id },
    });

    if (!existingItem || existingItem.officeId !== officeId) {
      return res.status(404).json({
        error: `Item with ID ${id} not found in your office`,
      });
    }

    const updatedItem = await prisma.item.update({
      where: { id },
      data: { lowStockThreshold },
      include: {
        itemType: true,
        itemAttributes: {
          include: {
            itemTypeAttribute: true,
          },
        },
      },
    });

    res.status(200).json(updatedItem);
  } catch (error) {
    handleValidationError(error, res, 'Error updating low stock threshold');
  }
};

export const getItemTypes = async (req: Request, res: Response) => {
  try {
    const itemTypes = await prisma.itemType.findMany({
      select: {
        id: true,
        name: true,
      },
      orderBy: {
        name: 'asc',
      },
    });

    res.status(200).json(itemTypes);
  } catch (error) {
    handleValidationError(error, res, 'Error fetching item types');
  }
};

// Get item type attributes with their valid values (for LOOKUP types)
export const getItemTypeAttributes = async (req: Request, res: Response) => {
  try {
    const itemTypeId = parseInt(getQueryParam(req.params.id), 10);

    if (!itemTypeId) {
      res.status(400).json({ error: 'Item type ID is missing in request path' });
      return;
    }

    const itemType = await prisma.itemType.findUnique({
      where: { id: itemTypeId },
      select: { id: true, name: true },
    });

    if (!itemType) {
      res.status(404).json({ error: `Item type with ID ${itemTypeId} not found` });
      return;
    }

    const attributes = await prisma.itemTypeAttribute.findMany({
      where: {
        itemTypeId: itemTypeId,
      },
      include: {
        dataType: true,
        itemTypeAttributeValues: {
          orderBy: {
            value: 'asc',
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    });

    res.json({
      data: attributes,
      count: attributes.length,
    });
  } catch (error) {
    handleValidationError(error, res, 'Error retrieving item type attributes');
  }
};

/**
 * Find item by barcode within a specific office
 * @param barcode - Barcode to search (case-insensitive)
 * @param officeId - Office ID for tenant isolation
 * @returns Item with relations or null
 */
export const findItemByBarcode = async (
  barcode: string,
  officeId: number
) => {
  const normalizedBarcode = barcode.toUpperCase();

  return await prisma.item.findFirst({
    where: {
      barcode: normalizedBarcode,
      officeId,
      deletedAt: null, // Exclude soft-deleted items
    },
    include: {
      itemType: true,
      itemAttributes: {
        include: {
          itemTypeAttribute: true,
        },
      },
    },
  });
};

/**
 * Check if barcode is unique within an office
 * @param barcode - Barcode to check
 * @param officeId - Office ID for tenant isolation
 * @param excludeItemId - Optional item ID to exclude (for updates)
 * @returns True if available, false if exists
 */
export const isBarcodeUnique = async (
  barcode: string,
  officeId: number,
  excludeItemId?: number
): Promise<boolean> => {
  const normalizedBarcode = barcode.toUpperCase();

  const existing = await prisma.item.findFirst({
    where: {
      barcode: normalizedBarcode,
      officeId,
      deletedAt: null,
      ...(excludeItemId ? { id: { not: excludeItemId } } : {}),
    },
    select: { id: true },
  });

  return !existing;
};