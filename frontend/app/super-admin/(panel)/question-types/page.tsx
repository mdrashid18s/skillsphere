"use client";

import { useEffect, useState } from "react";
import { CircleCheck, ListChecks, Lock, Save } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SwitchRow } from "@/components/admin/BadgeRulesEditor";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import type { MarkingScheme, QuestionTypeItem } from "@/types/admin";
import { can } from "@/utils/rbac";
import { cn } from "@/utils/cn";

/**
 * How a multiple-correct answer can be marked. The examples use a 4-mark question with 1 negative mark
 * whose correct options are A and C.
 */
const SCHEMES: { value: Exclude<MarkingScheme, "standard">; title: string; rule: string[]; example: string }[] = [
  {
    value: "partial",
    title: "Partial marks (JEE Advanced style)",
    rule: ["Every correct option ticked and no wrong one: full marks.", "Some correct options and no wrong one: +1 for each correct option ticked.", "Any wrong option ticked: minus the negative marks."],
    example: "A, C → +4 · A only → +1 · A, B → −1 · nothing → 0",
  },
  {
    value: "all_or_nothing",
    title: "All or nothing",
    rule: ["Exactly the correct options ticked: full marks.", "Anything else (missing one, or a wrong one): minus the negative marks."],
    example: "A, C → +4 · A only → −1 · A, B → −1 · nothing → 0",
  },
  {
    value: "all_or_nothing_no_negative",
    title: "All or nothing, no minus",
    rule: ["Exactly the correct options ticked: full marks.", "Anything else: 0 — no negative marks for this type."],
    example: "A, C → +4 · A only → 0 · A, B → 0 · nothing → 0",
  },
];

interface Draft {
  description: string;
  markingScheme: MarkingScheme;
  active: boolean;
}

const draftOf = (t: QuestionTypeItem): Draft => ({ description: t.description ?? "", markingScheme: t.markingScheme, active: t.active });

function TypeCard({ type, editable, onSaved }: { type: QuestionTypeItem; editable: boolean; onSaved: (t: QuestionTypeItem) => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => draftOf(type));
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft(draftOf(type)), [type]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(type));
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  const save = async () => {
    setSaving(true);
    try {
      const saved = await adminService.updateQuestionType(type.value, {
        description: draft.description.trim() || null,
        ...(type.multiple ? { markingScheme: draft.markingScheme } : {}),
        ...(type.multiple ? { active: draft.active } : {}),
      });
      onSaved(saved);
      toast.success(`${type.shortName} saved`, "Tests submitted from now on use this. Results already out stay as they are.");
    } catch (e) {
      toast.error("Couldn’t save", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {type.name}
            {type.active ? <Badge tone="success">On</Badge> : <Badge tone="neutral">Switched off</Badge>}
          </span>
        }
        subtitle={
          <>
            {type.multiple ? `${type.minCorrect} to ${type.maxCorrect} of the options are correct; students tick every correct one.` : "Exactly one of the options (2 to 6 per question) is correct."} {(type.questions ?? 0).toLocaleString("en-IN")} questions in the bank.
          </>
        }
        action={
          editable && (
            <Button size="sm" leftIcon={<Save className="h-4 w-4" />} onClick={() => void save()} loading={saving} disabled={!dirty || saving}>
              Save
            </Button>
          )
        }
      />
      <CardBody className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-semibold text-navy-900">How an answer is marked</p>
          {type.multiple ? (
            <div role="radiogroup" aria-label={`Marking for ${type.shortName}`} className="grid gap-3 lg:grid-cols-3">
              {SCHEMES.map((s) => {
                const on = draft.markingScheme === s.value;
                return (
                  <label
                    key={s.value}
                    className={cn(
                      "flex cursor-pointer flex-col rounded-2xl border p-4 transition",
                      on ? "border-primary-500 bg-primary-50/60 ring-1 ring-primary-500/30" : "border-navy-200 hover:border-primary-300",
                      !editable && "cursor-default",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <input type="radio" name={`scheme-${type.value}`} checked={on} disabled={!editable} onChange={() => set({ markingScheme: s.value })} className="h-4 w-4 border-navy-300 text-primary-700 focus:ring-primary-500" />
                      <span className="text-sm font-semibold text-navy-900">{s.title}</span>
                    </span>
                    <ul className="mt-2 list-disc space-y-1 pl-9 text-xs text-navy-600">
                      {s.rule.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                    <p className="mt-3 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] text-navy-500 ring-1 ring-inset ring-navy-100">
                      <b className="text-navy-700">Example</b> (4 marks, −1, correct A and C): {s.example}
                    </p>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="flex items-start gap-2 rounded-xl border border-navy-100 bg-navy-50/50 p-3.5 text-sm text-navy-700">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-navy-400" />
              Right answer: full marks. Wrong answer: minus the course’s negative marks (set in Test Settings). Not answered: 0. This can’t be changed.
            </p>
          )}
        </div>

        {type.multiple ? (
          editable ? (
            <SwitchRow
              title="Writers can add this type"
              hint="Switched off: it is no longer offered in the question editor or bulk import. Questions already written keep working in tests."
              checked={draft.active}
              onChange={(v) => set({ active: v })}
            />
          ) : null
        ) : (
          <p className="flex items-center gap-2 text-xs text-navy-500">
            <CircleCheck className="h-4 w-4 text-success-600" /> Always on — every test uses single-correct questions.
          </p>
        )}

        <div>
          <label htmlFor={`desc-${type.value}`} className="mb-1.5 block text-sm font-medium text-navy-700">
            Note for writers <span className="font-normal text-navy-400">(optional)</span>
          </label>
          <textarea
            id={`desc-${type.value}`}
            rows={2}
            maxLength={300}
            value={draft.description}
            disabled={!editable}
            onChange={(e) => set({ description: e.target.value })}
            placeholder={type.multiple ? "e.g. Use for JEE Advanced style questions with two or more answers." : "e.g. The usual question with one answer."}
            className="w-full rounded-xl border border-navy-200 bg-white px-3.5 py-2.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100 disabled:bg-navy-50"
          />
        </div>
      </CardBody>
    </Card>
  );
}

/** Settings → Question Types: single correct and multiple correct, and how multiple-correct answers are marked. */
export default function QuestionTypesPage() {
  const { user } = useAuth();
  const { data, loading, error, reload, setData } = useAsync(() => adminService.questionTypes(), []);
  const editable = can(user, "question_types.update");

  return (
    <RequirePermission perm="question_types">
      <PageHeader title="Question Types" description="The kinds of question in the bank, and how a multiple-correct answer is marked in tests." />
      <p className="mb-5 flex items-start gap-2 rounded-xl border border-primary-100 bg-primary-50/60 px-4 py-3 text-sm text-primary-900">
        <ListChecks className="mt-0.5 h-4 w-4 shrink-0" />
        Changes apply to tests submitted from now on. Results that are already out don’t change.
      </p>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading || !data ? (
        <CardSkeleton />
      ) : (
        <div className="space-y-5">
          {data.map((t) => (
            <TypeCard key={t.value} type={t} editable={editable} onSaved={(saved) => setData(data.map((x) => (x.value === saved.value ? saved : x)))} />
          ))}
        </div>
      )}
    </RequirePermission>
  );
}
