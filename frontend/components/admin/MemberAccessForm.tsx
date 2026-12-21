"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BadgeCheck, BookmarkCheck, Check, Plus, RotateCcw, Save, ShieldCheck, Trash2, UserCog, UserPlus } from "lucide-react";
import type { StaffMember, StaffMeta, StaffRoleItem } from "@/types/admin";
import { ApiError } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useSite } from "@/contexts/SiteContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button, ButtonLink } from "@/components/common/Button";
import { EmailField, MobileField, NameField, PasswordField, inputClass } from "@/components/common/Input";
import { emailError, mobileError, nameError } from "@/utils/validation";
import { ACTION_LABEL, ACTIONS, type AccessMap, type Action, type Section } from "@/utils/rbac";
import { cn } from "@/utils/cn";

const roleIcon = (r: StaffRoleItem) => (r.value === "reviewer" ? ShieldCheck : r.value === "content_manager" ? UserCog : BadgeCheck);

/** Same rule as the server: letters (any language), digits, spaces and & - / ( ) . */
const roleNameError = (name: string) =>
  name.trim().length < 2 ? "The role name needs at least 2 characters." : !/^[\p{L}\p{N}][\p{L}\p{N} &\-/().]*$/u.test(name.trim()) ? "Use letters, numbers and spaces (also & - / ( ) .)." : undefined;

/** At least 8 characters with a letter and a digit (same as the server). */
const passwordError = (p: string) => (p.length < 8 || !/[A-Za-z]/.test(p) || !/\d/.test(p) ? "At least 8 characters, with letters and numbers." : undefined);

const copy = (a: AccessMap): AccessMap => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, [...(v ?? [])]]));

/**
 * Team → Add member / Edit access, as a full page: 1) the role, 2) the member's details (new members only),
 * 3) the sections they may open and, in each, what they may do — View, Add, Update, Delete.
 * Choosing a role fills in its usual access; anything can then be changed. The server checks the same rules.
 */
