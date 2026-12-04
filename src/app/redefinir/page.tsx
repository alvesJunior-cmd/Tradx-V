import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/reset-password-form";

export const metadata: Metadata = { title: "Nova palavra-passe", robots: { index: false } };

export default function Page() {
  return <ResetPasswordForm />;
}
