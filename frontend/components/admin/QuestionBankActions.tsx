"use client";

import { FileUp, Plus } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { can } from "@/utils/rbac";

/** "+ Add Question" and "Bulk Import", side by side, for the question bank pages. */
export function QuestionBankActions() {
  const { href } = useSite();
  const { user } = useAuth();
  return (
    <>
      {can(user, "questions.add") && (
        <ButtonLink href={href("/questions/new")} leftIcon={<Plus />}>
          Add Question
        </ButtonLink>
      )}
      {can(user, "import.add") && (
        <ButtonLink href={href("/import")} variant="secondary" leftIcon={<FileUp />}>
          Bulk Import
        </ButtonLink>
      )}
    </>
  );
}
