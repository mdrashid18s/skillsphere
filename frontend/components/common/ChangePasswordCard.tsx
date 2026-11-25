"use client";

import { useState, type FormEvent } from "react";
import { KeyRound, Lock } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { PasswordField } from "@/components/common/Input";
import { useToast } from "@/contexts/ToastContext";
import { passwordService } from "@/services/extras.service";
import { ApiError } from "@/types/api";
import { passwordError } from "@/utils/validation";

/** Change password (students and the super admin). Other devices are signed out. */
export function ChangePasswordCard() {
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v = {
      current: current ? undefined : "Enter your current password.",
      next: passwordError(next) ?? (next && next === current ? "The new password must be different." : undefined),
      confirm: confirm === next ? undefined : "Passwords don't match.",
    };
    setErrors(v);
    if (v.current || v.next || v.confirm) return;
    setLoading(true);
    try {
      await passwordService.change(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      toast.success("Password changed", "Other devices have been signed out.");
    } catch (err) {
      if (err instanceof ApiError && err.errors?.currentPassword) setErrors({ current: err.errors.currentPassword[0] });
      else if (err instanceof ApiError && err.errors?.password) setErrors({ next: err.errors.password[0] });
      else toast.error("Couldn't change the password", err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Change password" subtitle="Use at least 8 characters with letters and numbers. You'll be signed out on other devices." action={<KeyRound className="h-5 w-5 text-navy-400" />} />
      <CardBody>
        <form onSubmit={submit} noValidate className="grid gap-5 sm:grid-cols-3">
          <PasswordField floatingMessage label="Current password" autoComplete="current-password" icon={<Lock className="h-4 w-4" />} value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.current} />
          <PasswordField floatingMessage label="New password" autoComplete="new-password" icon={<Lock className="h-4 w-4" />} value={next} onChange={(e) => setNext(e.target.value)} error={errors.next} />
          <PasswordField floatingMessage label="Confirm new password" autoComplete="new-password" icon={<Lock className="h-4 w-4" />} value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
          <div className="sm:col-span-3">
            <Button type="submit" loading={loading}>
              Update password
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
