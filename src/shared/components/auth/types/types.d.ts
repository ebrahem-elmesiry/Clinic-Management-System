import { FormEvent } from "react";

export type AuthForm = {
  fullName: string;
  identifier: string;
  phoneCountryCode: string;
  phone: string;
  dateOfBirth: string;
  gender: "male" | "female";
  password: string;
};

export type UpdateAuthForm = <K extends keyof AuthForm>(
  field: K,
  value: AuthForm[K],
) => void;

export interface AuthRightSideProps {
  isLogin: boolean;
  setIsLogin: (value: boolean) => void;
  form: AuthForm;
  updateForm: UpdateAuthForm;
  pending: boolean;
  handleSubmit: (e: FormEvent) => void;
}

export interface AuthTitleProps {
  isLogin: boolean;
}

export interface LogInProps {
  form: AuthForm;
  updateForm: UpdateAuthForm;
  pending: boolean;
  onSubmit: (e: FormEvent) => void;
}

export interface RegisterProps {
  form: AuthForm;
  updateForm: UpdateAuthForm;
  pending: boolean;
  onSubmit: (e: FormEvent) => void;
}
