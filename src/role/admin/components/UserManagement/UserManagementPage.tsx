"use client";

import { Loader2 } from "lucide-react";
import PageTitleWithButton from "@/shared/components/page-title/PageTitleWithButton";
import TableSearch from "@/shared/components/TableSearch";
import StatisticsCard from "@/shared/components/StatisticsCard";
import UsersTable from "@/shared/components/Tables/UsersTable";
import AddNewUser from "@/role/admin/modals/AddNewUser/AddNewUser";
import ConfirmDeleteDialog from "@/shared/components/ConfirmDeleteDialog";
import { Button } from "@/shared/components/ui/button";
import UserManagementHook from "../../hooks/UserManagementHook";
import AddNewUserHook from "../../hooks/AddNewUserHook";

export default function UserManagementPage() {
  const {
    allUsers,
    loading,
    filtering,
    error,
    reload,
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
  } = UserManagementHook();

  const addNewUser = AddNewUserHook({
    users: allUsers,
    onSaved: handleUserSaved,
  });

  if (loading) {
    return (
      <div className="space-y-6">
        <PageTitleWithButton
          title="User Management"
          subtitle="Manage doctors and patients"
        />
        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6">
          <p className="text-sm text-gray-500 dark:text-slate-400 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading users...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageTitleWithButton
          title="User Management"
          subtitle="Manage doctors and patients"
        />
        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6">
          <p className="text-sm text-red-600 dark:text-red-400 mb-4">{error}</p>
          <Button type="button" variant="outline" onClick={() => void reload()}>
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageTitleWithButton
        title="User Management"
        subtitle="Manage doctors and patients"
        action={<AddNewUser {...addNewUser} />}
      />

      {/* Role Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {stats.map((stat) => (
          <StatisticsCard key={stat.title} {...stat} />
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex-1 min-w-50">
            <TableSearch
              placeholder="Search by name, email or phone..."
              value={searchQuery}
              onChange={setSearchQuery}
              loading={filtering}
            />
          </div>
          <div className="flex gap-2 flex-wrap items-center">
            {filterButtons.map((btn) => (
              <Button
                key={btn.role}
                onClick={() => setSelectedRole(btn.role)}
                variant={"ghost"}
                disabled={filtering}
                className={`${
                  searchParam === btn.role
                    ? "bg-blue-600 text-white hover:bg-blue-600! border-2 border-blue-600"
                    : "bg-transparent border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-slate-300 hover:bg-gray-300 dark:hover:bg-slate-700/70"
                }`}
              >
                {btn.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {filteredUsers.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-12 text-center">
          <p className="text-gray-900 dark:text-gray-100 font-medium">
            No results match your search
          </p>
          {searchQuery.trim() ? (
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
              We couldn&apos;t find anything for{" "}
              <span className="font-semibold text-gray-700 dark:text-gray-300">
                &quot;{searchQuery.trim()}&quot;
              </span>
              . Try a different name, email or phone.
            </p>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
              No users found for the selected filter. Try another role or clear
              filters.
            </p>
          )}
        </div>
      ) : (
        <div
          className={
            filtering
              ? "opacity-60 pointer-events-none transition-opacity"
              : "transition-opacity"
          }
        >
          <UsersTable
            users={filteredUsers}
            onEdit={addNewUser.openEdit}
            onDisable={handleDisable}
            savingId={savingId}
          />
        </div>
      )}

      <ConfirmDeleteDialog
        open={disableDialogOpen}
        onOpenChange={(o) => {
          setDisableDialogOpen(o);
          if (!o) setPendingDisable(null);
        }}
        title={`Disable ${pendingDisable?.name ?? "this account"}?`}
        description="This account will no longer be able to sign in. Its profile and appointments are kept and can be reviewed later."
        confirmText="Disable"
        cancelText="Cancel"
        onConfirm={() => {
          void confirmDisable();
        }}
      />
    </div>
  );
}
