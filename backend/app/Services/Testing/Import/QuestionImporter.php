<?php

namespace App\Services\Testing\Import;

use App\Exceptions\ApiException;
use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\QuestionType;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Services\Scoring\AnswerMarker;
use App\Services\Testing\QuestionBankService;
use App\Services\Testing\ReviewAssigner;
use App\Support\HtmlSanitizer;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;
use ZipArchive;

/**
 * Bulk import of questions from CSV or Word, all or nothing.
 *
 * check(): reads the whole file and checks every question against the catalog and the question rules.
 * Nothing is saved. import(): checks again and, only if every question is valid, saves them all in one
 * database transaction (pictures are stored first and deleted again if anything fails). One bad
 * question means nothing is imported.
 */
class QuestionImporter
{
    public const MAX_QUESTIONS = 2000;

    public const TYPE = 'single_correct_mcq';

    public const TYPE_LABEL = 'Single correct MCQ';

    private const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

    private const IMAGE_TYPES = ['png', 'jpg', 'jpeg', 'gif', 'webp'];

    public const TYPE_MULTIPLE = 'multiple_correct_mcq';

    public const TYPE_MULTIPLE_LABEL = 'Multiple correct MCQ';

    /** Ways people write single correct (also the default when the type is left empty). */
    private const TYPE_NAMES = ['', 'single correct mcq', 'single correct', 'single', 'mcq', 'mcq single', 'single choice', 'scq', 'single answer', 'multiple choice', 'multiple choice single correct', 'single correct answer', 'objective'];

    /** Ways people write multiple correct. */
    private const MULTIPLE_TYPE_NAMES = ['multiple correct mcq', 'multiple correct', 'multi correct', 'multicorrect', 'mcq multiple', 'mcq multiple correct', 'multiple choice multiple correct', 'multiple answer', 'multiple answers', 'multiple correct answer', 'multiple correct answers', 'multiple select', 'multi select', 'msq', 'mcq more than one correct', 'more than one correct', 'one or more correct'];

    /** @var Collection<int, SchoolClass> */
    private Collection $classes;

    /** @var Collection<int, EntranceExam> */
    private Collection $exams;

    /** @var Collection<int, Subject> */
    private Collection $subjects;

    public function __construct(
        private readonly QuestionBankService $bank,
        private readonly HtmlSanitizer $html,
        private readonly CsvQuestionReader $csv,
    ) {}

