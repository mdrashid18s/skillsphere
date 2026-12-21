"use client";

import { useState, type FormEvent } from "react";
import { KeyRound, Lock } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { PasswordField } from "@/components/common/Input";
import { useToast } from "@/contexts/ToastContext";
import { passwordService } from "@/services/extras.service";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/types/api";
import { passwordError } from "@/utils/validation";
import { cn } from "@/utils/cn";

/**
 * Change password (students and the super admin). Other devices are signed out.
 * `stacked` puts the fields one under another, for a narrow column.
 */
export function ChangePasswordCard({ stacked = false, compact = false, className }: { stacked?: boolean; compact?: boolean; className?: string }) {
  const toast = useToast();
  const { user, refresh } = useAuth();
  const isAuto = !!user?.hasAutoPassword;
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v = {
      current: isAuto || current ? undefined : "Enter your current password.",
      next: passwordError(next) ?? (!isAuto && next && next === current ? "The new password must be different." : undefined),
      confirm: confirm === next ? undefined : "Passwords don't match.",
    };
    setErrors(v);
    if (v.current || v.next || v.confirm) return;
    setLoading(true);
    try {
      await passwordService.change(isAuto ? undefined : current, next);
      await refresh();
      setCurrent("");
      setNext("");
      setConfirm("");
      toast.success(isAuto ? "Password updated" : "Password changed", "Other devices have been signed out.");
    } catch (err) {
      if (err instanceof ApiError && err.errors?.currentPassword) setErrors({ current: err.errors.currentPassword[0] });
      else if (err instanceof ApiError && err.errors?.password) setErrors({ next: err.errors.password[0] });
      else toast.error("Couldn't change the password", err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className={className}>
      <CardHeader
        title={isAuto ? "Set your password" : "Change password"}
        subtitle={
          isAuto
            ? "Your signup password was auto-generated. Choose your own password below (at least 8 characters with letters and numbers)."
            : "Min 8 characters"
        }
        action={<KeyRound className={cn("text-navy-400", compact ? "h-4 w-4" : "h-5 w-5")} />}
      />
      <CardBody>
        <form onSubmit={submit} noValidate className={cn("grid", compact ? "gap-3.5" : "gap-5", !stacked && (isAuto ? "sm:grid-cols-2" : "sm:grid-cols-3"))}>
          {!isAuto && (
            <PasswordField compact={compact} floatingMessage label="Current password" autoComplete="current-password" icon={<Lock className="h-4 w-4" />} value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.current} />
          )}
          <PasswordField compact={compact} floatingMessage label="New password" autoComplete="new-password" icon={<Lock className="h-4 w-4" />} value={next} onChange={(e) => setNext(e.target.value)} error={errors.next} />
          <PasswordField compact={compact} floatingMessage label="Confirm new password" autoComplete="new-password" icon={<Lock className="h-4 w-4" />} value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
          <div className={cn(!stacked && (isAuto ? "sm:col-span-2" : "sm:col-span-3"))}>
            <Button type="submit" size={compact ? "sm" : undefined} loading={loading} className={cn(stacked && "w-full")}>
              {isAuto ? "Save password" : "Update password"}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
