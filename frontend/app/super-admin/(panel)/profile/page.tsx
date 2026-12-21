"use client";

import { useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, KeyRound, Mail, Phone, Save, ShieldCheck, ShieldX } from "lucide-react";
import { ApiError } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { usePrefs } from "@/contexts/PreferencesContext";
import { useSite } from "@/contexts/SiteContext";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button, ButtonLink } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { MobileField, NameField } from "@/components/common/Input";
import { mobileError, nameError } from "@/utils/validation";
import { can } from "@/utils/rbac";

const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

/** My profile for the team (super admin, content manager, reviewer): who they are, and their name and mobile. */
export default function StaffProfilePage() {
  const { user, updateProfile } = useAuth();
  const { t } = usePrefs();
  const { href } = useSite();
  const toast = useToast();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [errors, setErrors] = useState<{ name?: string; mobile?: string }>({});
  const [saving, setSaving] = useState(false);
  const isReviewer = can(user, "review");
  const work = useAsync(() => (isReviewer ? adminService.reviewDashboard() : Promise.resolve(null)), [isReviewer]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setMobile(user.mobile ?? "");
    }
  }, [user]);

  if (!user) return null;
  const roleLabel = user.role === "reviewer" ? t("role.reviewer") : user.role === "content_manager" ? t("role.content_manager") : user.role === "super_admin" ? t("role.super_admin") : (user.roleName ?? user.role);
  const changed = name.trim() !== user.name || mobile !== (user.mobile ?? "");

  const save = async () => {
    const next = { name: nameError(name, true) ?? undefined, mobile: mobileError(mobile, true) ?? undefined };
    setErrors(next);
    if (next.name || next.mobile) return;
    setSaving(true);
    try {
      await updateProfile({ name: name.trim(), mobile });
      toast.success("Profile saved");
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) {
        setErrors({ name: e.field("name") ?? undefined, mobile: e.field("mobile") ?? undefined });
      } else {
        toast.error("Couldn’t save", e instanceof Error ? e.message : undefined);
      }
    } finally {
      setSaving(false);
    }
  };

  const mine = work.data?.mine;

  return (
    <>
      <PageHeader title={t("nav.myProfile")} description="Your details on the team." />
      <div className="grid max-w-4xl gap-3">
        {/* Who you are */}
        <Card>
          <CardBody className="flex flex-col gap-3 pt-3 sm:flex-row sm:items-center sm:pt-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent-400 font-display text-base font-bold text-white sm:h-14 sm:w-14 sm:rounded-2xl sm:text-lg">{initials(user.name)}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate font-display text-lg font-bold text-navy-900 sm:text-xl">{user.name}</h2>
                <Badge tone="accent">{roleLabel}</Badge>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-navy-600 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-navy-400" /> {user.email}
                </span>
                {user.mobile && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-navy-400" /> +91 {user.mobile}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-navy-400" /> Member since {new Date(user.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </span>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* A reviewer's work so far */}
        {isReviewer && mine && (
          <Card>
            <CardHeader title="Your reviews" subtitle="Questions you published or sent back" />
            <CardBody className="divide-y divide-navy-100 pt-1">
              {(
                [
                  ["Today", mine.today],
                  ["Last 7 days", mine.week],
                  ["All time", mine.all],
                ] as const
              ).map(([label, d]) => (
                <div key={label} className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-navy-900">{label}</p>
                    <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs">
                      <span className="inline-flex items-center gap-1 text-success-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> {d.published} published
                      </span>
                      <span className="inline-flex items-center gap-1 text-danger-700">
                        <ShieldX className="h-3.5 w-3.5" /> {d.rejected} sent back
                      </span>
                    </p>
                  </div>
                  <p className="shrink-0 font-display text-lg font-bold tabular-nums text-navy-900">{(d.published + d.rejected).toLocaleString("en-IN")}</p>
                </div>
              ))}
            </CardBody>
          </Card>
        )}

        {/* Name and mobile */}
        <Card>
          <CardHeader title="Personal details" subtitle="Shown to the team, e.g. as the reviewer of a question" />
          <CardBody>
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <NameField compact label="Full name" value={name} onValueChange={(v) => (setName(v), setErrors((x) => ({ ...x, name: undefined })))} error={errors.name} />
              <MobileField compact label="Mobile number" value={mobile} onValueChange={(v) => (setMobile(v), setErrors((x) => ({ ...x, mobile: undefined })))} error={errors.mobile} />
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[12.5px] font-medium text-navy-700">Email (sign-in)</label>
                <p className="flex h-9 items-center gap-2 rounded-lg border border-navy-100 bg-navy-50/60 px-3 text-sm text-navy-600">
                  <Mail className="h-4 w-4 text-navy-400" /> {user.email}
                </p>
              </div>
              <div className="flex justify-end sm:col-span-2">
                <Button size="sm" type="submit" leftIcon={<Save />} loading={saving} disabled={!changed || saving}>
                  Save changes
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        {/* Sign-in */}
        <Card>
          <CardHeader title="Sign-in & security" />
          <CardBody className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 text-sm text-navy-600">
              <ShieldCheck className={user.twoFactorEnabled ? "h-4 w-4 text-success-600" : "h-4 w-4 text-navy-400"} />
              2-step sign-in is {user.twoFactorEnabled ? "on" : "off"}.
            </p>
            <ButtonLink size="sm" href={href("/account")} variant="outline" leftIcon={<KeyRound />}>
              {t("nav.changePassword")}
            </ButtonLink>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