    /**
     * Reads and checks the whole file. Nothing is saved.
     *
     * @return array{report: array<string, mixed>, prepared: list<array<string, mixed>>, images: array<string, array{path: string}>, zip: ZipArchive|null}
     */
    public function check(UploadedFile $file): array
    {
        $ext = strtolower($file->getClientOriginalExtension());
        $format = match ($ext) {
            'csv', 'txt' => 'csv', 'docx' => 'docx', default => null,
        };
        $base = [
            'format' => $format, 'fileName' => $file->getClientOriginalName(), 'fileSize' => (int) $file->getSize(),
            'checksum' => hash_file('sha256', $file->getRealPath()),
        ];

        if ($format === null) {
            return $this->result($base, [], [], [$this->fileError(
                'Unsupported file type'.($ext ? " (.{$ext})" : '').'.',
                $ext === 'doc' ? 'This is an old Word file. Open it in Word and use Save As → "Word Document (.docx)".' : ($ext === 'xlsx' || $ext === 'xls' ? 'Save the sheet as "CSV UTF-8 (.csv)" and upload that.' : 'Upload a .csv or .docx file made from the templates.'),
            )], [], [], null);
        }

        $images = [];
        $zip = null;
        if ($format === 'docx') {
            $read = (new DocxQuestionReader)->read($file->getRealPath());
            $images = $read['images'];
            $zip = $read['zip'];
            $warnings = [];
        } else {
            $read = $this->csv->read($file->getRealPath());
            $warnings = $read['warnings'];
        }
        $items = $read['items'];
        $fileErrors = $read['fileErrors'];

        if (! $fileErrors && ! $items) {
            $fileErrors[] = $this->fileError(
                'No questions were found in the file.',
                $format === 'docx' ? 'Start every question on a new line with Q and its number, e.g. "Q1. What is…", as in the Word template.' : 'Add one question per row under the column names, as in the CSV template.',
            );
        }
        if (count($items) > self::MAX_QUESTIONS) {
            $fileErrors[] = $this->fileError('The file has '.count($items).' questions; one import can have up to '.self::MAX_QUESTIONS.'.', 'Split the questions into smaller files and import them one by one.');
        }
        if ($fileErrors) {
            $zip?->close();

            return $this->result($base, [], [], $fileErrors, [], $warnings, null);
        }

        $this->loadCatalog();
        $errors = [];
        $prepared = [];
        $seen = [];
        $imageCheck = [];
        $negative = [];
        foreach ($items as $item) {
            [$payload, $itemErrors, $meta] = $this->validate($item, $format, $images, $zip, $imageCheck);
            if ($payload !== null) {
                $key = $payload['topicId'].'|'.mb_strtolower($payload['text']).'|'.implode(',', $meta['imageIds']);
                if (isset($seen[$key])) {
                    $itemErrors[] = $this->error($item, 'Question', 'This question is the same as '.$seen[$key].' (same topic and text).', 'Remove one of the two, or change the text.');
                } else {
                    $seen[$key] = $item['label'];
                }
            }
            if ($meta['negative'] !== null) {
                $negative[(string) $meta['negative']] = true;
            }
            array_push($errors, ...$itemErrors);
            $prepared[] = ['item' => $item, 'payload' => $payload, 'valid' => ! $itemErrors, 'meta' => $meta];
        }
        if ($negative) {
            $warnings[] = 'Negative marks are set per course in Test settings and apply to every question of a test, so the negative marks given in the file ('.implode(', ', array_keys($negative)).') are checked but not saved per question.';
        }

        return $this->result($base, $prepared, $images, $errors, $prepared, $warnings, $zip);
    }

    /**
     * Saves every question of the file, or none. Throws (422, code import_invalid) when any question is invalid.
     *
     * @param  'draft'|'review'  $status  imported questions go live only once a reviewer publishes them
     * @return array{imported: int}
     */
    public function import(UploadedFile $file, int $userId, string $status, ?string $checksum = null): array
    {
        $checked = $this->check($file);
        $report = $checked['report'];
        if ($checksum !== null && $checksum !== '' && ! hash_equals($report['checksum'], $checksum)) {
            $checked['zip']?->close();
            throw new ApiException(422, 'The file is not the one that was checked. Check it again, then import.', 'import_changed');
        }
        if (! $report['ok']) {
            $checked['zip']?->close();
            $first = collect($report['errors'])->take(10)->map(fn ($e) => trim(($e['location'] ?? '').': '.$e['message'], ': '))->all();
            throw new ApiException(422, "Nothing was imported: {$report['invalid']} of {$report['total']} questions have errors.", 'import_invalid', ['file' => $first]);
        }

        $stored = [];
        $urls = [];
        try {
            $count = DB::transaction(function () use ($checked, $userId, $status, &$stored, &$urls) {
                $ids = [];
                foreach ($checked['prepared'] as $p) {
                    $payload = $p['payload'];
                    $payload['textHtml'] = $this->finalHtml($payload['textHtml'], $checked, $stored, $urls);
                    $payload['explanationHtml'] = $this->finalHtml($payload['explanationHtml'], $checked, $stored, $urls);
                    foreach ($payload['optionsHtml'] as $label => $h) {
                        $payload['optionsHtml'][$label] = $this->finalHtml($h, $checked, $stored, $urls);
                    }
                    $ids[] = $this->bank->save($payload + ['status' => $status], null, $userId, assignReview: false)->id;
                }
                if ($status === Question::STATUS_REVIEW) {
                    app(ReviewAssigner::class)->assignWaiting();
                }
                $saved = Question::query()->whereKey($ids)->count();
                if ($saved !== count($checked['prepared'])) {
                    throw new RuntimeException("Only {$saved} of ".count($checked['prepared']).' questions could be saved.');
                }

                return $saved;
            });
        } catch (Throwable $e) {
            if ($stored) {
                Storage::disk('public')->delete($stored);
            }
            report($e);
            // Our own checks explain themselves; anything else (database, disk) gets a plain message — details are logged.
            $why = $e instanceof RuntimeException && ! $e instanceof \PDOException ? ' '.$e->getMessage() : ' Something went wrong while saving. Please try again.';
            throw new ApiException(500, 'The import was cancelled and nothing was saved.'.$why, 'import_failed');
        } finally {
            $checked['zip']?->close();
        }

        return ['imported' => $count];
    }

