import { NotificationType } from "../types/notification";
import {
  CalendarClock,
  CalendarPlus,
  CalendarX,
  Pill,
  UserPlus,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export const APPOINTMENT_NOTIFICATION_TYPES: NotificationType[] = [
  "appointment_created",
  "appointment_cancelled",
  "follow_up_created",
];

export const NOTIFICATION_META: Record<
  NotificationType,
  { icon: LucideIcon; className: string }
> = {
  appointment_created: {
    icon: CalendarPlus,
    className:
      "bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300",
  },
  appointment_cancelled: {
    icon: CalendarX,
    className: "bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300",
  },
  follow_up_created: {
    icon: CalendarClock,
    className:
      "bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300",
  },
  patient_registered: {
    icon: UserPlus,
    className:
      "bg-green-100 text-green-600 dark:bg-green-900/40 dark:text-green-300",
  },
  medicine_updated: {
    icon: Pill,
    className:
      "bg-violet-100 text-violet-600 dark:bg-violet-900/40 dark:text-violet-300",
  },
  medicine_disabled: {
    icon: Pill,
    className:
      "bg-orange-100 text-orange-600 dark:bg-orange-900/40 dark:text-orange-300",
  },
};
