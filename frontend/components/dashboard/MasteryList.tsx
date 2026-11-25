import type { TopicMastery } from "@/types/skill";
import { BarList } from "@/components/charts/BarList";
import { STATUS, masteryTone } from "@/components/charts/palette";

const LEVEL_LABEL = { beginner: "Beginner", developing: "Developing", proficient: "Proficient", advanced: "Advanced", expert: "Expert" } as const;

export function MasteryList({ topics }: { topics: TopicMastery[] }) {
  return (
    <BarList
      items={topics.map((t) => ({
        label: t.topic,
        value: t.mastery,
        color: STATUS[masteryTone(t.mastery)],
        tag: LEVEL_LABEL[t.level],
        meta: `${t.subject} · ${t.questionsAttempted} questions answered`,
      }))}
    />
  );
}