    /**
     * One question: every problem found, and the data to save when there are none.
     *
     * @param  array<string, mixed>  $item
     * @param  array<string, array{path: string}>  $images
     * @param  array<string, string|null>  $imageCheck  picture id → problem (null = fine), shared across questions
     * @return array{0: array<string, mixed>|null, 1: list<array<string, mixed>>, 2: array<string, mixed>}
     */
    private function validate(array $item, string $format, array $images, ?ZipArchive $zip, array &$imageCheck): array
    {
        $f = $item['fields'];
        $errors = array_map(fn ($p) => $this->error($item, $p['field'], $p['message'], $p['fix']), $item['problems']);
        $err = function (string $field, string $message, string $fix) use (&$errors, $item) {
            $errors[] = $this->error($item, $field, $message, $fix);
        };
        $col = fn (string $csvColumn, string $wordLabel) => $format === 'csv' ? "the {$csvColumn} column" : "a \"{$wordLabel}:\" line";

        // Type: single correct (default) or multiple correct
        $typeName = strtolower(trim((string) preg_replace('/[\s_\-–—]+/u', ' ', (string) ($f['question_type'] ?? ''))));
        $qType = in_array($typeName, self::MULTIPLE_TYPE_NAMES, true) ? QuestionType::findByKey(QuestionType::MULTIPLE)
            : (in_array($typeName, self::TYPE_NAMES, true) ? QuestionType::single() : null);
        if (! $qType) {
            $err('Question type', "\"{$f['question_type']}\" is not a question type that can be imported.", 'Write "'.self::TYPE.'" (one correct option) or "'.self::TYPE_MULTIPLE.'" (two or more correct options). A True/False question can be written as an MCQ with two options (A) True, B) False).');
        } elseif (! $qType->is_active) {
            $err('Question type', "{$qType->name} questions are switched off.", 'Switch them on in Settings → Question Types, or import them as '.self::TYPE.'.');
            $qType = null;
        }
        $multiple = (bool) $qType?->isMultiple();

        // Course → subject → topic
        $course = trim((string) ($f['course'] ?? ''));
        [$category, $owner] = $course === '' ? [null, null] : $this->course($course);
        if ($course === '') {
            $err('Course', 'The course is missing.', 'Write the class or exam in '.$col('course', 'Course').', e.g. "Class 12" or "NEET".');
        } elseif (! $owner) {
            $err('Course', "\"{$course}\" is not a class or exam in the catalog.", 'Use one of: '.$this->courseNames().'.');
        }
        $subject = null;
        $subjectName = trim((string) ($f['subject'] ?? ''));
        if ($subjectName === '') {
            $err('Subject', 'The subject is missing.', 'Write the subject in '.$col('subject', 'Subject').', e.g. "Physics".');
        } elseif ($owner) {
            $subject = $this->subject($category, $owner->id, $subjectName);
            if (! $subject) {
                $err('Subject', "\"{$subjectName}\" is not a subject of {$this->ownerName($owner)}.", 'Use one of: '.$this->subjectNames($category, $owner->id).'.');
            }
        }
        $topic = null;
        $topicName = trim((string) ($f['topic'] ?? ''));
        $chapterName = trim((string) ($f['chapter'] ?? ''));
        if ($topicName === '' && $chapterName === '') {
            $err('Topic', 'The topic is missing.', 'Write the topic (chapter) in '.$col('topic', 'Topic').', as it is named in the catalog.');
        } elseif ($subject) {
            $topic = ($topicName !== '' ? $this->topic($subject, $topicName) : null) ?? ($chapterName !== '' ? $this->topic($subject, $chapterName) : null);
            if (! $topic) {
                $names = $subject->topics->pluck('name')->take(12)->implode(', ');
                $err('Topic', '"'.($topicName ?: $chapterName).'" is not a topic of '.$subject->name.' ('.$this->ownerName($owner).').', 'Use one of: '.($names ?: 'none yet — add the topic in Catalog first').'.');
            }
        }

        // Difficulty, marks, negative marks, answer
        $difficulty = strtolower(trim((string) ($f['difficulty'] ?? '')));
        if ($difficulty === '') {
            $err('Difficulty', 'The difficulty is missing.', 'Write easy, medium or hard.');
        } elseif (! in_array($difficulty, Question::DIFFICULTIES, true)) {
            $err('Difficulty', "\"{$f['difficulty']}\" is not a difficulty.", 'Write easy, medium or hard.');
        }
        $marksRaw = trim((string) ($f['marks'] ?? ''));
        $marks = null;
        if ($marksRaw === '') {
            $err('Marks', 'The marks are missing.', 'Write a whole number from 1 to 20, e.g. 4.');
        } elseif (! preg_match('/^\d{1,2}$/', $marksRaw) || (int) $marksRaw < 1 || (int) $marksRaw > 20) {
            $err('Marks', "\"{$marksRaw}\" is not valid marks.", 'Write a whole number from 1 to 20, e.g. 4.');
        } else {
            $marks = (int) $marksRaw;
        }
        $negRaw = ltrim(trim((string) ($f['negative_marks'] ?? '')), '-−');
        $negative = null;
        if ($negRaw !== '') {
            if (! is_numeric($negRaw) || (float) $negRaw < 0 || (float) $negRaw > 20) {
                $err('Negative marks', "\"{$f['negative_marks']}\" is not valid negative marks.", 'Write a number from 0 to 20, e.g. 1, or leave it empty.');
            } else {
                $negative = (float) $negRaw + 0;
            }
        }
        $answerRaw = trim((string) ($f['correct_answer'] ?? ''));
        $answer = strtoupper(trim((string) preg_replace('/^(option|opt|ans|answer)\s*/i', '', trim($answerRaw, " \t()[].:"))));
        $answer = trim($answer, " \t()[].:");
        // One letter, or several written "A, C" / "A & C" / "A and C" / "A/C" / "AC".
        $letters = preg_match('/^[A-F](\s*(,|&|AND|\/|;|\s)?\s*[A-F])*$/', $answer) ? str_split((string) preg_replace('/\bAND\b|[^A-F]/', '', $answer)) : null;
        if ($answerRaw === '') {
            $err('Correct answer', 'The correct answer is missing.', $multiple
                ? 'Write every correct letter in '.$col('correct_answer', 'Answer').', e.g. "A, C".'
                : 'Write the letter of the correct option (A, B, C …) in '.$col('correct_answer', 'Answer').'.');
            $answer = null;
        } elseif ($letters === null) {
            $err('Correct answer', "\"{$answerRaw}\" is not a valid answer.", $multiple ? 'Write the correct letters only, e.g. "A, C".' : 'Write only the letter of the correct option, e.g. B.');
            $answer = null;
        } elseif (count($letters) !== count(array_unique($letters))) {
            $err('Correct answer', "\"{$answerRaw}\" repeats a letter.", 'Write each correct letter once, e.g. "A, C".');
            $answer = null;
        } elseif (! $multiple && count($letters) > 1) {
            $err('Correct answer', "\"{$answerRaw}\" gives more than one answer, but this is a single-correct question.", 'Keep only the one correct letter, or write "'.self::TYPE_MULTIPLE.'" as the question type.');
            $answer = null;
        } elseif ($multiple && $qType && count($letters) < $qType->min_correct) {
            $err('Correct answer', "\"{$answerRaw}\" gives only one answer, but this is a multiple-correct question.", "Write {$qType->min_correct} to {$qType->max_correct} correct letters, e.g. \"A, C\" — or write \"".self::TYPE.'" as the question type.');
            $answer = null;
        } else {
            $answer = AnswerMarker::normalise(implode('', $letters));
        }

        // Question, options, explanation
        $parts = [];
        $imageIds = [];
        foreach (['question', ...Question::OPTION_LABELS, 'explanation'] as $part) {
            $raw = (string) ($item['rich'][$part] ?? '');
            $ids = $this->imageIds($raw);
            $clean = $this->html->clean($raw);
            $parts[$part] = ['raw' => $raw, 'text' => $this->html->toPlainText($clean), 'images' => $ids];
            array_push($imageIds, ...$ids);
            foreach ($ids as $id) {
                $problem = $imageCheck[$id] ??= $this->checkImage($id, $images, $zip);
                if ($problem !== null) {
                    $where = $part === 'question' ? 'the question' : ($part === 'explanation' ? 'the explanation' : "option {$part}");
                    $err($part === 'question' ? 'Question' : ($part === 'explanation' ? 'Explanation' : "Option {$part}"), "A picture in {$where}: {$problem['message']}", $problem['fix']);
                }
            }
        }
        $q = $parts['question'];
        if ($q['text'] === '' && ! $q['images']) {
            $err('Question', 'The question text is missing.', $format === 'csv' ? 'Write the question in the question column.' : 'Write the question after "Q'.substr($item['label'], 1).'."');
        } elseif (! $q['images'] && mb_strlen($q['text']) < 10) {
            $err('Question', "The question is too short (\"{$q['text']}\").", 'Write the full question (at least 10 characters), or add a picture to it.');
        } elseif (mb_strlen($q['text']) > 5000) {
            $err('Question', 'The question is longer than 5,000 characters.', 'Shorten it, or split it into two questions.');
        }
        // 2 to 6 options: A, B, and as many of C–F as given, in order with no letter missing.
        $lastGiven = collect(Question::OPTION_LABELS)->filter(fn ($l) => isset($item['present'][$l]))->last();
        $labels = Question::labelsFor(max(Question::MIN_OPTIONS, (int) array_search($lastGiven, Question::OPTION_LABELS, true) + 1));
        $optionKeys = [];
        foreach ($labels as $letter) {
            $o = $parts[$letter];
            if (! isset($item['present'][$letter])) {
                $err("Option {$letter}", "Option {$letter} is missing.", $format === 'csv' ? 'Fill in the option_'.strtolower($letter).' column.' : "Add a line starting with \"{$letter})\" after the question.");
            } elseif ($o['text'] === '' && ! $o['images']) {
                $err("Option {$letter}", "Option {$letter} is empty.", "Write option {$letter} or put a picture in it.");
            } elseif (mb_strlen($o['text']) > 1000) {
                $err("Option {$letter}", "Option {$letter} is longer than 1,000 characters.", 'Shorten the option.');
            } else {
                $k = mb_strtolower($o['text']).'|'.implode(',', $o['images']);
                if (isset($optionKeys[$k])) {
                    $err("Option {$letter}", "Option {$letter} is the same as option {$optionKeys[$k]}.", 'Every option must be different.');
                }
                $optionKeys[$k] = $letter;
            }
        }
        if ($answer !== null && array_diff(str_split($answer), $labels) !== []) {
            $err('Correct answer', "\"{$answerRaw}\" is not one of this question's options (".implode(', ', $labels).').', 'Write the letter of an option the question has, or add that option.');
            $answer = null;
        }
        if (mb_strlen($parts['explanation']['text']) > 5000) {
            $err('Explanation', 'The explanation is longer than 5,000 characters.', 'Shorten the explanation.');
        }

        // Optional: source, year, Hindi
        $source = strtolower(trim((string) ($f['source'] ?? '')));
        if ($source !== '' && ! in_array($source, Question::SOURCES, true)) {
            $err('Source', "\"{$f['source']}\" is not a source.", 'Write practice, ncert, mock or pyq, or leave it empty.');
        }
        $yearRaw = trim((string) ($f['year'] ?? ''));
        if ($yearRaw !== '' && (! preg_match('/^\d{4}$/', $yearRaw) || (int) $yearRaw < 1990 || (int) $yearRaw > 2100)) {
            $err('Year', "\"{$yearRaw}\" is not a year.", 'Write the exam year, e.g. 2024, or leave it empty.');
        }
        $hindiLimits = ['question_hi' => 5000, 'explanation_hi' => 5000] + collect(Question::OPTION_LABELS)->mapWithKeys(fn ($l) => ['option_'.strtolower($l).'_hi' => 1000])->all();
        foreach ($hindiLimits as $col => $max) {
            if (mb_strlen((string) ($f[$col] ?? '')) > $max) {
                $err('Hindi', "{$col} is longer than ".number_format($max).' characters.', 'Shorten it.');
            }
        }

        $meta = ['type' => $multiple ? self::TYPE_MULTIPLE_LABEL : self::TYPE_LABEL, 'imageIds' => array_values(array_unique($imageIds)), 'negative' => $negative, 'course' => $owner ? $this->ownerName($owner) : $course, 'subject' => $subject?->name ?? $subjectName, 'topic' => $topic?->name ?? ($topicName ?: $chapterName), 'difficulty' => $difficulty, 'answer' => $answer, 'text' => $q['text'], 'formulas' => substr_count(implode('', array_column($parts, 'raw')), 'data-type="math"')];
        if ($errors) {
            return [null, $errors, $meta];
        }

        $isClass = $category === 'class';

        return [[
            'type' => $qType->key,
            'category' => $category,
            'classId' => $isClass ? $owner->id : null,
            'examId' => $isClass ? null : $owner->id,
            'subjectId' => $subject->id,
            'topicId' => $topic->id,
            'difficulty' => $difficulty,
            'marks' => $marks,
            'source' => $source ?: 'practice',
            'year' => $source === Question::SOURCE_PYQ && $yearRaw !== '' ? (int) $yearRaw : null,
            'text' => $q['text'],
            'textHtml' => $q['raw'],
            'options' => collect($labels)->mapWithKeys(fn ($l) => [$l => $parts[$l]['text']])->all(),
            'optionsHtml' => collect($labels)->mapWithKeys(fn ($l) => [$l => $parts[$l]['raw']])->all(),
            'correctOption' => $answer,
            'explanation' => $parts['explanation']['text'],
            'explanationHtml' => $parts['explanation']['raw'],
            'textHi' => ($f['question_hi'] ?? '') ?: null,
            'optionsHi' => collect($labels)->mapWithKeys(fn ($l) => [$l => ($f['option_'.strtolower($l).'_hi'] ?? '') ?: null])->all(),
            'explanationHi' => ($f['explanation_hi'] ?? '') ?: null,
        ], [], $meta];
    }

