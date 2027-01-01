import { requireActor } from "../auth";
import { AppError } from "../errors";
import { parseInput } from "../validation";
import {
  markNotificationReadSchema,
  type MarkNotificationReadInput,
} from "@/shared/validation/notification";
import type { NotificationRecord } from "@/shared/types/notification";

/**
 * Lists notifications for the current actor.
 * RLS limits rows to the authenticated profile; no identity is sent by the client.
 */
export async function getNotifications(): Promise<NotificationRecord[]> {
  const { supabase } = await requireActor(["patient", "doctor", "admin"]);

  const { data, error } = await supabase
    .from("notifications")
    .select("id, type, message, appointment_id, is_read, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw new AppError("UNKNOWN", error.message, {
      details: error.details,
      sqlState: error.code,
    });
  }

  return (data ?? []) as NotificationRecord[];
}

/**
 * Marks one notification as read for the current actor.
 * RLS + column grants limit the update to the user's own row and the
 * is_read column only.
 */
export async function markNotificationRead(
  input: MarkNotificationReadInput,
): Promise<void> {
  const { supabase } = await requireActor(["patient", "doctor", "admin"]);
  const data = parseInput(markNotificationReadSchema, input);

  const { data: updated, error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", data.notificationId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new AppError("UNKNOWN", error.message, {
      details: error.details,
      sqlState: error.code,
    });
  }

  if (!updated) {
    throw new AppError("NOT_FOUND", "Notification not found");
  }
}
