"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, Mail } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { usePrefs } from "@/contexts/PreferencesContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Field } from "@/components/common/Input";
import { Button } from "@/components/common/Button";
import { Avatar } from "@/components/common/Avatar";
import { Badge } from "@/components/common/Badge";
import { MIN_BIRTH_DATE, birthDateError, cityError, cleanMobile, cleanName, maxBirthDate, mobileError, nameError } from "@/utils/validation";
import { formatDate } from "@/utils/format";
import { useCatalogFacts } from "@/components/landing/useCatalogFacts";

const selectCls = "h-11 w-full rounded-xl border border-navy-200 bg-white px-3 text-[15px] text-navy-900 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100";

export default function ProfilePage() {
  const facts = useCatalogFacts();
  const { user, profile, updateProfile } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { t } = usePrefs();
  const [form, setForm] = useState({ name: "", mobile: "", currentClass: "", board: "", targetExam: "", city: "", dateOfBirth: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user || !profile) return;
    setForm({
      name: user.name,
      mobile: user.mobile,
      currentClass: profile.currentClass ? String(profile.currentClass) : "",
      board: profile.board ?? "",
      targetExam: profile.targetExam ?? "",
      city: profile.city ?? "",
      dateOfBirth: profile.dateOfBirth ?? "",
    });
  }, [user, profile]);

  if (!user || !profile) return null;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = Object.fromEntries(
      Object.entries({ name: nameError(form.name), mobile: mobileError(form.mobile), city: cityError(form.city), dateOfBirth: birthDateError(form.dateOfBirth) }).filter(([, v]) => v),
    ) as Record<string, string>;
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (!(await confirm({ title: t("confirm.saveProfile.title"), message: t("confirm.saveProfile.body"), confirmLabel: t("confirm.saveProfile.ok") }))) return;
    setSaving(true);
    try {
      await updateProfile({
        name: form.name.trim(),
        mobile: form.mobile,
        currentClass: form.currentClass ? Number(form.currentClass) : null,
        board: form.board || null,
        targetExam: form.targetExam || null,
        city: form.city.trim() || null,
        dateOfBirth: form.dateOfBirth || null,
      });
      toast.success("Profile updated");
    } catch (err) {
      toast.error("Couldn’t save your profile", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="My Profile" description="Your details help us recommend the right tests." />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card className="h-fit p-6 text-center">
          <Avatar name={user.name} size="lg" className="mx-auto" />
          <p className="mt-4 font-display text-lg font-semibold text-navy-900">{user.name}</p>
          <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-navy-500">
            <Mail className="h-3.5 w-3.5" /> {user.email}
          </p>
          <div className="mt-3 flex justify-center">
            {user.emailVerifiedAt ? (
              <Badge tone="success" icon={<BadgeCheck className="h-3.5 w-3.5" />}>
                Email verified
              </Badge>
            ) : (
              <Badge tone="warning">Unverified</Badge>
            )}
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-3 text-left">
            <div className="rounded-xl bg-navy-50 p-3">
              <dt className="text-xs text-navy-500">Tests taken</dt>
              <dd className="font-display text-lg font-semibold text-navy-900">{profile.testsCompleted}</dd>
            </div>
            <div className="rounded-xl bg-navy-50 p-3">
              <dt className="text-xs text-navy-500">Member since</dt>
              <dd className="font-display text-sm font-semibold text-navy-900">{formatDate(user.createdAt, { month: "short", year: "numeric" })}</dd>
            </div>
          </dl>
        </Card>

        <Card>
          <CardHeader title="Personal details" />
          <CardBody>
            <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: cleanName(e.target.value) })} error={errors.name} hint="Letters and spaces only" />
              <Field label="Mobile number" type="tel" inputMode="numeric" maxLength={10} value={form.mobile} onChange={(e) => setForm({ ...form, mobile: cleanMobile(e.target.value) })} error={errors.mobile} hint="10 digits, numbers only" />
              <div>
                <label htmlFor="pf-class" className="mb-1.5 block text-sm font-medium text-navy-700">
                  Current class
                </label>
                <select id="pf-class" className={selectCls} value={form.currentClass} onChange={(e) => setForm({ ...form, currentClass: e.target.value })}>
                  <option value="">Not in school / prefer not to say</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((c) => (
                    <option key={c} value={c}>
                      Class {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pf-board" className="mb-1.5 block text-sm font-medium text-navy-700">
                  Board
                </label>
                <select id="pf-board" className={selectCls} value={form.board} onChange={(e) => setForm({ ...form, board: e.target.value })}>
                  <option value="">Select board</option>
                  {["CBSE", "ICSE / ISC", "State Board"].map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pf-exam" className="mb-1.5 block text-sm font-medium text-navy-700">
                  Target exam
                </label>
                <select id="pf-exam" className={selectCls} value={form.targetExam} onChange={(e) => setForm({ ...form, targetExam: e.target.value })}>
                  <option value="">None</option>
                  {(facts.exams?.map((e) => e.label) ?? ["NEET", "JEE Main", "JEE Advanced", "CUET", "BITSAT"]).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </div>
              <Field label="City" maxLength={60} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value.replace(/[^\p{L} .-]/gu, "") })} error={errors.city} placeholder="e.g. Pune" />
              <Field label="Date of birth" type="date" min={MIN_BIRTH_DATE} max={maxBirthDate()} value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} error={errors.dateOfBirth} hint="Optional · no future dates or the last 2 years" />
              <div className="sm:col-span-2">
                <Button type="submit" loading={saving}>
                  Save changes
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
