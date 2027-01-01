"use client";

import { formatDistanceToNow, isValid } from "date-fns";
import { Bell, BellOff, Loader2 } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover";
import { NOTIFICATION_META } from "@/shared/constants/notification";
import NotificationMenuHook from "@/shared/hooks/NotificationMenuHook";

function formatNotificationTime(value: string) {
  const date = new Date(value);
  if (!isValid(date)) return "";
  return formatDistanceToNow(date, { addSuffix: true });
}

export default function NotificationsMenu() {
  const {
    open,
    notifications,
    loading,
    error,
    unreadCount,
    handleOpenChange,
    handleNotificationClick,
    retry,
  } = NotificationMenuHook();

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Notifications"
          className="relative p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg"
        >
          <Bell className="w-5 h-5 text-gray-600 dark:text-gray-400" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-96 max-w-[calc(100vw-2rem)] p-0">
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-gray-900 dark:text-gray-100 font-medium">
            Notifications
          </h3>
          {unreadCount > 0 && (
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {unreadCount} unread
            </span>
          )}
        </div>

        <div className="max-h-96 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500 dark:text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading notifications...
            </div>
          ) : error ? (
            <div className="py-8 px-4 text-center space-y-3">
              <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
              <button
                type="button"
                onClick={retry}
                className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
              >
                Retry
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-gray-500 dark:text-gray-400">
              <BellOff className="w-5 h-5" />
              <p className="text-sm">No notifications yet</p>
            </div>
          ) : (
            notifications.map((notif) => {
              const meta = NOTIFICATION_META[notif.type] ?? {
                icon: Bell,
                className:
                  "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300",
              };
              const Icon = meta.icon;

              return (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => void handleNotificationClick(notif)}
                  className={`block w-full p-4 text-left border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer ${
                    notif.is_read ? "" : "bg-blue-50 dark:bg-blue-900/20"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${meta.className}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-gray-900 dark:text-gray-100 break-words">
                        {notif.message}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        {formatNotificationTime(notif.created_at)}
                      </p>
                    </div>
                    {!notif.is_read && (
                      <span className="mt-1.5 w-2 h-2 shrink-0 rounded-full bg-blue-500" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
