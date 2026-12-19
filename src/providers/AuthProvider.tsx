"use client";

import React, { createContext, useContext, useTransition } from "react";
import { signOut as signOutAction } from "@/app/login/actions";
import { patientData, UserRole } from "@/shared/types/Roletype";

export type ShellActor = {
  id: string;
  name: string;
  role: UserRole;
  is_active: boolean;
};

interface AuthContextValue {
  role: UserRole;
  isLoggedIn: boolean;
  actor: ShellActor;
  logout: () => void;
  profile: patientData;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({
  actor,
  children,
}: {
  actor: ShellActor;
  children: React.ReactNode;
}) {
  const [, startTransition] = useTransition();

  // Compatibility shape for existing UI code that reads `profile`.
  // Real patient details will replace these placeholders in a later step.
  const profile: patientData = {
    id: actor.id,
    name: actor.name,
    role: actor.role,
    gender: "Male",
    age: 0,
    bloodGroup: "",
  };

  const logout = () => {
    startTransition(async () => {
      await signOutAction();
    });
  };

  return (
    <AuthContext.Provider
      value={{
        role: actor.role,
        isLoggedIn: true,
        actor,
        logout,
        profile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
