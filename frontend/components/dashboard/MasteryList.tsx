"use client";

import type { TopicMastery } from "@/types/skill";
import { useSite } from "@/contexts/SiteContext";
import { BarList } from "@/components/charts/BarList";
import { STATUS, masteryTone } from "@/components/charts/palette";

const LEVEL_LABEL = { beginner: "Beginner", developing: "Developing", proficient: "Proficient", advanced: "Advanced", expert: "Expert" } as const;

/** Topic mastery bars; a click on a topic opens its page (the questions got wrong or left in it). */
export function MasteryList({ topics, cards = false }: { topics: TopicMastery[]; cards?: boolean }) {
  const { href } = useSite();
  return (
    <BarList
      cards={cards}
      items={topics.map((t) => ({
        label: t.topic,
        value: t.mastery,
        color: STATUS[masteryTone(t.mastery)],
        tag: LEVEL_LABEL[t.level],
        meta: `${t.subject} · ${t.questionsAttempted} ${t.questionsAttempted === 1 ? "question" : "questions"} answered`,
        href: t.topicId && t.subjectId ? href(`/dashboard/performance/subjects/${t.subjectId}/topics/${t.topicId}`) : undefined,
      }))}
    />
  );
}