    /**
     * @param  array<string, mixed>  $base
     * @param  list<array<string, mixed>>  $items
     * @param  array<string, array{path: string}>  $images
     * @param  list<array<string, mixed>>  $errors
     * @param  list<array<string, mixed>>  $prepared
     * @param  list<string>  $warnings
     * @return array{report: array<string, mixed>, prepared: list<array<string, mixed>>, images: array<string, array{path: string}>, zip: ZipArchive|null}
     */
    private function result(array $base, array $items, array $images, array $errors, array $prepared, array $warnings, ?ZipArchive $zip): array
    {
        $total = count($items);
        $invalid = count(array_filter($items, fn ($p) => ! $p['valid']));
        $metas = collect($items)->pluck('meta');
        $count = fn (string $key) => $metas->countBy($key)->sortDesc()->map(fn ($n, $name) => ['name' => (string) $name, 'count' => $n])->values()->all();
        $ok = $total > 0 && ! $errors;

        return [
            'report' => $base + [
                'ok' => $ok,
                'total' => $total,
                'valid' => $total - $invalid,
                'invalid' => $invalid,
                'errors' => $errors,
                'warnings' => $warnings,
                'summary' => [
                    'types' => $total ? $count('type') : [],
                    'difficulty' => collect(Question::DIFFICULTIES)->mapWithKeys(fn ($d) => [$d => $metas->where('difficulty', $d)->count()])->all(),
                    'courses' => $count('course'),
                    'subjects' => $metas->map(fn ($m) => $m['course'].' · '.$m['subject'])->countBy()->sortDesc()->take(12)->map(fn ($n, $name) => ['name' => $name, 'count' => $n])->values()->all(),
                    'images' => $metas->sum(fn ($m) => count($m['imageIds'])),
                    'formulas' => $metas->sum('formulas'),
                ],
                'preview' => collect($items)->take(8)->map(fn ($p) => [
                    'number' => $p['item']['number'], 'label' => $p['item']['label'], 'text' => Str::limit($p['meta']['text'], 160),
                    'course' => $p['meta']['course'], 'subject' => $p['meta']['subject'], 'topic' => $p['meta']['topic'],
                    'difficulty' => $p['meta']['difficulty'], 'answer' => $p['meta']['answer'], 'images' => count($p['meta']['imageIds']), 'valid' => $p['valid'],
                ])->values()->all(),
            ],
            'prepared' => $ok ? array_values(array_map(fn ($p) => ['payload' => $p['payload']], $prepared)) : [],
            'images' => $images,
            'zip' => $ok ? $zip : tap(null, fn () => $zip?->close()),
        ];
    }

