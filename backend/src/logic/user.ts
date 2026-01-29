import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { createNotification } from '../utils/notification';
import { userCache } from '../utils/userCache';
import { getUserFromGraph, getUsersFromGraph, GraphUserData } from '../utils/graphApi';
import { getQueryParam } from '../utils/queryHelper';

// GET /users?role=roleId&officeId=number
export const getUsers = async (req: Request, res: Response) => {
  try {
    const officeIdParam = getQueryParam(req.query.officeId);
    const roleParam = getQueryParam(req.query.role); // userTypeId

    const where: any = {
      deletedAt: null,
    };

    if (officeIdParam) {
      const officeId = parseInt(officeIdParam);
      if (isNaN(officeId)) {
        res.status(400).json({ error: "Invalid officeId" });
        return;
      }
      where.officeId = officeId;
    }

    if (roleParam) {
      const roleId = parseInt(roleParam);
      if (isNaN(roleId)) {
        res
          .status(400)
          .json({ error: "Invalid role (must be a userTypeId number)" });
        return;
      }
      where.userRoles = { some: { userTypeId: roleId } };
    }

    const users = await prisma.user.findMany({
      where,
      include: {
        office: true,
        userRoles: {
          include: {
            userType: true,
          },
        },
      },
      orderBy: [{ id: "asc" }],
    });

    // Fetch user data from Microsoft Graph API in batch
    const microsoftIds = users.map((u: any) => u.microsoftId);
    let graphUsers: GraphUserData[] = [];
    try {
      graphUsers = await getUsersFromGraph(microsoftIds);
    } catch (error) {
      console.error('Error fetching users from Graph API (continuing without Graph data):', error);
      // Don't fail the request if Graph API is unavailable; continue with DB-only data.
      graphUsers = [];
    }

    const graphUserMap = new Map(graphUsers.map((gu) => [gu.microsoftId.toLowerCase(), gu]));

    const data = users.map((u: any) => {
      const graphUser = graphUserMap.get(u.microsoftId.toLowerCase());
      return {
        id: u.id,
        microsoftId: u.microsoftId,
        email: graphUser?.email || null,
        firstName: graphUser?.firstName || null,
        lastName: graphUser?.lastName || null,
        officeId: u.officeId ?? null,
        office: u.office ? { id: u.office.id, name: u.office.name } : null,
        roles: u.userRoles.map((r: any) => r.userType.name),
        createdAt: u.createdAt,
        deletedAt: u.deletedAt,
      };
    });

    res.json({ data, count: data.length });
  } catch (error) {
    console.error("Error retrieving users:", error);
    res.status(500).json({
      error: `Failed to retrieve users: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    });
  }
};

// GET /users/:id
export const getUserById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(getQueryParam(req.params.id), 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid user id" });
      return;
    }

    const user = await prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: {
        office: true,
        userRoles: {
          include: { userType: true },
        },
      },
    });

    if (!user) {
      res.status(404).json({ error: `User with ID ${id} not found` });
      return;
    }

    // Fetch user data from Microsoft Graph API
    let graphUser;
    try {
      graphUser = await getUserFromGraph(user.microsoftId);
    } catch (error) {
      console.error('Error fetching user from Graph API:', error);
      res.status(500).json({
        error: `Failed to fetch user details from Microsoft Graph: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      });
      return;
    }

    const data = {
      id: user.id,
      microsoftId: user.microsoftId,
      email: graphUser.email || null,
      firstName: graphUser.firstName || null,
      lastName: graphUser.lastName || null,
      officeId: user.officeId ?? null,
      office: user.office
        ? { id: user.office.id, name: user.office.name }
        : null,
      roles: user.userRoles.map((r: any) => r.userType.name),
      createdAt: user.createdAt,
    };

    res.json({ data });
  } catch (error) {
    console.error("Error retrieving user by id:", error);
    res.status(500).json({
      error: `Failed to retrieve user: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    });
  }
};

// POST /users/:id/roles
export const updateUserRoles = async (req: Request, res: Response) => {
  try {
    const id = parseInt(getQueryParam(req.params.id), 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid user id" });
      return;
    }

    const user = await prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!user) {
      res.status(404).json({ error: `User with ID ${id} not found` });
      return;
    }

    const addRoleIdsRaw = req.body.addRoleIds as unknown;
    const removeRoleIdsRaw = req.body.removeRoleIds as unknown;

    if (addRoleIdsRaw === undefined && removeRoleIdsRaw === undefined) {
      res
        .status(400)
        .json({ error: "Provide addRoleIds and/or removeRoleIds arrays" });
      return;
    }

    const parseIdArray = (v: unknown) => {
      if (v === undefined) return [] as number[];
      if (!Array.isArray(v)) return null;
      const arr = (v as any[]).map((x) => parseInt(String(x)));
      if (arr.some((n) => isNaN(n))) return null;
      return Array.from(new Set(arr));
    };

    const addRoleIds = parseIdArray(addRoleIdsRaw);
    const removeRoleIds = parseIdArray(removeRoleIdsRaw);

    if (addRoleIds === null || removeRoleIds === null) {
      res
        .status(400)
        .json({ error: "addRoleIds/removeRoleIds must be arrays of numbers" });
      return;
    }

    // Validate role IDs exist
    const allRoleIds = Array.from(
      new Set([...(addRoleIds || []), ...(removeRoleIds || [])])
    );
    if (allRoleIds.length > 0) {
      const roles = await prisma.userTypeEnum.findMany({
        where: { id: { in: allRoleIds } },
        select: { id: true },
      });
      const existingIds = new Set(roles.map((r: any) => r.id));
      const missing = allRoleIds.filter((rid) => !existingIds.has(rid));
      if (missing.length > 0) {
        res.status(404).json({
          error: `UserTypeEnum not found for id(s): ${missing.join(", ")}`,
        });
        return;
      }
    }

    await prisma.$transaction(async (tx: any) => {
      if (addRoleIds && addRoleIds.length > 0) {
        await tx.userRole.createMany({
          data: addRoleIds.map((rid) => ({ userId: id, userTypeId: rid })),
          skipDuplicates: true,
        });
      }
      if (removeRoleIds && removeRoleIds.length > 0) {
        await tx.userRole.deleteMany({
          where: { userId: id, userTypeId: { in: removeRoleIds } },
        });
      }
    });

    // Send notification about role changes
    const roleNames = await prisma.userTypeEnum.findMany({
      where: { id: { in: allRoleIds } },
      select: { id: true, name: true },
    });
const roleNameMap = new Map(roleNames.map((r: any) => [r.id, r.name]));

    const addedNames = addRoleIds.map((rid) => roleNameMap.get(rid)).filter(Boolean);
    const removedNames = removeRoleIds.map((rid) => roleNameMap.get(rid)).filter(Boolean);

    const parts: string[] = [];
    if (addedNames.length > 0) parts.push(`Added: ${addedNames.join(', ')}`);
    if (removedNames.length > 0) parts.push(`Removed: ${removedNames.join(', ')}`);

    if (parts.length > 0) {
      await createNotification(id, 'Your roles have been updated', parts.join('. '));
    }

    // Invalidate cache to force fresh data on next request
    userCache.invalidateById(id);

    res.status(200).json({});
  } catch (error) {
    console.error("Error updating user roles:", error);
    res.status(500).json({
      error: `Failed to update user roles: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    });
  }
};

