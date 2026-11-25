"use client";

import { useSite } from "@/contexts/SiteContext";
import { useEffect, useState } from "react";
import { Bell, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { useToast } from "@/contexts/ToastContext";
import { readJSON, writeJSON } from "@/utils/storage";
import { DEMO_MODE } from "@/utils/config";
import { resetDb } from "@/services/demo/db";
import { tokenStore } from "@/services/http";
import { ChangePasswordCard } from "@/components/common/ChangePasswordCard";

interface Prefs {
  emailResults: boolean;
  weeklyDigest: boolean;
}

const DEFAULTS: Prefs = { emailResults: true, weeklyDigest: false };

function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-6 py-4">
      <span>
        <span className="block text-sm font-semibold text-navy-900">{label}</span>
        <span className="mt-0.5 block text-sm text-navy-500">{description}</span>
      </span>
      <span className="relative mt-1 inline-flex shrink-0">
        <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="h-6 w-11 rounded-full bg-navy-200 transition peer-checked:bg-primary-700 peer-focus-visible:ring-4 peer-focus-visible:ring-primary-100" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

/** Notification preferences are stored per device until the preferences endpoint exists. */
export default function SettingsPage() {
  const { href } = useSite();
  const toast = useToast();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => setPrefs(readJSON("ss_prefs", DEFAULTS)), []);

  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    writeJSON("ss_prefs", next);
    toast.success("Preference updated", "Saved on this device.");
  };

  return (
    <>
      <PageHeader title="Settings" description="Password, notifications and app preferences." />
      <div className="grid max-w-3xl gap-6">
        {!DEMO_MODE && <ChangePasswordCard />}
        <Card>
          <CardHeader title="Notifications" subtitle="Saved on this device for now; they will sync once the preferences API is connected." action={<Bell className="h-5 w-5 text-navy-400" />} />
          <CardBody className="divide-y divide-navy-100 pt-1">
            <Toggle checked={prefs.emailResults} onChange={(v) => update({ emailResults: v })} label="Email me my results" description="A summary after each test you submit." />
            <Toggle checked={prefs.weeklyDigest} onChange={(v) => update({ weeklyDigest: v })} label="Weekly progress digest" description="Skill score movement and recommended topics." />
          </CardBody>
        </Card>
        {DEMO_MODE && (
          <Card>
            <CardHeader title="Demo data" subtitle="Demo mode keeps all accounts and tests in this browser only." />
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
                window.location.href = href("/signin");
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
