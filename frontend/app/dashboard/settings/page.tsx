"use client";

import { useSite } from "@/contexts/SiteContext";
import { useEffect, useState } from "react";
import { Bell, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { useToast } from "@/contexts/ToastContext";
import { useAuth } from "@/contexts/AuthContext";
import { readJSON, writeJSON } from "@/utils/storage";
import { DEMO_MODE } from "@/utils/config";
import { resetDb } from "@/services/demo/db";
import { tokenStore } from "@/services/http";
import { ChangePasswordCard } from "@/components/common/ChangePasswordCard";
import { withBase } from "@/utils/paths";

interface Prefs {
  emailResults: boolean;
  weeklyDigest: boolean;
  streakReminders: boolean;
}

const DEFAULTS: Prefs = { emailResults: true, weeklyDigest: false, streakReminders: true };

function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-2 sm:py-2.5">
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-navy-900 sm:text-sm">{label}</span>
        <span className="block text-xs text-navy-500">{description}</span>
      </span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="h-5 w-9 rounded-full bg-navy-200 transition peer-checked:bg-primary-700 peer-focus-visible:ring-4 peer-focus-visible:ring-primary-100" />
        <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

/** Email preferences are saved on the account (profile), so they apply on every device. */
export default function SettingsPage() {
  const { href } = useSite();
  const toast = useToast();
  const { profile, user, updateProfile } = useAuth();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (DEMO_MODE) setPrefs(readJSON("ss_prefs", DEFAULTS));
    else if (profile) setPrefs({ emailResults: profile.notifyResults ?? true, weeklyDigest: profile.notifyWeekly ?? false, streakReminders: profile.notifyStreak ?? true });
  }, [profile]);

  const update = async (patch: Partial<Prefs>) => {
    const before = prefs;
    const next = { ...prefs, ...patch };
    setPrefs(next);
    if (DEMO_MODE) {
      writeJSON("ss_prefs", next);
      toast.success("Preference updated", "Saved on this device.");
      return;
    }
    try {
      await updateProfile({ notifyResults: next.emailResults, notifyWeekly: next.weeklyDigest, notifyStreak: next.streakReminders });
      toast.success("Preference updated", next.emailResults || next.weeklyDigest || next.streakReminders ? `Emails go to ${user?.email ?? "your account email"}.` : "You won't get these emails.");
    } catch (e) {
      setPrefs(before);
      toast.error("Couldn't save", e instanceof Error ? e.message : undefined);
    }
  };

  return (
    <>
      <PageHeader title="Settings" description="Password and emails" />
      <div className="grid max-w-3xl gap-3">
        {!DEMO_MODE && (
          <div id="password" className="scroll-mt-24">
            <ChangePasswordCard compact />
          </div>
        )}
        <Card className="rounded-xl sm:rounded-2xl">
          <CardHeader title="Email notifications" subtitle="Sent by email" action={<Bell className="h-4 w-4 text-navy-400" />} />
          <CardBody className="divide-y divide-navy-100 pt-1">
            <Toggle checked={prefs.emailResults} onChange={(v) => void update({ emailResults: v })} label="Email me my results" description="After each test" />
            <Toggle checked={prefs.streakReminders} onChange={(v) => void update({ streakReminders: v })} label="Streak reminders" description="Before streak ends" />
            <Toggle checked={prefs.weeklyDigest} onChange={(v) => void update({ weeklyDigest: v })} label="Weekly progress digest" description="Every Monday morning" />
          </CardBody>
        </Card>
        {DEMO_MODE && (
          <Card>
            <CardHeader title="Demo data" subtitle="Browser-only demo" />
            <CardBody>
              <Button variant="outline" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmReset(true)}>
                Reset demo data
              </Button>
            </CardBody>
          </Card>
        )}
      </div>
      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset all demo data?"
        description="This removes every demo account, test and result stored in this browser and signs you out."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                resetDb();
                tokenStore.clear();
                window.location.href = withBase(href("/signin"));
              }}
            >
              Reset data
            </Button>
          </>
        }
      />
    </>
  );
}
