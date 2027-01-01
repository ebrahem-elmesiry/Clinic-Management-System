"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  getNotificationsAction,
  markNotificationReadAction,
} from "@/app/(shell)/notifications/actions";
import { APPOINTMENT_NOTIFICATION_TYPES } from "@/shared/constants/notification";
import { useAuth } from "@/providers/AuthProvider";
import type { NotificationRecord } from "@/shared/types/notification";

export default function NotificationMenuHook() {
  const router = useRouter();
  const pathname = usePathname();
  const { role } = useAuth();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async (showLoading: boolean) => {
    if (showLoading) setLoading(true);

    try {
      const result = await getNotificationsAction();
      if (!result.success) {
        setError(result.error);
        return;
      }

      setNotifications(result.notifications);
      setError(null);
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications(true);
  }, [loadNotifications]);

  const unreadCount = notifications.filter((notif) => !notif.is_read).length;

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      void loadNotifications(false);
    }
  }

  async function handleNotificationClick(notif: NotificationRecord) {
    if (!notif.is_read) {
      try {
        const result = await markNotificationReadAction({
          notificationId: notif.id,
        });

        if (!result.success) {
          setNotifications((prev) =>
            prev.map((item) =>
              item.id === notif.id ? { ...item, is_read: false } : item,
            ),
          );
          toast.error(result.error);
        }
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === notif.id ? { ...item, is_read: true } : item,
          ),
        );
      } catch {
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === notif.id ? { ...item, is_read: false } : item,
          ),
        );
        toast.error("An unexpected error occurred");
      }
    }

    if (
      notif.appointment_id &&
      APPOINTMENT_NOTIFICATION_TYPES.includes(notif.type)
    ) {
      const appointmentsPath = `/${role}/appointments`;
      if (pathname !== appointmentsPath) {
        setOpen(false);
        router.push(appointmentsPath);
      }
    }
  }

  function retry() {
    void loadNotifications(true);
  }

  return {
    open,
    notifications,
    loading,
    error,
    unreadCount,
    handleOpenChange,
    handleNotificationClick,
    retry,
  };
}