    /**
     * Stores the pictures of a piece of HTML (once each) and puts their addresses in, then cleans it.
     *
     * @param  array<string, mixed>  $checked
     * @param  list<string>  $stored
     * @param  array<string, string>  $urls
     */
    private function finalHtml(?string $html, array $checked, array &$stored, array &$urls): ?string
    {
        if ($html === null || $html === '') {
            return null;
        }
        $html = (string) preg_replace_callback('/src="import:([^"]+)"/', function ($m) use ($checked, &$stored, &$urls) {
            $id = html_entity_decode($m[1]);
            if (! isset($urls[$id])) {
                $path = $checked['images'][$id]['path'];
                $bytes = $checked['zip']->getFromName($path);
                if ($bytes === false) {
                    throw new RuntimeException("A picture ({$path}) could not be read.");
                }
                $target = 'questions/inline/'.Str::random(40).'.'.strtolower(pathinfo($path, PATHINFO_EXTENSION));
                if (! Storage::disk('public')->put($target, $bytes)) {
                    throw new RuntimeException('A picture could not be stored.');
                }
                $stored[] = $target;
                $urls[$id] = Storage::disk('public')->url($target);
            }

            return 'src="'.e($urls[$id]).'"';
        }, $html);

        return $this->html->clean($html);
    }

