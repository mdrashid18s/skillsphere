"use client";

import { useEffect, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { KeyRound, Lock, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Field, PasswordField } from "@/components/common/Input";
import { Badge } from "@/components/common/Badge";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { twoFactorApi } from "@/services/auth.service";

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 6);

/**
 * 2-step sign-in for the admin account: scan the QR code with Google Authenticator / Microsoft
 * Authenticator / Authy, confirm one code, and from then on every sign-in also asks for the app's code.
 */
export function TwoFactorCard() {
  const toast = useToast();
  const { user, refresh } = useAuth();
  const enabled = !!user?.twoFactorEnabled;
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!setup) return setQr(null);
    QRCode.toDataURL(setup.otpauthUrl, { margin: 1, width: 200, color: { dark: "#18202F", light: "#FFFFFF" } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [setup]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const start = () => run(async () => setSetup(await twoFactorApi.setup()));

  const confirm = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await twoFactorApi.confirm(code);
      setSetup(null);
      setCode("");
      await refresh();
      toast.success("2-step sign-in is on", "From now on, signing in also asks for the code from your app.");
    });
  };

  const disable = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await twoFactorApi.disable(password, code);
      setPassword("");
      setCode("");
      await refresh();
      toast.success("2-step sign-in is off");
    });
  };

  return (
    <Card>
      <CardHeader
        title="2-step sign-in"
        subtitle="Protects the admin account: after the password, sign-in also needs a 6-digit code from an authenticator app on your phone."
        action={enabled ? <Badge tone="success" icon={<ShieldCheck className="h-3 w-3" />}>On</Badge> : <Badge tone="warning">Off</Badge>}
      />
      <CardBody>
        {enabled ? (
          <form onSubmit={disable} noValidate className="grid gap-5 sm:grid-cols-2">
            <p className="text-sm text-navy-600 sm:col-span-2">To turn it off, enter your password and the current code from your app.</p>
            <PasswordField floatingMessage label="Password" autoComplete="current-password" icon={<Lock className="h-4 w-4" />} value={password} onChange={(e) => setPassword(e.target.value)} />
            <Field floatingMessage label="Code from your app" inputMode="numeric" icon={<KeyRound className="h-4 w-4" />} placeholder="123456" value={code} onChange={(e) => setCode(digits(e.target.value))} />
            <div className="sm:col-span-2">
              <Button type="submit" variant="outline" loading={busy} leftIcon={<ShieldOff className="h-4 w-4" />}>
                Turn off 2-step sign-in
              </Button>
            </div>
          </form>
        ) : setup ? (
          <form onSubmit={confirm} noValidate className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)]">
            <div className="grid h-[200px] w-[200px] place-items-center rounded-2xl border border-navy-100 bg-white p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
              {qr ? <img src={qr} alt="QR code for your authenticator app" width={184} height={184} /> : <Smartphone className="h-8 w-8 text-navy-300" />}
            </div>
            <div className="space-y-4">
              <ol className="list-decimal space-y-1.5 pl-5 text-sm text-navy-700">
                <li>Install Google Authenticator, Microsoft Authenticator or Authy on your phone.</li>
                <li>In the app, add an account and scan this QR code.</li>
                <li>Type the 6-digit code the app shows.</li>
              </ol>
              <p className="text-xs text-navy-500">
                Can&apos;t scan? Enter this key in the app: <span translate="no" className="select-all break-all rounded bg-navy-50 px-1.5 py-0.5 font-mono text-navy-800">{setup.secret}</span>
              </p>
              <Field floatingMessage label="Code from your app" inputMode="numeric" autoComplete="one-time-code" icon={<KeyRound className="h-4 w-4" />} placeholder="123456" value={code} onChange={(e) => setCode(digits(e.target.value))} />
              <div className="flex gap-2 pt-2">
                <Button type="submit" loading={busy} leftIcon={<ShieldCheck className="h-4 w-4" />}>
                  Turn on
                </Button>
                <Button type="button" variant="ghost" onClick={() => setSetup(null)} disabled={busy}>
                  Cancel
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-navy-600">Recommended: without it, anyone who learns the password controls students, results and payments.</p>
            <Button onClick={() => void start()} loading={busy} leftIcon={<Smartphone className="h-4 w-4" />}>
              Set up
            </Button>
          </div>
        )}
        {error && <p className="mt-4 rounded-xl border border-danger-500/20 bg-danger-50 px-3.5 py-2.5 text-sm text-danger-700">{error}</p>}
      </CardBody>
    </Card>
  );
}
