"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { signIn, signUpPatient } from "@/app/login/actions";
import { DEFAULT_PHONE_COUNTRY_CODE } from "@/shared/constants/phone";
import { loginSchema, registerSchema } from "../validation/validation";
import type { AuthForm, UpdateAuthForm } from "../types/types";

const EMPTY_FORM: AuthForm = {
  fullName: "",
  identifier: "",
  phoneCountryCode: DEFAULT_PHONE_COUNTRY_CODE,
  phone: "",
  dateOfBirth: "",
  gender: "male",
  password: "",
};

export default function useAuthPageHook(initialError?: string) {
  const [form, setForm] = useState<AuthForm>(EMPTY_FORM);
  const [isLogin, setIsLogin] = useState(true);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (initialError) {
      toast.error(initialError);
    }
  }, [initialError]);

  const updateForm: UpdateAuthForm = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;

    if (isLogin) {
      const result = loginSchema.safeParse({
        identifier: form.identifier,
        password: form.password,
      });
      if (!result.success) {
        toast.error(result.error.issues[0].message);
        return;
      }

      setPending(true);
      const response = await signIn({
        identifier: result.data.identifier,
        password: result.data.password,
      });
      if (response?.error) {
        toast.error(response.error);
        setPending(false);
      }
      return;
    }

    const result = registerSchema.safeParse({
      fullName: form.fullName,
      phone: form.phone,
      dateOfBirth: form.dateOfBirth,
      gender: form.gender,
      password: form.password,
    });
    if (!result.success) {
      toast.error(result.error.issues[0].message);
      return;
    }

    setPending(true);
    const response = await signUpPatient({
      name: result.data.fullName,
      phone: `${form.phoneCountryCode}${result.data.phone}`,
      password: result.data.password,
      dateOfBirth: result.data.dateOfBirth,
      gender: result.data.gender,
    });
    if (response?.error) {
      toast.error(response.error);
      setPending(false);
    }
  }

  return {
    form,
    updateForm,
    isLogin,
    setIsLogin,
    pending,
    handleSubmit,
  };
}