    /** @return list<string> */
    private function imageIds(string $html): array
    {
        preg_match_all('/src="import:([^"]+)"/', $html, $m);

        return array_values(array_unique(array_map('html_entity_decode', $m[1])));
    }

    /**
     * @param  array<string, array{path: string}>  $images
     * @return array{message: string, fix: string}|null
     */
    private function checkImage(string $id, array $images, ?ZipArchive $zip): ?array
    {
        $path = $images[$id]['path'] ?? null;
        $stat = $path && $zip ? $zip->statName($path) : false;
        if (! $stat) {
            return ['message' => 'it is a linked picture, not one saved in the document.', 'fix' => 'Insert the picture into the document (Insert → Pictures → This Device) instead of linking it.'];
        }
        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        if (! in_array($ext, self::IMAGE_TYPES, true)) {
            return ['message' => ".{$ext} pictures are not supported.", 'fix' => 'Use a PNG or JPG picture: copy it, then Paste Special → Picture (PNG).'];
        }
        if ($stat['size'] > self::MAX_IMAGE_BYTES) {
            return ['message' => 'it is larger than 4 MB.', 'fix' => 'Compress the picture (Picture Format → Compress Pictures) or use a smaller one.'];
        }
        $bytes = $zip->getFromName($path);
        if ($bytes === false || @getimagesizefromstring($bytes) === false) {
            return ['message' => 'the picture file is damaged.', 'fix' => 'Delete it and insert the picture again.'];
        }

        return null;
    }

