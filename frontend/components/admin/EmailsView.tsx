"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Mail, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/common/Badge";
import { Button, ButtonLink } from "@/components/common/Button";
import { Card, CardHeader } from "@/components/common/Card";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { Modal } from "@/components/common/Modal";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { useAuth } from "@/contexts/AuthContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useSite } from "@/contexts/SiteContext";
import { useAction } from "@/hooks/useAction";
import { useAsync } from "@/hooks/useAsync";
import { emailService } from "@/services/email.service";
import type { EmailInfo, EmailReader, EmailTemplateCard } from "@/types/email";
import { cn } from "@/utils/cn";
import { palette } from "@/utils/emailColors";
import { can } from "@/utils/rbac";
import { EMAIL_ICONS } from "./email/icons";
import { EmailFrame } from "./EmailFrame";

const TO: Record<EmailReader, string> = { student: "To the student", parent: "To the parent", owner: "To you" };

/** Every email the website sends. Choose one, then the template it is sent with. */
export function EmailsView() {
  const { user } = useAuth();
  const { href: link } = useSite();
  const { data, error, reload } = useAsync(() => emailService.emails());
  const wanted = useSearchParams().get("email");
  const email = data?.emails.find((e) => e.key === wanted) ?? data?.emails[0];
  const href = (key: string) => link(`/emails?email=${key}`);

  return (
    <>
      <PageHeader
        title="Email Templates"
        description="How each email looks."
        action={
          email &&
          can(user, "emails.add") && (
            <ButtonLink href={link(`/emails/new?email=${email.key}`)} size="sm" leftIcon={<Plus className="h-4 w-4" />}>
              Add template
            </ButtonLink>
          )
        }
      />
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : !data || !email ? (
        <CardSkeleton label="Loading email templates…" lines={8} />
      ) : (
        <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <EmailTabs emails={data.emails} current={email.key} href={href} />
          <Card className="no-hover hidden overflow-hidden p-2 lg:block">
            <nav aria-label="Emails">
              <ul className="space-y-1">
                {data.emails.map((e) => (
                  <li key={e.key}>
                    <Link
                      href={href(e.key)}
                      replace
                      scroll={false}
                      aria-current={e.key === email.key || undefined}
                      className={cn("flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60", e.key === email.key ? "bg-navy-900 text-white" : "text-navy-800 hover:bg-navy-50")}
                    >
                      <EmailBadge look={e.inUse ?? e.starter} />
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold leading-5">{e.label}</span>
                        <span className={cn("block text-[12px] leading-4", e.key === email.key ? "text-navy-200" : "text-navy-500")}>{e.when}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </Card>
          <Templates key={email.key} email={email} onChosen={reload} />
        </div>
      )}
    </>
  );
}

/** Phones and tablets: the emails side by side, to swipe and tap. The chosen one moves into view. */
function EmailTabs({ emails, current, href }: { emails: EmailInfo[]; current: string; href: (key: string) => string }) {
  const row = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const at = emails.findIndex((e) => e.key === current);
    if (row.current) toCentre(row.current, at, "smooth");
  }, [emails, current]);
  return (
    <nav aria-label="Emails" className="-mx-3 min-w-0 sm:-mx-5 lg:hidden">
      <ul ref={row} className="no-scrollbar relative flex gap-2 overflow-x-auto overscroll-x-contain px-3 py-0.5 sm:px-5">
        {emails.map((e) => (
          <li key={e.key} className="shrink-0">
            <Link
              href={href(e.key)}
              replace
              scroll={false}
              aria-current={e.key === current || undefined}
              className={cn(
                "flex items-center gap-2 whitespace-nowrap rounded-2xl border p-1.5 pr-3.5 text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
                e.key === current ? "border-navy-900 bg-navy-900 text-white" : "border-navy-100 bg-white text-navy-800 active:bg-navy-50",
              )}
            >
              <EmailBadge look={e.inUse ?? e.starter} />
              {e.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Scroll a sideways row so that its child number `at` is in the middle. The page itself doesn't move. */
function toCentre(row: HTMLElement, at: number, behavior: ScrollBehavior) {
  const child = row.children[at] as HTMLElement | undefined;
  if (child) row.scrollTo({ left: child.offsetLeft - (row.clientWidth - child.offsetWidth) / 2, behavior });
}

/** The colour and icon of the template in use: every email is easy to find. */
function EmailBadge({ look }: { look: { color: string; icon: string | null } }) {
  const c = palette(look.color);
  const Icon = EMAIL_ICONS[look.icon ?? ""] ?? Mail;
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] ring-1 ring-white/20" style={{ background: c.base, color: c.on }} aria-hidden>
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

function Templates({ email, onChosen }: { email: EmailInfo; onChosen: () => void }) {
  const { user } = useAuth();
  const { href } = useSite();
  const mayUpdate = can(user, "emails.update");
  const mayDelete = can(user, "emails.delete");
  const { data, error, loading, reload } = useAsync(() => emailService.templates(email.key));
  const { busy, run } = useAction();
  const confirm = useConfirm();
  const [open, setOpen] = useState<EmailTemplateCard | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const edit = (t: EmailTemplateCard) => href(`/emails/${t.id}`);

  // Phones: the templates are cards to swipe through. The one in use comes first (the API sorts them).
  const row = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  const swiped = () => {
    const el = row.current!;
    const middle = el.scrollLeft + el.clientWidth / 2;
    const away = [...el.children].map((c) => Math.abs((c as HTMLElement).offsetLeft + (c as HTMLElement).offsetWidth / 2 - middle));
    setAt(away.indexOf(Math.min(...away)));
  };

  const choose = async (t: EmailTemplateCard) => {
    if (!(await run(t.id, () => emailService.use(t.id), `“${t.name}” is now in use`, "The next email is sent with it."))) return;
    close();
    reload();
    onChosen();
  };
  const remove = async (t: EmailTemplateCard) => {
    if (!(await confirm({ title: `Delete “${t.name}”?`, message: "The template is removed for good.", confirmLabel: "Delete", tone: "danger" }))) return;
    if (await run(t.id, () => emailService.remove(t.id), "Template deleted")) reload();
  };

  return (
    <Card className="no-hover min-w-0 pb-3 sm:pb-5">
      <CardHeader title={email.label} subtitle={`${email.when} · ${TO[email.to]}`} />
      {error ? (
        <div className="p-3 sm:px-5">
          <ErrorState message={error.message} onRetry={reload} />
        </div>
      ) : !data ? (
        <CardSkeleton label="Loading email templates…" lines={6} className="border-0 shadow-none" />
      ) : (
        <ul
          ref={row}
          onScroll={swiped}
          className={cn(
            "relative mt-3 gap-3 px-3 py-px transition-opacity sm:mt-4 sm:grid sm:grid-cols-2 sm:gap-4 sm:px-5 xl:grid-cols-3",
            "max-sm:no-scrollbar max-sm:flex max-sm:snap-x max-sm:snap-mandatory max-sm:overflow-x-auto max-sm:overscroll-x-contain",
            loading && "opacity-60",
          )}
          aria-busy={loading}
        >
          {data.map((t) => (
            <li key={t.id} className={cn("flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white max-sm:shrink-0 max-sm:snap-center", data.length > 1 ? "max-sm:w-[86%]" : "max-sm:w-full", t.active ? "border-success-600 ring-1 ring-success-600" : "border-navy-100")}>
              <button type="button" onClick={() => setOpen(t)} aria-label={`Look at ${t.name}`} className="group relative block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-royal-500">
                <EmailFrame crop html={t.html} title={t.name} className="aspect-[6/7] w-full" />
                <span className="absolute inset-0 transition-colors group-hover:bg-navy-900/5" aria-hidden />
              </button>
              <div className="flex flex-1 flex-col gap-2.5 border-t border-navy-100 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="break-words text-[14.5px] font-semibold leading-snug text-navy-900">{t.name}</h3>
                    <p className="mt-0.5 break-words text-[12.5px] text-navy-500">{t.subject}</p>
                  </div>
                  {t.active && (
                    <Badge tone="success" className="shrink-0" icon={<Check className="h-3 w-3" />}>
                      In use
                    </Badge>
                  )}
                </div>
                {mayUpdate && (
                  <div className="mt-auto flex gap-1.5">
                    {!t.active && (
                      <Button size="sm" className="flex-1 max-sm:h-10" loading={busy === t.id} disabled={busy !== null} onClick={() => void choose(t)}>
                        Use this
                      </Button>
                    )}
                    <ButtonLink href={edit(t)} size="sm" variant="outline" className="flex-1 max-sm:h-10" leftIcon={<Pencil />}>
                      Edit
                    </ButtonLink>
                    {!t.active && mayDelete && (
                      <Button size="sm" variant="ghost" className="px-2 text-danger-600 hover:bg-danger-50 hover:text-danger-700 max-sm:h-10 max-sm:w-10" aria-label={`Delete ${t.name}`} title="Delete" disabled={busy !== null} onClick={() => void remove(t)}>
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && data.length > 1 && (
        <div className="mt-2 flex items-center justify-center sm:hidden">
          {data.length <= 8 &&
            data.map((t, i) => (
              <button key={t.id} type="button" onClick={() => row.current && toCentre(row.current, i, "smooth")} aria-label={`Go to ${t.name}`} aria-current={i === at || undefined} className="grid h-8 min-w-5 place-items-center px-0.5">
                <span className={cn("h-2 rounded-full transition-all duration-200", i === at ? "w-5 bg-navy-900" : "w-2 bg-navy-200")} />
              </button>
            ))}
          <span className="ml-2 text-[12.5px] font-medium tabular-nums text-navy-500">
            {at + 1} of {data.length}
          </span>
        </div>
      )}
      <Modal
        size="lg"
        open={!!open}
        onClose={close}
        title={open?.name ?? "Template"}
        description="The names and numbers are examples."
        footer={
          open &&
          mayUpdate && (
            <>
              <ButtonLink href={edit(open)} variant="outline" leftIcon={<Pencil className="h-4 w-4" />}>
                Edit
              </ButtonLink>
              {!open.active && (
                <Button loading={busy === open.id} onClick={() => void choose(open)}>
                  Use this
                </Button>
              )}
            </>
          )
        }
      >
        {open && <EmailFrame html={open.html} title={open.name} className="w-full rounded-xl ring-1 ring-inset ring-navy-100" />}
      </Modal>
    </Card>
  );
}
