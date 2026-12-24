"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { UserCheck, UserX, Users } from "lucide-react";
import {
  disableAccountAction,
  getUsersAction,
} from "@/app/(shell)/admin/user-management/actions";
import { colorClasses } from "../constants";
import { MESSAGES } from "../constants/messages";
import type { StatisticsCardType } from "../types/type";
import type { UserRecord, UserSaveMode } from "../types/user-management";

export default function UserManagementHook() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [allUsers, setAllUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [isFilterPending, startFilterTransition] = useTransition();
  const [disableDialogOpen, setDisableDialogOpen] = useState(false);
  const [pendingDisable, setPendingDisable] = useState<UserRecord | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const requestedRole = searchParams.get("search");
  const searchParam =
    requestedRole === "doctor" || requestedRole === "patient"
      ? requestedRole
      : "all";

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    const result = await getUsersAction();

    if (!result.success) {
      setAllUsers([]);
      setError(result.error);
    } else {
      setAllUsers(result.users);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function handleUserSaved(user: UserRecord, mode: UserSaveMode) {
    setAllUsers((prev) =>
      mode === "created"
        ? [user, ...prev]
        : prev.map((item) => (item.id === user.id ? user : item)),
    );
  }

  function setSelectedRole(role: string) {
    startFilterTransition(() => {
      const params = new URLSearchParams(searchParams.toString());

      if (role === "all") {
        params.delete("search");
      } else {
        params.set("search", role);
      }

      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    });
  }

  const filteredUsers = useMemo(() => {
    const list =
      searchParam === "all"
        ? allUsers
        : allUsers.filter((user) => user.role === searchParam);

    const query = deferredSearchQuery.trim().toLowerCase();
    if (!query) return list;

    const digits = query.replace(/\D/g, "");

    return list.filter((user) => {
      if (user.name.toLowerCase().includes(query)) return true;

      if (user.role === "doctor") {
        return user.email.toLowerCase().includes(query);
      }

      const storedDigits = user.phone.replace(/\D/g, "");
      const localDigits = storedDigits.startsWith("20")
        ? `0${storedDigits.slice(2)}`
        : storedDigits;

      return (
        user.phone.toLowerCase().includes(query) ||
        (digits.length > 0 &&
          (storedDigits.includes(digits) || localDigits.includes(digits)))
      );
    });
  }, [allUsers, searchParam, deferredSearchQuery]);

  const stats = useMemo<StatisticsCardType[]>(() => {
    const doctors = allUsers.filter((user) => user.role === "doctor").length;
    const patients = allUsers.filter((user) => user.role === "patient").length;
    const inactive = allUsers.filter((user) => !user.isActive).length;

    return [
      {
        title: "Doctors",
        value: String(doctors),
        icon: UserCheck,
        color: colorClasses.Doctors,
      },
      {
        title: "Patients",
        value: String(patients),
        icon: Users,
        color: colorClasses.Patients,
      },
      {
        title: "Inactive",
        value: String(inactive),
        icon: UserX,
        color: colorClasses.Inactive,
      },
    ];
  }, [allUsers]);

  const filterButtons = [
    { role: "all", label: "All Users" },
    { role: "doctor", label: "Doctors" },
    { role: "patient", label: "Patients" },
  ];

  const filtering =
    isFilterPending || searchQuery !== deferredSearchQuery;

  function handleDisable(user: UserRecord) {
    setPendingDisable(user);
    setDisableDialogOpen(true);
  }

  async function confirmDisable() {
    const target = pendingDisable;
    if (!target) return;

    setDisableDialogOpen(false);
    setPendingDisable(null);
    setSavingId(target.id);

    const result = await disableAccountAction(target.id);

    setSavingId(null);

    if (!result.success) {
      toast.error(result.error);
      return;
    }

    setAllUsers((prev) =>
      prev.map((user) =>
        user.id === target.id ? { ...user, isActive: false } : user,
      ),
    );
    toast.success(MESSAGES.users.disabled);
  }

  return {
    allUsers,
    loading,
    filtering,
    error,
    reload: loadData,
    handleUserSaved,
    searchQuery,
    setSearchQuery,
    filterButtons,
    searchParam,
    setSelectedRole,
    filteredUsers,
    stats,
    handleDisable,
    disableDialogOpen,
    setDisableDialogOpen,
    pendingDisable,
    setPendingDisable,
    confirmDisable,
    savingId,
  };
}
