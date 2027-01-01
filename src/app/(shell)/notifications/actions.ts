"use server";

import { AppError } from "@/server/errors";
import {
  getNotifications,
  markNotificationRead,
} from "@/server/operations/notifications";
import type { NotificationRecord } from "@/shared/types/notification";
import type { MarkNotificationReadInput } from "@/shared/validation/notification";

export type NotificationsActionResult =
  | { success: true; notifications: NotificationRecord[] }
  | { success: false; error: string };

export type MarkNotificationReadActionResult =
  | { success: true }
  | { success: false; error: string };

export async function getNotificationsAction(): Promise<NotificationsActionResult> {
  try {
    const notifications = await getNotifications();
    return { success: true, notifications };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof AppError
          ? error.message
          : "An unexpected error occurred",
    };
  }
}

export async function markNotificationReadAction(
  input: MarkNotificationReadInput,
): Promise<MarkNotificationReadActionResult> {
  try {
    await markNotificationRead(input);
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof AppError
          ? error.message
          : "An unexpected error occurred",
    };
  }
}
