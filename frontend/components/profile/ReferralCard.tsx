"use client";

import { Copy, Gift, Share2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Skeleton } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import { useAsync } from "@/hooks/useAsync";
import { referralService } from "@/services/features.service";
import { track } from "@/utils/tracker";

/** Invite friends: both get extra free tests once the friend verifies their email. */
export function ReferralCard() {
  const toast = useToast();
  const { data } = useAsync(() => referralService.summary(), []);

  const message = data ? `I practise for my exams on SkillSphere. Sign up with my code ${data.code} and we both get ${data.bonusPerFriend} extra free tests: ${data.link}` : "";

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
    <Card>
      <CardHeader title="Invite friends, get free tests" subtitle={data ? `You and your friend each get ${data.bonusPerFriend} extra free tests when they sign up with your code and verify their email.` : "Share your code with friends."} action={<Gift className="h-5 w-5 text-accent-600" />} />
      <CardBody className="space-y-4">
        {!data ? (
          <Skeleton className="h-20 rounded-xl" />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span translate="no" className="rounded-xl border-2 border-dashed border-accent-300 bg-accent-50 px-4 py-2 font-display text-xl font-bold tracking-widest text-navy-900">
                {data.code}
              </span>
              <Button size="sm" variant="outline" leftIcon={<Copy className="h-4 w-4" />} onClick={() => void copy(data.link, "Invite link")}>
                Copy link
              </Button>
              <Button size="sm" variant="accent" leftIcon={<Share2 className="h-4 w-4" />} onClick={() => void share()}>
                Share
              </Button>
            </div>
            <dl className="grid grid-cols-3 gap-3 text-center">
              {[
                { k: "Friends joined", v: data.joined },
                { k: "Verified", v: data.rewarded },
                { k: "Extra free tests", v: data.bonusTests },
              ].map((x) => (
                <div key={x.k} className="rounded-xl bg-surface p-3">
                  <dd className="font-display text-2xl font-bold text-navy-900">{x.v}</dd>
                  <dt className="text-xs text-navy-500">{x.k}</dt>
                </div>
              ))}
            </dl>
          </>
        )}
      </CardBody>
    </Card>
  );
}
