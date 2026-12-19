"use client";

import AuthLeftSide from "./AuthLeftSide";
import AuthRightSide from "./AuthRightSide";
import useAuthPageHook from "../hooks/AuthPageHook";

export default function AuthPage({ initialError }: { initialError?: string }) {
  const {
    form,
    updateForm,
    isLogin,
    setIsLogin,
    pending,
    handleSubmit,
  } = useAuthPageHook(initialError);

  return (
    <div className="min-h-screen flex dark:bg-gray-950">
      {/* Left side - Branding */}
      <AuthLeftSide />

      {/* Right side - Login / Register */}
      <AuthRightSide
        isLogin={isLogin}
        setIsLogin={setIsLogin}
        form={form}
        updateForm={updateForm}
        pending={pending}
        handleSubmit={handleSubmit}
      />
    </div>
  );
}
