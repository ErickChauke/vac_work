import prisma from "../config/prisma";

export async function createDeliveryContent(
    taskId: number,
    itemId: number,
    plannedQuantity: number,
    userId: number 
) {
    return prisma.deliveryContent.create({
        data: {
            taskId,
            itemId,
            plannedQuantity,
            createdBy: userId,
            status: "PENDING",
        },
        include: {
            item: true,
            task: true,
            creator: true
        }
    });
}

export async function getDeliveryContents(taskId: number) {
    return prisma.deliveryContent.findMany({
        where: {
            taskId,
            deletedAt: null,
        },
        include: {
            item: true,
            creator: true,
        },
        orderBy: { createdAt: "asc" },
    });
}

export async function getDeliveryContentById(id: number){
    return prisma.deliveryContent.findUnique({
        where: { id },
        include: {
            item: true,
            task: true,
            creator: true,
            deleter: true,
        }
    });
}

export async function updateDeliveryContent(
    id: number,
    packedQuantity?: number,
    status?: string,
    plannedQuantity?: number
) {
    return prisma.deliveryContent.update({
        where: { id },
        data: {
            ...(packedQuantity !== undefined && { packedQuantity }),
            ...(status && { status }),
            ...(plannedQuantity !== undefined && { plannedQuantity }),
            updatedAt: new Date(),
        },
        include: {
            item: true,
            task: true,
            creator: true,
        },
    });
}

/**
 * Update delivery content status and create stock movement when packing
 * This handles the full workflow: updates DeliveryContent, Item stock, and creates StockMovement record
 * All changes are atomic via transaction
 */
export async function updateDeliveryContentWithStockMovement(
    id: number,
    packedQuantity?: number,
    status?: string,
    plannedQuantity?: number,
    userId?: number
) {
    // Only create stock movement if status is changing to PACKED and we have a packedQuantity
    if (status === "PACKED" && packedQuantity !== undefined && userId !== undefined) {
        return prisma.$transaction(async (tx: any) => {
            // Get current delivery content and related data
            const deliveryContent = await tx.deliveryContent.findUnique({
                where: { id },
                include: {
                    item: true,
                    task: true,
                },
            });

            if (!deliveryContent) {
                throw new Error("Delivery content not found");
            }

            if (deliveryContent.deletedAt) {
                throw new Error("Cannot pack a deleted delivery content");
            }

            // [FIX] REMOVED Over-Delivery Validation
            // We now allow users to record exactly what they received, even if it exceeds the plan.
            
            // Get REPLENISHMENT movement type
            const replenishmentType = await tx.movementTypeEnum.findUnique({
                where: { name: "REPLENISHMENT" },
                select: { id: true },
            });

            if (!replenishmentType) {
                throw new Error("REPLENISHMENT movement type not found in database");
            }

            // 1. Update DeliveryContent
            const updatedDeliveryContent = await tx.deliveryContent.update({
                where: { id },
                data: {
                    packedQuantity,
                    status,
                    updatedAt: new Date(),
                },
                include: {
                    item: true,
                    task: true,
                    creator: true,
                },
            });

           // 2. Update Item stock count (increase by packedQuantity)
            const newStockCount = deliveryContent.item.stockCount + packedQuantity;
            await tx.item.update({
                where: { id: deliveryContent.itemId },
                data: { stockCount: newStockCount },
            });

            // 3. Create StockMovement record for audit trail
            await tx.stockMovement.create({
                data: {
                    itemId: deliveryContent.itemId,
                    movementTypeId: replenishmentType.id,
                    quantity: packedQuantity,
                    taskId: deliveryContent.taskId,
                    userId,
                    officeId: deliveryContent.item.officeId,
                    createdBy: userId,
                    notes: `Packed via delivery task: ${deliveryContent.task.name}`,
                },
            });

            return updatedDeliveryContent;
        });
    }

    // For non-PACKED status updates, use the simple update
    return prisma.deliveryContent.update({
        where: { id },
        data: {
            ...(packedQuantity !== undefined && { packedQuantity }),
            ...(status && { status }),
            ...(plannedQuantity !== undefined && { plannedQuantity }),
            updatedAt: new Date(),
        },
        include: {
            item: true,
            task: true,
            creator: true,
        },
    });
}

export async function deleteDeliveryContent(id: number, userId: number){
    return prisma.deliveryContent.update({
        where: { id },
        data: {
            deletedAt: new Date(),
            deletedBy: userId,
        },
        include: {
            item: true,
            task: true,
        }
    });
}