export type NotificationType =
  | "appointment_created"
  | "appointment_cancelled"
  | "follow_up_created"
  | "patient_registered"
  | "medicine_updated"
  | "medicine_disabled";

export interface NotificationRecord {
  id: string;
  type: NotificationType;
  message: string;
  appointment_id: string | null;
  is_read: boolean;
  created_at: string;
}
