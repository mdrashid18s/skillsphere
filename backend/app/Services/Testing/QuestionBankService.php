<?php

namespace App\Services\Testing;

use App\Models\Category;
use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Topic;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

class QuestionBankService
{
    /** Create or update a question with its four options in one transaction. */
    public function save(array $v, ?Question $question = null, ?int $userId = null): Question
    {
        return DB::transaction(function () use ($v, $question, $userId) {
            $isClass = $v['category'] === 'class';
            // Questions are added per topic; internally they go to the topic's hidden group
            // (an edited question that stays in the same topic keeps its group).
            $subtopicId = $question && (int) $question->topic_id === (int) $v['topicId'] && $question->subtopic_id
                ? $question->subtopic_id
                : Topic::query()->findOrFail($v['topicId'])->defaultSubtopic()->id;
            $attrs = [
                'category_id' => Category::idFor($v['category']),
                'class_id' => $isClass ? $v['classId'] : null,
                'entrance_exam_id' => $isClass ? null : $v['examId'],
                'subject_id' => $v['subjectId'],
                'topic_id' => $v['topicId'],
                'subtopic_id' => $subtopicId,
                'difficulty' => $v['difficulty'],
                'text' => $v['text'],
                'text_hi' => filled($v['textHi'] ?? null) ? $v['textHi'] : null,
                'explanation' => $v['explanation'],
                'explanation_hi' => filled($v['explanationHi'] ?? null) ? $v['explanationHi'] : null,
                'marks' => $v['marks'],
                'status' => $v['status'],
                'source' => $v['source'] ?? 'practice',
            ];
            $question ??= new Question(['created_by' => $userId]);
            $question->fill($attrs)->save();

            foreach (['A', 'B', 'C', 'D'] as $label) {
                $question->options()->updateOrCreate(['label' => $label], ['text' => trim((string) ($v['options'][$label] ?? '')), 'text_hi' => filled($v['optionsHi'][$label] ?? null) ? $v['optionsHi'][$label] : null, 'is_correct' => $label === $v['correctOption']]);
            }

            return $question->load('options');
        });
    }

