"use client";

import { Copy, Gift, Share2 } from "lucide-react";
import { Card, CardBody } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Skeleton } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import { useAsync } from "@/hooks/useAsync";
import { referralService } from "@/services/features.service";
import { track } from "@/utils/tracker";

/** Invite friends (compact, for the My profile side column): the inviter gets extra free tests once the friend verifies their email. */
export function ReferralCard() {
  const toast = useToast();
  const { data } = useAsync(() => referralService.summary(), []);

  const message = data ? `I practise for my exams on SkillSphere. Sign up with my code ${data.code}: ${data.link}` : "";

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`);
    } catch {
      toast.info(`Copy the ${what.toLowerCase()}`, text);
    }
  };

  const share = async () => {
    track({ category: "referral", action: "share", label: data?.code });
    if (navigator.share) {
      try {
        await navigator.share({ title: "SkillSphere", text: message });
        return;
      } catch {
        /* closed the share sheet */
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener");
  };

  return (
    <Card id="invite" className="no-hover scroll-mt-24">
      <CardBody className="space-y-3">
        <div className="flex items-start gap-2.5">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-iris-50 text-iris-600 ring-1 ring-inset ring-iris-200">
            <Gift className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-navy-900">Invite friends</p>
            <p className="mt-0.5 text-[12.5px] leading-snug text-navy-500">
              {data ? (
                <>
                  You get <span className="font-semibold text-iris-600">{data.bonusPerFriend} free tests</span> for every friend who signs up with your code.
                </>
              ) : (
                "Share your code with friends."
              )}
            </p>
          </div>
        </div>

        {!data ? (
          <Skeleton className="h-10 rounded-lg" />
        ) : (
          <>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void copy(data.code, "Code")}
                title="Copy code"
                className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-dashed border-iris-300 bg-iris-50/70 px-3 py-1.5 transition-colors hover:border-iris-400 hover:bg-iris-100/70"
              >
                <span translate="no" className="truncate font-display text-[15px] font-bold tracking-[0.16em] text-navy-900">
                  {data.code}
                </span>
                <Copy className="h-3.5 w-3.5 shrink-0 text-iris-600" />
              </button>
              <Button size="sm" variant="primary" className="bg-iris-600 text-white hover:bg-iris-700 hover:text-white" leftIcon={<Share2 />} onClick={() => void share()}>
                Share
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2 text-[12px] text-navy-500">
              <span>
                <span className="font-semibold tabular-nums text-navy-800">{data.joined}</span> joined ·{" "}
                <span className="font-semibold tabular-nums text-navy-800">{data.bonusTests}</span> extra tests earned
              </span>
              <button type="button" onClick={() => void copy(data.link, "Invite link")} className="font-medium text-royal-600 hover:underline">
                Copy link
              </button>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}