// PUT /users/:id/office
export const updateUserOffice = async (req: Request, res: Response) => {
  try {
    const id = parseInt(getQueryParam(req.params.id), 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid user id" });
      return;
    }

    const { officeId: officeIdRaw } = req.body as { officeId?: unknown };
    if (officeIdRaw === undefined || officeIdRaw === null) {
      res.status(400).json({ error: "Missing required field: officeId" });
      return;
    }
    const officeId = parseInt(String(officeIdRaw));
    if (isNaN(officeId)) {
      res.status(400).json({ error: "Invalid officeId (must be a number)" });
      return;
    }

    const [user, office] = await Promise.all([
      prisma.user.findFirst({ where: { id, deletedAt: null }, select: { id: true } }),
      prisma.office.findUnique({ where: { id: officeId }, select: { id: true, name: true } }),
    ]);

    if (!user) {
      res.status(404).json({ error: `User with ID ${id} not found` });
      return;
    }
    if (!office) {
      res.status(404).json({ error: `Office with ID ${officeId} not found` });
      return;
    }

    await prisma.user.update({ where: { id }, data: { officeId } });

    await createNotification(id, 'Office assignment updated', `You have been assigned to ${office.name}`);

    // Invalidate cache to force fresh data on next request
    userCache.invalidateById(id);

    res.status(200).json({});
  } catch (error) {
    console.error("Error updating user office:", error);
    res.status(500).json({
      error: `Failed to update user office: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    });
  }
};

// PUT /users/:id/deactivate
export const deactivateUser = async (req: Request, res: Response) => {
  try {
    const id = parseInt(getQueryParam(req.params.id), 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid user id" });
      return;
    }

    const actingUserId = req.user.id;

    const user = await prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, deletedAt: true },
    });
    if (!user) {
      res.status(404).json({ error: `User with ID ${id} not found` });
      return;
    }
    if (user.deletedAt) {
      res.status(400).json({ error: "User already deactivated" });
      return;
    }

    // Remove all user roles to revoke access rights
    await prisma.userRole.deleteMany({ where: { userId: id } });

    // Mark user as deactivated
    await prisma.user.update({ where: { id }, data: { deletedAt: new Date(), deletedBy: actingUserId } });

    // Invalidate cache to prevent deactivated user from using cached credentials
    userCache.invalidateById(id);

    res.status(200).json({});
  } catch (error) {
    console.error("Error deactivating user:", error);
    res.status(500).json({
      error: `Failed to deactivate user: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    });
  }
};

