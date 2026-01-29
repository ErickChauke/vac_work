import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { getUserFromGraph } from '../utils/graphApi';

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
  expected: number; // Expected closing balance for the week
  actual: number; // Actual stock count (shown after Friday for comparison)
  details?: HistoryDetail[];
}

/**
 * Fetch history data for items with stock movements
 * Optionally filter by supplier and/or date range
 */
export const getHistory = async (req: Request, res: Response) => {
  try {
    const userId = req.user.id;
    const officeId = req.user.officeId;

    console.log('🔍 History API called:');
    console.log(`  - userId: ${userId}`);
    console.log(`  - officeId: ${officeId}`);
    console.log(`  - query params:`, req.query);

    if (!officeId) {
      console.error('❌ Office ID is missing for user:', userId);
      return res.status(400).json({
        error: 'User office ID is missing',
      });
    }

    const { supplierId, startDate, endDate } = req.query;

    // Build date filters
    const dateFilter: any = {};
    if (startDate && typeof startDate === 'string') {
      dateFilter.gte = new Date(startDate);
    }
    if (endDate && typeof endDate === 'string') {
      dateFilter.lte = new Date(endDate);
    }

    console.log('  - dateFilter:', Object.keys(dateFilter).length > 0 ? dateFilter : 'none');

    // Fetch all items from the user's office
    const items = await prisma.item.findMany({
      where: {
        officeId,
        deletedAt: null,
      },
      include: {
        itemType: true,
        stockMovements: {
          where: {
            officeId, // Ensure stock movements are from the same office
            deletedAt: null,
            ...(Object.keys(dateFilter).length > 0 && { createdAt: dateFilter }),
          },
          include: {
            movementType: true,
            creator: true,
            task: {
              include: {
                supplier: true,
              },
            },
          },
          orderBy: {
            createdAt: 'asc',
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    });

    // Fetch the latest stock take for each item to get the most recent closing balance
    // Get today's date and the start of the current week (Monday)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const currentDayOfWeek = today.getDay(); // 0=Sunday, 1=Monday, ..., 5=Friday
    const daysToSubtract = currentDayOfWeek === 0 ? 6 : currentDayOfWeek - 1; // Get to Monday
    const weekStart = new Date(today);
    weekStart.setDate(weekStart.getDate() - daysToSubtract);

    // Fetch the most recent stock take items for the current week
    const latestStockTakes = await prisma.stockTakeItem.findMany({
      where: {
        item: {
          officeId,
        },
        stockTake: {
          dateEnd: {
            gte: weekStart,
          },
        },
      },
      include: {
        stockTake: {
          select: {
            dateEnd: true,
          },
        },
      },
      orderBy: {
        stockTake: {
          dateEnd: 'desc',
        },
      },
    });

    // Create a map of itemId -> latest stock take for quick lookup
    // (Only keep the first/latest entry per item)
    const latestStockTakeMap = new Map<number, typeof latestStockTakes[0]>();
    latestStockTakes.forEach((sti) => {
      if (!latestStockTakeMap.has(sti.itemId)) {
        latestStockTakeMap.set(sti.itemId, sti);
      }
    });

    console.log(`📊 Found ${latestStockTakeMap.size} items with recent stock takes`);

    // Debug logging
    console.log('📊 History query results:');
    console.log(`  - Total items found: ${items.length}`);
    console.log(`  - Items with movements: ${items.filter(i => i.stockMovements.length > 0).length}`);
    items.forEach(item => {
      if (item.stockMovements.length > 0) {
        console.log(`  - ${item.name}: ${item.stockMovements.length} movements`);
      }
    });

    // Collect unique user IDs from all movements
    const uniqueUserIds = new Set<string>();
    items.forEach(item => {
      item.stockMovements.forEach((movement: any) => {
        if (movement.creator?.microsoftId) {
          uniqueUserIds.add(movement.creator.microsoftId);
        }
      });
    });

    // Fetch user display names from Graph API in parallel
    console.log('👥 Fetching user display names for', uniqueUserIds.size, 'users');
    const userDisplayNames = new Map<string, string>();

    // Fetch all users in parallel for better performance
    const userFetchPromises = Array.from(uniqueUserIds).map(async (microsoftId) => {
      try {
        const userData = await getUserFromGraph(microsoftId);
        const displayName = userData.firstName && userData.lastName
          ? `${userData.firstName} ${userData.lastName}`.trim()
          : userData.firstName || userData.lastName || userData.email || 'Unknown User';
        console.log(`✅ User fetched: ${microsoftId.substring(0, 8)}... -> ${displayName}`);
        return { microsoftId, displayName };
      } catch (error) {
        console.error(`❌ Failed to fetch user ${microsoftId.substring(0, 8)}... from Graph API:`, error instanceof Error ? error.message : error);
        // Return a friendly name instead of the UUID
        return { microsoftId, displayName: 'Unknown User' };
      }
    });

    // Wait for all user fetches to complete
    const userResults = await Promise.all(userFetchPromises);
    userResults.forEach(({ microsoftId, displayName }) => {
      userDisplayNames.set(microsoftId, displayName);
    });

    // Transform to history items
    const historyItems: HistoryItem[] = items
      .filter((item) => item.stockMovements.length > 0) // Only include items with movements
      .map((item: any) => {
        // Get supplier from the first movement's task that has a supplier; handle case where no supplier exists
        const supplier = item.stockMovements
          .find((m: any) => m.task?.supplier?.name)?.task?.supplier?.name || 'Unknown';

        // Group movements by day of week
        const movementsByDay: Record<string, HistoryDetail[]> = {
          mon: [],
          tue: [],
          wed: [],
          thu: [],
          fri: [],
        };

        const dayMap: Record<number, string> = {
          1: 'mon', // Monday
          2: 'tue', // Tuesday
          3: 'wed', // Wednesday
          4: 'thu', // Thursday
          5: 'fri', // Friday
        };

        const dailyDeltas: Record<string, number> = {
          mon: 0,
          tue: 0,
          wed: 0,
          thu: 0,
          fri: 0,
        };

        // Calculate opening stock by subtracting all movements from current stock
        let totalMovement = 0;
        item.stockMovements.forEach((movement: any) => {
          const isAdded = ['REPLENISHMENT', 'NEW_ITEM', 'RETURN'].includes(
            movement.movementType.name
          );
          const qty = isAdded ? movement.quantity : -movement.quantity;
          totalMovement += qty;
        });
        const openingStock = item.stockCount - totalMovement;

        // Process movements
        item.stockMovements.forEach((movement: any) => {
          const dayOfWeek = movement.createdAt.getDay();
          const dayKey = dayMap[dayOfWeek];

          if (dayKey) {
            // Determine action: Added (REPLENISHMENT, NEW_ITEM, RETURN) vs Removed (WITHDRAWAL)
            const isAdded = ['REPLENISHMENT', 'NEW_ITEM', 'RETURN'].includes(
              movement.movementType.name
            );
            const action = isAdded ? 'Added' : 'Removed';
            const qty = isAdded ? movement.quantity : -movement.quantity;

            // Get display name for user
            const microsoftId = movement.creator?.microsoftId;
            const displayName = microsoftId
              ? userDisplayNames.get(microsoftId) || 'Unknown'
              : 'Unknown';

            movementsByDay[dayKey].push({
              user: displayName,
              action,
              qty: Math.abs(movement.quantity),
              reason: movement.notes || movement.movementType.name,
              timestamp: movement.createdAt.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
              }),
            });

            dailyDeltas[dayKey] += qty;
          }
        });

        // Calculate daily closing balances by accumulating changes each day
        // Format: previous day's closing + today's added - today's removed
        const monClosing = openingStock + (dailyDeltas.mon || 0);
        const tueClosing = monClosing + (dailyDeltas.tue || 0);
        const wedClosing = tueClosing + (dailyDeltas.wed || 0);
        const thuClosing = wedClosing + (dailyDeltas.thu || 0);
        const friClosing = thuClosing + (dailyDeltas.fri || 0);

        // Expected stock is the Friday closing balance (final balance for the week)
        const expectedStock = friClosing;

        // Determine if we're past Friday (day 5) in the current week
        // Only show actual stock count after Friday
        const today = new Date();
        const currentDayOfWeek = today.getDay(); // 0=Sunday, 5=Friday, 6=Saturday
        const isAfterFriday = currentDayOfWeek === 6 || currentDayOfWeek === 0; // Saturday or Sunday

        // Check if there's a recent stock take for this item
        const latestStockTake = latestStockTakeMap.get(item.id);
        let actualStock: number;

        if (latestStockTake) {
          // If there's a stock take from this week, use its actualStock value
          console.log(`✅ Using stock take data for ${item.name}: actualStock=${latestStockTake.actualStock}`);
          actualStock = latestStockTake.actualStock;
        } else {
          // Fallback: use current stock count if past Friday, otherwise use calculated Friday closing
          actualStock = isAfterFriday ? item.stockCount : friClosing;
        }

        return {
          item: item.name,
          vendor: supplier,
          start: openingStock,
          mon: dailyDeltas.mon || null,
          tue: dailyDeltas.tue || null,
          wed: dailyDeltas.wed || null,
          thu: dailyDeltas.thu || null,
          fri: dailyDeltas.fri || null,
          monClosing,
          tueClosing,
          wedClosing,
          thuClosing,
          friClosing,
          expected: expectedStock,
          actual: actualStock,
          details: Object.values(movementsByDay)
            .flat()
            .sort(
              (a: HistoryDetail, b: HistoryDetail) =>
                new Date(`2000-01-01 ${a.timestamp}`).getTime() -
                new Date(`2000-01-01 ${b.timestamp}`).getTime()
            ),
        };
      });

    // Filter by supplier if provided
    let result = historyItems;
    if (supplierId && supplierId !== 'undefined') {
      result = historyItems.filter(
        (h) => h.vendor?.toLowerCase() === supplierId.toString().toLowerCase()
      );
    }

    console.log('📤 Sending response:');
    console.log(`  - History items count: ${result.length}`);
    if (result.length > 0) {
      console.log(`  - First item: ${result[0].item}`);
    }

    res.json(result);
  } catch (error) {
    console.error('❌ Error fetching history:', error);
    console.error('Error stack:', error instanceof Error ? error.stack : 'No stack trace');
    res.status(500).json({
      error: `Failed to fetch history: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};

/**
 * Get unique vendors/suppliers for filtering
 */
export const getHistoryVendors = async (req: Request, res: Response) => {
  try {
    const officeId = req.user.officeId;

    if (!officeId) {
      return res.status(400).json({
        error: 'User office ID is missing',
      });
    }

    // Get unique suppliers from tasks that have delivery contents
    const suppliers = await prisma.supplier.findMany({
      where: {
        officeId,
        deletedAt: null,
      },
      select: {
        name: true,
      },
      distinct: ['name'],
      orderBy: {
        name: 'asc',
      },
    });

    const vendors = suppliers.map((s) => s.name);
    res.json(vendors);
  } catch (error) {
    console.error('Error fetching history vendors:', error);
    res.status(500).json({
      error: `Failed to fetch vendors: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};
