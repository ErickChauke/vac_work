import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { createMultipleNotifications, getUserIdsByRoleAndOffice } from '../utils/notification';
import { getQueryParam } from '../utils/queryHelper';


export const createTask = async (req: Request, res: Response) => {
  try {
    const userId = req.user.id;
    const officeId = req.user.officeId;


    const allowedFields = ['name', 'description', 'priority', 'startDate', 'endDate', 'rrule', 'supplierId', 'type'];
    const providedFields = Object.keys(req.body);
    const invalidFields = providedFields.filter(field => !allowedFields.includes(field));

    if (invalidFields.length > 0) {
      return res.status(400).json({
        error: `Invalid field(s) provided: ${invalidFields.join(', ')}. Allowed fields are: ${allowedFields.join(', ')}`
      });
    }

    const {
      name,
      description,
      priority,
      startDate,
      endDate,
      rrule,
      supplierId,
      type
    } = req.body;


    if (!name || !startDate || !priority) {
      return res.status(400).json({
        error: 'Name, start date, and priority are required',
      });
    }


    const taskPriority = await prisma.taskPriorityEnum.findUnique({
      where: { name: priority },
      select: { id: true },
    });

    if (!taskPriority) {
      return res.status(400).json({
        error: `Priority "${priority}" not found in database`,
      });
    }

    // Look up task type if provided
    let taskTypeId = null;
    if (type) {
      const taskType = await prisma.taskTypeEnum.findUnique({
        where: { name: type },
        select: { id: true },
      });
      if (!taskType) {
        return res.status(400).json({
          error: `Task type "${type}" not found in database`,
        });
      }
      taskTypeId = taskType.id;
    }

    const task = await prisma.task.create({
      data: {
        name,
        description: description || null,
        priorityId: taskPriority.id,
        typeId: taskTypeId,
        startDate: new Date(startDate),
        endDate: endDate ? new Date(endDate) : null,
        rrule: rrule || null,
        supplierId: supplierId || null,
        createdBy: userId,
        officeId: officeId!,
      },
      include: {
        creator: {
          select: {
            id: true,
            microsoftId: true,
          },
        },
        priority: {
          select: {
            id: true,
            name: true,
          },
        },
        type: {
          select: {
            id: true,
            name: true,
          },
        },
        office: {
          select: {
            id: true,
            name: true,
          },
        },
        stockMovements: {
          include: {
            item: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    // Notify PACKERs in the office (excluding creator)
    const packerIds = await getUserIdsByRoleAndOffice(officeId!, ['PACKER'], userId);
    await createMultipleNotifications(
      packerIds,
      'New task created',
      `Task "${name}" (${priority} priority) has been assigned to your office`
    );

    res.status(201).json(task);
  } catch (error) {
    console.error('Error creating task:', error);
    res.status(500).json({
      error: `Failed to create task: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};

const isTaskCompleted = (task: any): boolean => {
  // 1. Check for Stock Movements
  const hasMovements = task.stockMovements && task.stockMovements.length > 0;
  
  // 2. [FIX] Check for Stock Takes (Solves the "Perfect Stock Take / 0 Discrepancy" bug)
  const hasStockTakes = task.stockTakes && task.stockTakes.length > 0;

  if (!task.rrule && (hasMovements || hasStockTakes)) {
    return true;
  }

  if (task.rrule) {
    const today = new Date().toDateString();
    
    const movementToday = task.stockMovements?.some((movement: any) => {
      const moveDate = new Date(movement.createdAt).toDateString();
      return moveDate === today;
    });

    // [FIX] Check if stock take happened today
    const stockTakeToday = task.stockTakes?.some((st: any) => {
        return new Date(st.createdAt).toDateString() === today;
    });

    if (movementToday || stockTakeToday) {
      return true;
    }
  }

  if (task.rrule && task.endDate) {
    const end = new Date(task.endDate).getTime();
    const now = new Date().getTime();
    if (end < now) {
      return true;
    }
  }

  return false;
};

// Retrieve all tasks for the procurer's office
export const getAllTasks = async (req: Request, res: Response) => {
  try {
    const officeId = req.user.officeId;
    const priority = getQueryParam(req.query.priority);
    const startDate = getQueryParam(req.query.startDate);
    const endDate = getQueryParam(req.query.endDate);

    type TaskWhereInput = {
      officeId: number;
      deletedAt?: null;
      priority?: {
        name?: string;
      };
      startDate?: {
        gte?: Date;
        lte?: Date;
      };
    };

    const whereClause: TaskWhereInput = {
      officeId: officeId!,
      deletedAt: null, // Exclude soft-deleted tasks
    };


    if (priority && typeof priority === 'string') {
      whereClause.priority = {
        name: priority,
      };
    }


    if (startDate || endDate) {
      whereClause.startDate = {};
      if (startDate) {
        whereClause.startDate.gte = new Date(startDate as string);
      }
      if (endDate) {
        whereClause.startDate.lte = new Date(endDate as string);
      }
    }

    const tasks = await prisma.task.findMany({
      where: whereClause,
      include: {
        creator: {
          select: {
            id: true,
            microsoftId: true,
          },
        },
        priority: {
          select: {
            id: true,
            name: true,
          },
        },
        type: {
          select: {
            id: true,
            name: true,
          },
        },
        office: {
          select: {
            id: true,
            name: true,
          },
        },
        // [FIX] Include stockTakes so frontend knows where to navigate
        stockTakes: {
          select: {
            id: true,
            dateStart: true,
            createdAt: true // Needed for recurring logic
          }
        },
        stockMovements: {
          include: {
            item: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: [
        { startDate: 'asc' },
        { createdAt: 'desc' },
      ],
    });

    const tasksWithStatus = tasks.map((task: any) => ({
      ...task,
      isCompleted: isTaskCompleted(task),
    }));

    res.json({
      data: tasksWithStatus,
      count: tasksWithStatus.length,
    });
  } catch (error) {
    console.error('Error retrieving tasks:', error);
    res.status(500).json({
      error: `Failed to retrieve tasks: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};

// Retrieve a specific task by ID
export const getTaskById = async (req: Request, res: Response) => { //both
  try {
    const id = parseInt(getQueryParam(req.params.id), 10);
    const officeId = req.user.officeId;

    const task = await prisma.task.findUnique({
      where: {
        id,
      },
      include: {
        creator: {
          select: {
            id: true,
            microsoftId: true,
          },
        },
        priority: {
          select: {
            id: true,
            name: true,
          },
        },
        office: {
          select: {
            id: true,
            name: true,
          },
        },
        // [FIX] Include stockTakes
        stockTakes: {
          select: {
            id: true,
            dateStart: true,
            createdAt: true 
          }
        },
        stockMovements: {
          include: {
            item: {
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
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });

    if (!task || task.officeId !== officeId || task.deletedAt !== null) {
      return res.status(404).json({
        error: `Task with ID ${id} not found or access denied`,
      });
    }

    // Add isCompleted field
    const taskWithStatus = {
      ...task,
      isCompleted: isTaskCompleted(task),
    };

    res.json({
      data: taskWithStatus,
    });
  } catch (error) {
    console.error('Error retrieving task:', error);
    res.status(500).json({
      error: `Failed to retrieve task with ID ${req.params.id}: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};


export const updateTask = async (req: Request, res: Response) => {
  try {
    const id = parseInt(getQueryParam(req.params.id), 10);
    const officeId = req.user.officeId;

    
    const allowedFields = ['name', 'description', 'priority', 'startDate', 'endDate', 'rrule'];
    const providedFields = Object.keys(req.body);
    const invalidFields = providedFields.filter(field => !allowedFields.includes(field));
    
    if (invalidFields.length > 0) {
      return res.status(400).json({ 
        error: `Invalid field(s) provided: ${invalidFields.join(', ')}. Allowed fields are: ${allowedFields.join(', ')}` 
      });
    }

    const {
      name,
      description,
      priority,
      startDate,
      endDate,
      rrule
    } = req.body;


    const existingTask = await prisma.task.findUnique({
      where: { id },
    });

    if (!existingTask || existingTask.officeId !== officeId || existingTask.deletedAt !== null) {
      return res.status(404).json({
        error: 'Task not found',
      });
    }


    type TaskUpdateInput = {
      name?: string;
      description?: string | null;
      priorityId?: number;
      startDate?: Date;
      endDate?: Date | null;
      rrule?: string | null;
    };

    const updateData: TaskUpdateInput = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (priority !== undefined) {
      const taskPriority = await prisma.taskPriorityEnum.findUnique({
        where: { name: priority as string },
        select: { id: true },
      });
      if (!taskPriority) {
        return res.status(400).json({
          error: `Priority "${priority}" not found in database`,
        });
      }
      updateData.priorityId = taskPriority.id;
    }
    if (startDate !== undefined) updateData.startDate = new Date(startDate);
    if (endDate !== undefined) updateData.endDate = endDate ? new Date(endDate) : null;
    if (rrule !== undefined) updateData.rrule = rrule;

    await prisma.task.update({
      where: { id },
      data: updateData,
    });

    // Notify PACKERs in the office (excluding updater)
    const userId = req.user.id;
    const packerIds = await getUserIdsByRoleAndOffice(officeId!, ['PACKER'], userId);
    await createMultipleNotifications(
      packerIds,
      'Task updated',
      `Task "${existingTask.name}" has been updated`
    );

    res.status(200).json({});
  } catch (error) {
    console.error('Error updating task:', error);
    res.status(500).json({
      error: `Failed to update task: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};

// Soft delete a task
export const deleteTask = async (req: Request, res: Response) => {
  try {
    const id = parseInt(getQueryParam(req.params.id), 10);
    const userId = req.user.id;
    const officeId = req.user.officeId;


    const existingTask = await prisma.task.findUnique({
      where: { id },
    });

    if (!existingTask || existingTask.officeId !== officeId) {
      return res.status(404).json({
        error: 'Task not found',
      });
    }


    if (existingTask.deletedAt !== null) {
      return res.status(400).json({
        error: 'Task has already been deleted',
      });
    }

    // Soft delete by setting deletedAt
    await prisma.task.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedBy: userId,
      },
    });

    // Notify PACKERs in the office (excluding deleter)
    const packerIds = await getUserIdsByRoleAndOffice(officeId!, ['PACKER'], userId);
    await createMultipleNotifications(
      packerIds,
      'Task deleted',
      `Task "${existingTask.name}" has been cancelled`
    );

    res.status(200).json({});
  } catch (error) {
    console.error('Error deleting task:', error);
    res.status(500).json({
      error: `Failed to delete task: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
};