// PUT /users/:id/reactivate
export const reactivateUser = async (req: Request, res: Response) => {
  try {
    const id = parseInt(getQueryParam(req.params.id), 10);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid user id' });
      return;
    }

    const user = await prisma.user.findFirst({ where: { id }, select: { id: true, deletedAt: true } });
    if (!user) {
      res.status(404).json({ error: `User with ID ${id} not found` });
      return;
    }
    if (!user.deletedAt) {
      res.status(400).json({ error: 'User is not deactivated' });
      return;
    }

    // Reactivate user by clearing deletedAt
    await prisma.user.update({ where: { id }, data: { deletedAt: null, deletedBy: null } });

    // Invalidate cache to refresh user status
    userCache.invalidateById(id);

    // Note: Do not assign PENDING role here. The user will go through onboarding if they have no roles.

    res.status(200).json({});
  } catch (error) {
    console.error('Error reactivating user:', error);
    res.status(500).json({ error: `Failed to reactivate user: ${error instanceof Error ? error.message : 'Unknown error'}` });
  }
};

export const getUserTypes = async (_req: Request, res: Response) => {
  try {
    const types = await prisma.userTypeEnum.findMany({
      select: { id: true, name: true, description: true, createdAt: true },
      orderBy: [{ id: "asc" }],
    });
    res.json({ data: types, count: types.length });
  } catch (error) {
    console.error("Error retrieving user types:", error);
    res.status(500).json({
      error: `Failed to retrieve user types: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    });
  }
};

// GET /offices
export const getOffices = async (_req: Request, res: Response) => {
  try {
    const offices = await prisma.office.findMany({
      select: { id: true, name: true },
      orderBy: [{ id: "asc" }],
    });
    res.json({ data: offices, count: offices.length });
  } catch (error) {
    console.error("Error retrieving offices:", error);
    res.status(500).json({
      error: `Failed to retrieve offices: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    });
  }
};