export function MemberAccessForm({ meta, member, summary }: { meta: StaffMeta; member?: StaffMember; summary?: ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const { href } = useSite();
  const editing = !!member;
  const confirm = useConfirm();
  // Every role: the built-in ones and any the super admin added (more can be added right here).
  const [roles, setRoles] = useState<StaffRoleItem[]>(meta.roles);
  const defaults = (key: string) => copy(roles.find((r) => r.value === key)?.access ?? {});

  const [role, setRole] = useState<string>(member?.role ?? meta.roles[0]?.value ?? "reviewer");
  const [access, setAccess] = useState<AccessMap>(() => (member ? copy(member.access) : copy(meta.roles[0]?.access ?? {})));
  const [newRole, setNewRole] = useState("");
  const [newRoleError, setNewRoleError] = useState<string | undefined>();
  const [roleBusy, setRoleBusy] = useState<string | null>(null);
  const current = roles.find((r) => r.value === role);
  const [form, setForm] = useState({ name: "", email: "", mobile: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [saving, setSaving] = useState(false);

  const groups = useMemo(() => {
    const out: { name: string; sections: StaffMeta["sections"] }[] = [];
    for (const s of meta.sections) {
      const g = out.find((x) => x.name === s.group);
      if (g) g.sections.push(s);
      else out.push({ name: s.group, sections: [s] });
    }
    return out;
  }, [meta.sections]);

  const has = (section: Section, action: Action) => !!access[section]?.includes(action);
  const sectionOf = (key: Section) => meta.sections.find((s) => s.key === key)!;

  /** Turns one action on / off. Any action needs View; taking View away clears the row. */
  const toggle = (section: Section, action: Action, on: boolean) => {
    setErrors((e) => ({ ...e, access: undefined }));
    setAccess((prev) => {
      const allowed = sectionOf(section).actions;
      let next = new Set(prev[section] ?? []);
      if (on) {
        next.add(action);
        next.add("view");
      } else if (action === "view") {
        next = new Set();
      } else {
        next.delete(action);
      }
      const list = allowed.filter((a) => next.has(a));
      const copyOf = { ...prev };
      if (list.length) copyOf[section] = list;
      else delete copyOf[section];
      return copyOf;
    });
  };

  /** The whole row: everything the section allows, or nothing. */
  const toggleRow = (section: Section, on: boolean) => {
    setErrors((e) => ({ ...e, access: undefined }));
    setAccess((prev) => {
      const copyOf = { ...prev };
      if (on) copyOf[section] = [...sectionOf(section).actions];
      else delete copyOf[section];
      return copyOf;
    });
  };

  /** One column for every section that has it (Add, Update, Delete also turn View on). */
  const columnState = (action: Action) => {
    const rows = meta.sections.filter((s) => s.actions.includes(action));
    const n = rows.filter((s) => has(s.key, action)).length;
    return { all: n === rows.length && n > 0, some: n > 0 && n < rows.length };
  };
  const toggleColumn = (action: Action) => {
    const on = !columnState(action).all;
    for (const s of meta.sections) if (s.actions.includes(action)) toggle(s.key, action, on);
  };

  const pickRole = (key: string) => {
    setRole(key);
    setAccess(defaults(key));
    setErrors((e) => ({ ...e, access: undefined, role: undefined }));
  };

  /** "Add new role": creates it (no access yet) and selects it; the ticks below become its starting access. */
  const addRole = async () => {
    const name = newRole.trim().replace(/\s+/g, " ");
    const er = roleNameError(name) ?? (roles.some((r) => r.name.toLowerCase() === name.toLowerCase()) ? "A role with this name already exists." : undefined);
    setNewRoleError(er);
    if (er) return;
    setRoleBusy("add");
    try {
      const created = await adminService.addStaffRole({ name });
      setRoles((prev) => [...prev, created]);
      setNewRole("");
      pickRole(created.value);
      toast.success(`Role “${created.name}” added`, "Tick what this role can do below. The first member you save remembers it as the role’s starting access.");
    } catch (e) {
      setNewRoleError(e instanceof ApiError ? (e.field("name") ?? e.message) : "Couldn’t add the role.");
    } finally {
      setRoleBusy(null);
    }
  };

  /** Delete a role the super admin added (only while nobody has it). */
  const deleteRole = async (r: StaffRoleItem) => {
    const ok = await confirm({ title: `Delete the role “${r.name}”?`, message: "It is removed from the role list. No member has this role, so nobody loses access.", confirmLabel: "Delete role", tone: "danger" });
    if (!ok) return;
    setRoleBusy(r.value);
    try {
      await adminService.deleteStaffRole(r.value);
      const rest = roles.filter((x) => x.value !== r.value);
      setRoles(rest);
      if (role === r.value && rest[0]) pickRole(rest[0].value);
      toast.success(`Role “${r.name}” deleted`);
    } catch (e) {
      toast.error("Couldn’t delete the role", e instanceof Error ? e.message : undefined);
    } finally {
      setRoleBusy(null);
    }
  };

  /** Save the ticks below as what new members of this role start with. */
  const saveAsRoleDefault = async () => {
    if (!current) return;
    setRoleBusy("default");
    try {
      const saved = await adminService.updateStaffRole(current.value, { access });
      setRoles((prev) => prev.map((x) => (x.value === saved.value ? saved : x)));
      toast.success(`Saved for “${saved.name}”`, "New members of this role start with this access.");
    } catch (e) {
      toast.error("Couldn’t save the role’s access", e instanceof Error ? e.message : undefined);
    } finally {
      setRoleBusy(null);
    }
  };

  const sectionCount = Object.keys(access).length;
  const actionCount = Object.values(access).reduce((n, a) => n + (a?.length ?? 0), 0);

  const submit = async () => {
    const er: Record<string, string | undefined> = editing
      ? {}
      : { name: nameError(form.name, true), email: emailError(form.email, true), mobile: mobileError(form.mobile, true), password: passwordError(form.password) };
    if (!sectionCount) er.access = "Give access to at least one section.";
    setErrors(er);
    if (Object.values(er).some(Boolean)) {
      toast.error("Please check the form", er.access ?? "Some details need fixing.");
      return;
    }
    setSaving(true);
    try {
      // A new role with no starting access yet remembers what its first member gets.
      if (current && !current.system && !Object.keys(current.access).length) {
        const saved = await adminService.updateStaffRole(current.value, { access });
        setRoles((prev) => prev.map((x) => (x.value === saved.value ? saved : x)));
      }
      if (member) {
        const m = await adminService.updateStaff(member.id, { role, access });
        toast.success(`${m.name}’s access saved`, "They were signed out and see the new access when they sign in again.");
      } else {
        const m = await adminService.addStaff({ ...form, role, access });
        toast.success(`${m.name} added`, `They sign in with ${m.email} and the password you set.`);
      }
      router.push(href("/team"));
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) {
        const fieldErrors = Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k.startsWith("access") ? "access" : k, v[0]]));
        setErrors(fieldErrors);
        toast.error("Please check the form", Object.values(fieldErrors)[0]);
      } else {
        toast.error(editing ? "Couldn’t save the access" : "Couldn’t add the member", e instanceof Error ? e.message : undefined);
      }
    } finally {
      setSaving(false);
    }
  };

  const set = (p: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...p }));
    setErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(p).map((k) => [k, undefined])) }));
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <PageHeader
        title={editing ? member.name : "Add a team member"}
        description={editing ? "Their details, sign-in, and what they can open and do." : "Choose a role, fill in their details, then choose what they can open and do."}
        action={
          <ButtonLink href={href("/team")} variant="outline" leftIcon={<ArrowLeft />}>
            Back
          </ButtonLink>
        }
      />

      <div className="space-y-6">
        {summary}
        {/* 1. Role */}
        <Card>
          <CardHeader title="1. Role" subtitle="Choose a role — it fills in its usual access below, and you can change any of it. Need another kind of job? Add a new role." />
          <CardBody className="space-y-4">
            <div role="radiogroup" aria-label="Role" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {roles.map((r) => {
                const Icon = roleIcon(r);
                const selected = role === r.value;
                const count = Object.keys(r.access).length;
                return (
                  <div key={r.value} className="relative">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => pickRole(r.value)}
                      className={cn("flex h-full w-full flex-col rounded-xl border p-4 pr-10 text-left transition", selected ? "border-royal-400 bg-royal-50/60 ring-2 ring-royal-500/20" : "border-navy-200 hover:border-navy-300")}
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                        <Icon className="h-4 w-4 shrink-0 text-royal-600" />
                        <span className="truncate">{r.name}</span>
                      </span>
                      <span className="mt-1 block flex-1 text-xs text-navy-500">
                        {r.description ?? (count ? `Starts with ${count} ${count === 1 ? "section" : "sections"}.` : "New role — tick what it can do below.")}
                      </span>
                      <span className="mt-2 block text-[11px] font-medium text-navy-400">
                        {r.system ? "Built in" : "Added by you"} · {r.members} {r.members === 1 ? "member" : "members"}
                      </span>
                    </button>
                    {selected ? (
                      <Check className="pointer-events-none absolute right-3.5 top-4 h-4 w-4 text-royal-600" />
                    ) : (
                      !r.system &&
                      r.members === 0 && (
                        <button
                          type="button"
                          onClick={() => void deleteRole(r)}
                          disabled={roleBusy === r.value}
                          title={`Delete the role “${r.name}”`}
                          aria-label={`Delete the role ${r.name}`}
                          className="absolute right-2 top-2.5 rounded-lg p-1.5 text-navy-300 transition hover:bg-danger-50 hover:text-danger-600 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add new role */}
            <div className="rounded-xl border border-dashed border-navy-200 p-4">
              <label htmlFor="new-role" className="text-sm font-semibold text-navy-900">
                Add new role
              </label>
              <p className="mt-0.5 text-xs text-navy-500">E.g. “Accounts Manager” or “Support Team”. Then tick below what this role can do.</p>
              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-start">
                <div className="flex-1">
                  <input
                    id="new-role"
                    value={newRole}
                    maxLength={40}
                    placeholder="Role name"
                    onChange={(e) => (setNewRole(e.target.value.replace(/\s{2,}/g, " ")), setNewRoleError(undefined))}
                    onBlur={() => newRole.trim() && setNewRoleError(roleNameError(newRole))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void addRole();
                      }
                    }}
                    aria-invalid={!!newRoleError}
                    className={cn(inputClass, newRoleError && "border-danger-500 focus:border-danger-500 focus:ring-danger-500/20")}
                  />
                  {newRoleError && <p className="mt-1 text-xs text-danger-600">{newRoleError}</p>}
                </div>
                <Button type="button" variant="outline" leftIcon={<Plus />} loading={roleBusy === "add"} onClick={() => void addRole()}>
                  Add role
                </Button>
              </div>
            </div>
            {errors.role && <p className="text-sm text-danger-600">{errors.role}</p>}
          </CardBody>
        </Card>

        {/* 2. Details (new members only) */}
        {!editing && (
          <Card>
            <CardHeader title="2. Details" subtitle="They sign in on the normal sign-in page with this email and password." />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              <NameField label="Full name" value={form.name} onValueChange={(v) => set({ name: v })} error={errors.name} />
              <EmailField label="Email (used to sign in)" value={form.email} onValueChange={(v) => set({ email: v })} error={errors.email} />
              <MobileField label="Mobile number" value={form.mobile} onValueChange={(v) => set({ mobile: v })} error={errors.mobile} />
              <PasswordField
                label="Password"
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => set({ password: e.target.value })}
                onBlur={() => form.password && setErrors((er) => ({ ...er, password: passwordError(form.password) }))}
                error={errors.password}
                hint="At least 8 characters, with letters and numbers. Share it with them; they can change it later."
              />
            </CardBody>
          </Card>
        )}

        {/* 3. Sections × actions */}
        <Card>
          <CardHeader
            title={`${editing ? "2" : "3"}. Sections and what they can do`}
            subtitle="Tick a section to let them open it, then choose View, Add, Update or Delete. Add, Update and Delete include View. N/A means that page has no such action (e.g. Dashboard and Results can only be viewed)."
            action={
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="ghost" onClick={() => setAccess(Object.fromEntries(meta.sections.map((s) => [s.key, [...s.actions]])))}>
                  Select all
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setAccess({})}>
                  Clear all
                </Button>
                <Button type="button" size="sm" variant="ghost" leftIcon={<RotateCcw />} onClick={() => setAccess(defaults(role))}>
                  Role defaults
                </Button>
                <Button type="button" size="sm" variant="ghost" leftIcon={<BookmarkCheck />} loading={roleBusy === "default"} disabled={!sectionCount} onClick={() => void saveAsRoleDefault()} title="New members of this role start with these ticks">
                  Save for {current?.name ?? "role"}
                </Button>
              </div>
            }
          />
          {/* Phones: each section on a line of its own, its four ticks in four columns underneath. */}
          <div className="sm:overflow-x-auto">
            <table className="block w-full text-sm sm:table sm:min-w-[640px] max-sm:[&_tbody]:block max-sm:[&_thead]:block">
              <thead>
                <tr className="grid grid-cols-4 border-y border-navy-100 bg-navy-50/60 text-left text-xs font-semibold uppercase tracking-wide text-navy-500 sm:table-row">
                  <th className="hidden px-5 py-3 sm:table-cell">Section</th>
                  {ACTIONS.map((a) => {
                    const st = columnState(a);
                    return (
                      <th key={a} className="block px-1 py-2.5 text-center sm:table-cell sm:w-24 sm:px-2 sm:py-3">
                        <label className="inline-flex cursor-pointer flex-col items-center gap-1.5">
                          {ACTION_LABEL[a]}
                          <input
                            type="checkbox"
                            className="h-4 w-4 cursor-pointer accent-royal-600"
                            checked={st.all}
                            ref={(el) => {
                              if (el) el.indeterminate = st.some;
                            }}
                            onChange={() => toggleColumn(a)}
                            aria-label={`${ACTION_LABEL[a]} in every section`}
                          />
                        </label>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.name}>
                    <tr className="block sm:table-row">
                      <td colSpan={5} className="block bg-white px-4 pb-1.5 pt-4 sm:table-cell sm:px-5 text-[11px] font-bold uppercase tracking-wider text-navy-400">
                        {g.name}
                      </td>
                    </tr>
                    {g.sections.map((s) => {
                      const on = !!access[s.key]?.length;
                      const full = s.actions.every((a) => has(s.key, a));
                      return (
                        <tr key={s.key} className={cn("grid grid-cols-4 border-t border-navy-50 transition sm:table-row", on ? "bg-royal-50/40" : "hover:bg-navy-50/40")}>
                          <td className="col-span-4 block px-4 pb-2 pt-3 sm:table-cell sm:px-5 sm:py-3">
                            <label className="flex cursor-pointer items-start gap-3">
                              <input
                                type="checkbox"
                                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-royal-600"
                                checked={on}
                                ref={(el) => {
                                  if (el) el.indeterminate = on && !full;
                                }}
                                onChange={() => toggleRow(s.key, !on)}
                                aria-label={`Access to ${s.label}`}
                              />
                              <span className="min-w-0">
                                <span className="block font-semibold text-navy-900">{s.label}</span>
                                <span className="block text-xs text-navy-500">{s.description}</span>
                              </span>
                            </label>
                          </td>
                          {ACTIONS.map((a) => (
                            <td key={a} className="flex flex-col items-center gap-1 px-1 pb-3 text-center sm:table-cell sm:px-2 sm:py-3">
                              <span className="text-[10px] font-medium uppercase tracking-wide text-navy-400 sm:hidden">{ACTION_LABEL[a]}</span>
                              {s.actions.includes(a) ? (
                                <input
                                  type="checkbox"
                                  className="h-4 w-4 cursor-pointer accent-royal-600"
                                  checked={has(s.key, a)}
                                  onChange={(e) => toggle(s.key, a, e.target.checked)}
                                  aria-label={`${ACTION_LABEL[a]} in ${s.label}`}
                                />
                              ) : (
                                <span
                                  className="inline-block cursor-help rounded bg-navy-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-navy-300"
                                  title={`${s.label} has no ${ACTION_LABEL[a]} action. Only ${s.actions.map((x) => ACTION_LABEL[x]).join(", ")} can be given here.`}
                                >
                                  N/A
                                </span>
                              )}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-navy-100 px-5 py-3 text-xs text-navy-500">
            Team (adding members and changing access) stays with the super admin only.
          </div>
        </Card>

        {errors.access && <p className="rounded-xl bg-danger-50 p-3 text-sm text-danger-700">{errors.access}</p>}

        <div className="sticky bottom-0 z-10 -mx-1 flex flex-col gap-3 rounded-2xl border border-navy-100 bg-white/95 p-4 shadow-card backdrop-blur sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-navy-600">
            <b className="text-navy-900">{current?.name ?? "No role"}</b> · {sectionCount} {sectionCount === 1 ? "section" : "sections"}, {actionCount} {actionCount === 1 ? "permission" : "permissions"}
            {editing && <span className="block text-xs text-navy-400">Saving signs them out; they see the new access when they sign in again.</span>}
          </p>
          <div className="flex gap-2">
            <ButtonLink href={href("/team")} variant="outline">
              Cancel
            </ButtonLink>
            <Button type="submit" loading={saving} leftIcon={editing ? <Save /> : <UserPlus />}>
              {editing ? "Save access" : "Add member"}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
