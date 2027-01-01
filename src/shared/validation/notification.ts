import { z } from "zod";

export const markNotificationReadSchema = z.object({
  notificationId: z.uuid("Invalid notification id"),
});

export type MarkNotificationReadInput = z.input<
  typeof markNotificationReadSchema
>;