    private function loadCatalog(): void
    {
        $this->classes = SchoolClass::query()->orderBy('level')->get();
        $this->exams = EntranceExam::query()->orderBy('id')->get();
        $this->subjects = Subject::query()->with(['topics' => fn ($q) => $q->orderBy('sort_order')])->orderBy('display_order')->orderBy('id')->get();
    }

    /** @return array{0: 'class'|'entrance'|null, 1: SchoolClass|EntranceExam|null} */
    private function course(string $value): array
    {
        $k = $this->key($value);
        $class = $this->classes->first(fn (SchoolClass $c) => $this->key($c->name) === $k || (string) $c->level === $k || 'class'.$c->level === $k);
        if ($class) {
            return ['class', $class];
        }
        $exam = $this->exams->first(fn (EntranceExam $e) => in_array($k, [$this->key((string) $e->short_name), $this->key((string) $e->name), $this->key((string) $e->slug)], true));

        return $exam ? ['entrance', $exam] : [null, null];
    }

    private function subject(?string $category, int $ownerId, string $name): ?Subject
    {
        $k = $this->key($name);
        $mine = $this->subjects->filter(fn (Subject $s) => $category === 'class' ? (int) $s->class_id === $ownerId : (int) $s->entrance_exam_id === $ownerId);

        return $mine->first(fn (Subject $s) => $this->key($s->name) === $k || $this->key((string) $s->slug) === $k)
            ?? ($mine->filter(fn (Subject $s) => str_starts_with($this->key($s->name), $k))->count() === 1 ? $mine->first(fn (Subject $s) => str_starts_with($this->key($s->name), $k)) : null);
    }

