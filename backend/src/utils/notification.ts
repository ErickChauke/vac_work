import prisma from "../config/prisma";

export const getUserIdsByRoleAndOffice = async (
  officeId: number,
  roleNames: string[],
  excludeUserId?: number
): Promise<number[]> => {
  const users = await prisma.user.findMany({
    where: {
      officeId,
      deletedAt: null,
      userRoles: {
        some: { userType: { name: { in: roleNames } } },
      },
    },
    select: { id: true },
  });

  const userIds = users.map((u: any) => u.id);
  return excludeUserId ? userIds.filter((id: any) => id !== excludeUserId) : userIds;
};

export const createMultipleNotifications = async (
  userIds: number[],
  title: string,
  description?: string
): Promise<boolean> => {
  if (userIds.length === 0) return true;

  try {
    await prisma.notification.createMany({
      data: userIds.map((userId) => ({
        userId,
        title,
        description: description ?? "",
      })),
    });

    return true;
  } catch (error) {
    console.error("Error creating notifications:", error);
    return false;
  }
};

export const createNotification = async (
  userId: number,
  title: string,
  description?: string
): Promise<boolean> => {
  try {
    await prisma.notification.create({
      data: {
        userId,
        title,
        description: description ?? "",
      },
    });

    return true;
  } catch (error) {
    console.error("Error creating notification:", error);
    return false;
  }
};
