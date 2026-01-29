import { Request, Response } from "express";
import prisma from "../config/prisma";
import { handleValidationError } from "../utils/validation";
import { getQueryParam } from "../utils/queryHelper";

export const fetchNotifications = async (req: Request, res: Response) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user.id },
      orderBy: [{ createdAt: "desc" }, { readAt: "desc" }],
    });

    return res.status(200).json(notifications);
  } catch (error) {
    return res.status(500).json({ error: `Error fetching notifications` });
  }
};

export const deleteNotification = async (req: Request, res: Response) => {
  try {
    const notificationId = parseInt(getQueryParam(req.params.id), 10);
    const userId = req.user.id;

    if (!notificationId) {
      res
        .status(400)
        .json({ error: "Notification ID is missing in request path" });
      return;
    }

    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, userId: true },
    });

    if (!notification) {
      res.status(404).json({ error: "Notification not found" });
      return;
    }

    if (notification.userId !== userId) {
      res
        .status(403)
        .json({ error: "You can only delete your own notifications" });
      return;
    }

    await prisma.notification.delete({
      where: { id: notificationId },
    });

    res.status(200).json({});
  } catch (error) {
    handleValidationError(error, res, "Error deleting notification");
  }
};

export const readNotification = async (req: Request, res: Response) => {
  try {
    const notificationId = parseInt(getQueryParam(req.params.id), 10);
    const userId = req.user.id;

    if (!notificationId) {
      res
        .status(400)
        .json({ error: "Notification ID is missing in request path" });
      return;
    }

    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, userId: true, readAt: true },
    });

    if (!notification) {
      res.status(404).json({ error: "Notification not found" });
      return;
    }

    if (notification.userId !== userId) {
      res
        .status(403)
        .json({ error: "You can only mark your own notifications as read" });
      return;
    }

    if (notification.readAt) {
      res.status(200).json({ message: "Notification already read" });
      return;
    }

    const updated = await prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });

    res.status(200).json(updated);
  } catch (error) {
    handleValidationError(error, res, "Error marking notification as read");
  }
};