    private function topic(Subject $subject, string $name): ?object
    {
        $k = $this->key($name);

        return $subject->topics->first(fn ($t) => $this->key($t->name) === $k);
    }

    /** Lower case, letters and digits only: "Class 12" = "class12", "Laws of Motion" = "lawsofmotion". */
    private function key(string $s): string
    {
        return (string) preg_replace('/[^\p{L}\p{N}]+/u', '', mb_strtolower($s));
    }

    private function ownerName(SchoolClass|EntranceExam $owner): string
    {
        return $owner instanceof SchoolClass ? $owner->name : (string) $owner->short_name;
    }

    private function courseNames(): string
    {
        return $this->classes->pluck('name')->concat($this->exams->pluck('short_name'))->implode(', ');
    }

    private function subjectNames(?string $category, int $ownerId): string
    {
        return $this->subjects->filter(fn (Subject $s) => $category === 'class' ? (int) $s->class_id === $ownerId : (int) $s->entrance_exam_id === $ownerId)->pluck('name')->implode(', ') ?: 'none yet';
    }

    /** @return array{question: int, location: string, field: string, message: string, fix: string} */
    private function error(array $item, string $field, string $message, string $fix): array
    {
        return ['question' => $item['number'], 'location' => $item['label'], 'field' => $field, 'message' => $message, 'fix' => $fix];
    }

    /** @return array{question: null, location: string, field: string, message: string, fix: string} */
    private function fileError(string $message, string $fix): array
    {
        return ['question' => null, 'location' => 'File', 'field' => 'File', 'message' => $message, 'fix' => $fix];
    }
}