    /**
     * Import a CSV (columns in apis/admin/questions.md). Names are resolved to ids; rows
     * that fail are reported, valid rows are saved as drafts.
     *
     * @return array{imported: int, failed: int, errors: array<int, string[]>}
     */
    public function import(UploadedFile $file, int $userId): array
    {
        $fh = fopen($file->getRealPath(), 'r');
        $header = array_map(fn ($h) => strtolower(trim((string) $h)), fgetcsv($fh) ?: []);
        $imported = 0;
        $errors = [];
        $line = 1;

        while (($row = fgetcsv($fh)) !== false) {
            $line++;
            if (count(array_filter($row, fn ($c) => trim((string) $c) !== '')) === 0) {
                continue;
            }
            $r = array_combine($header, array_pad(array_slice($row, 0, count($header)), count($header), ''));
            $rowErrors = [];

            $isClass = strtolower($r['category'] ?? '') === 'class';
            $scope = $isClass
                ? SchoolClass::query()->where('name', $r['scope'] ?? '')->first()
                : EntranceExam::query()->where('short_name', $r['scope'] ?? '')->orWhere('name', $r['scope'] ?? '')->first();
            $subject = Subject::query()->where('name', $r['subject'] ?? '')->first();
            // Questions go to a topic (a "subtopic" column in older sheets is ignored).
            $topic = $subject ? Topic::query()->where('subject_id', $subject->id)->where('name', $r['topic'] ?? '')->first() : null;

            if (! in_array(strtolower($r['category'] ?? ''), ['class', 'entrance'], true)) {
                $rowErrors[] = 'category must be class or entrance';
            }
            if (! $scope) {
                $rowErrors[] = 'unknown class/exam "'.($r['scope'] ?? '').'"';
            }
            if (! $subject) {
                $rowErrors[] = 'unknown subject';
            }
            if (! $topic) {
                $rowErrors[] = 'unknown topic';
            }
            if (! in_array(strtolower($r['difficulty'] ?? ''), Question::DIFFICULTIES, true)) {
                $rowErrors[] = 'invalid difficulty';
            }
            if (! in_array(strtoupper($r['correct_option'] ?? ''), ['A', 'B', 'C', 'D'], true)) {
                $rowErrors[] = 'correct_option must be A–D';
            }
            foreach (['question', 'option_a', 'option_b', 'option_c', 'option_d'] as $c) {
                if (trim($r[$c] ?? '') === '') {
                    $rowErrors[] = "{$c} is required";
                }
            }

            if ($rowErrors) {
                $errors[$line] = $rowErrors;

                continue;
            }

            $this->save([
                'category' => $isClass ? 'class' : 'entrance',
                'classId' => $isClass ? $scope->id : null,
                'examId' => $isClass ? null : $scope->id,
                'subjectId' => $subject->id,
                'topicId' => $topic->id,
                'difficulty' => strtolower($r['difficulty']),
                'text' => trim($r['question']),
                'options' => ['A' => trim($r['option_a']), 'B' => trim($r['option_b']), 'C' => trim($r['option_c']), 'D' => trim($r['option_d'])],
                'correctOption' => strtoupper($r['correct_option']),
                'explanation' => trim($r['explanation'] ?? ''),
                'textHi' => trim($r['question_hi'] ?? ''),
                'optionsHi' => ['A' => trim($r['option_a_hi'] ?? ''), 'B' => trim($r['option_b_hi'] ?? ''), 'C' => trim($r['option_c_hi'] ?? ''), 'D' => trim($r['option_d_hi'] ?? '')],
                'explanationHi' => trim($r['explanation_hi'] ?? ''),
                'marks' => (int) (($r['marks'] ?? '') ?: 4),
                'status' => 'draft',
                'source' => in_array(strtolower(trim($r['source'] ?? '')), ['ncert', 'mock'], true) ? strtolower(trim($r['source'])) : 'practice',
            ], null, $userId);
            $imported++;
        }
        fclose($fh);

        return ['imported' => $imported, 'failed' => count($errors), 'errors' => $errors];
    }

    /** Admin list representation (includes the answer key — admin only). */
    public function present(Question $q): array
    {
        $q->loadMissing(['options', 'subject', 'topic', 'schoolClass', 'entranceExam']);

        return [
            'id' => (string) $q->id,
            'category' => $q->class_id ? 'class' : 'entrance',
            'scope' => $q->schoolClass?->name ?? $q->entranceExam?->short_name,
            'classId' => $q->class_id ? (string) $q->class_id : null,
            'examId' => $q->entrance_exam_id ? (string) $q->entrance_exam_id : null,
            'subjectId' => (string) $q->subject_id,
            'topicId' => (string) $q->topic_id,
            'subject' => $q->subject->name,
            'topic' => $q->topic->name,
            'difficulty' => $q->difficulty,
            'text' => $q->text,
            'imageUrl' => $q->imageUrl(),
            'openReports' => (int) ($q->open_reports_count ?? 0),
            'options' => $q->options->mapWithKeys(fn ($o) => [$o->label => $o->text])->all(),
            'optionImages' => $q->options->mapWithKeys(fn ($o) => [$o->label => $o->imageUrl()])->all(),
            'correctOption' => $q->correctLabel(),
            'explanation' => $q->explanation,
            'textHi' => $q->text_hi,
            'optionsHi' => $q->options->mapWithKeys(fn ($o) => [$o->label => $o->text_hi])->all(),
            'explanationHi' => $q->explanation_hi,
            'marks' => $q->marks,
            'status' => $q->status,
            'source' => $q->source ?? 'practice',
            'stats' => ['attempts' => $q->attempts_count, 'correctRate' => $q->attempts_count ? round($q->correct_count / $q->attempts_count, 3) : 0],
            'updatedAt' => $q->updated_at->toIso8601String(),
        ];
    }
}
