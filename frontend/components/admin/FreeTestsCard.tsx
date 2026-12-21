"use client";

import { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminSubscriptionService } from "@/services/subscription.service";
import { useToast } from "@/contexts/ToastContext";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Field } from "@/components/common/Input";
import { ErrorState } from "@/components/common/Feedback";

/** Test settings → how many free tests every new student gets (on the track of their first test). */
export function FreeTestsCard() {
  const toast = useToast();
  const meta = useAsync(() => adminSubscriptionService.meta(), []);
  const current = meta.data?.freeTestLimit;
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (current !== undefined) setValue(String(current));
  }, [current]);

  const n = Number(value);
  const valid = value !== "" && Number.isInteger(n) && n >= 0 && n <= 1000;

  return (
    <Card>
      {/* The title says what the box is; no separate label above the box. */}
      <CardHeader title="Free tests per student" />
      <CardBody className="space-y-3">
        {meta.error ? (
          <ErrorState message={meta.error.message} onRetry={meta.reload} />
        ) : (
          <form
            className="flex items-start gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!valid) return;
              setSaving(true);
              try {
                await adminSubscriptionService.setFreeTests(n);
                toast.success(`Free tests set to ${n}`);
                meta.reload();
              } catch (err) {
                toast.error("Couldn't save", err instanceof Error ? err.message : undefined);
              } finally {
                setSaving(false);
              }
            }}
          >
            <div className="flex-1">
              <Field
                label=""
                aria-label="Free tests per student"
                className="[&>label]:hidden"
                type="number"
                min={0}
                max={1000}
                value={value}
                disabled={current === undefined}
                onChange={(e) => setValue(e.target.value)}
                error={value === "" || valid ? undefined : "Enter 0–1000"}
                icon={<Gift className="h-4 w-4" />}
              />
            </div>
            <Button type="submit" className="h-11" loading={saving} disabled={!valid || n === current}>
              Save
            </Button>
          </form>
        )}
      </CardBody>
    </Card>
  );
}
