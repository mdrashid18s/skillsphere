<?php

namespace App\Services\Testing\Import;

use App\Models\Question;
use App\Support\HtmlSanitizer;

/**
 * Reads questions from a CSV file (one question per row, first row = column names). Cells may be
 * plain text with $maths$, or simple HTML (<b>, <sup>, <br> …). UTF-8 is expected; files saved by
 * Excel as "CSV" (Windows-1252) are converted. Comma or semicolon separated.
 */
class CsvQuestionReader
{
    /** @var array<string, string> Column name → field (older template names still work). */
    private const COLUMNS = [
        'question_type' => 'question_type', 'type' => 'question_type',
        'question' => 'question', 'question_text' => 'question',
        'option_a' => 'A', 'option_b' => 'B', 'option_c' => 'C', 'option_d' => 'D', 'option_e' => 'E', 'option_f' => 'F',
        'correct_answer' => 'correct_answer', 'correct_option' => 'correct_answer', 'answer' => 'correct_answer',
        'course' => 'course', 'scope' => 'course', 'class' => 'course', 'exam' => 'course', 'category' => 'category',
        'subject' => 'subject', 'topic' => 'topic', 'chapter' => 'chapter',
        'difficulty' => 'difficulty', 'marks' => 'marks', 'negative_marks' => 'negative_marks',
        'explanation' => 'explanation', 'solution' => 'explanation',
        'source' => 'source', 'year' => 'year',
        'question_hi' => 'question_hi', 'option_a_hi' => 'option_a_hi', 'option_b_hi' => 'option_b_hi', 'option_c_hi' => 'option_c_hi', 'option_d_hi' => 'option_d_hi', 'option_e_hi' => 'option_e_hi', 'option_f_hi' => 'option_f_hi', 'explanation_hi' => 'explanation_hi',
    ];

    /** @var list<string> Options C–F are optional columns: a question has 2 to 6 options. */
    public const REQUIRED = ['question', 'A', 'B', 'correct_answer', 'course', 'subject', 'difficulty', 'marks'];

    public function __construct(private readonly HtmlSanitizer $html) {}

    /**
     * @return array{items: list<array<string, mixed>>, fileErrors: list<array<string, mixed>>, warnings: list<string>}
     */
    public function read(string $path): array
    {
        $content = (string) file_get_contents($path);
        $warnings = [];
        if (str_starts_with($content, "\xEF\xBB\xBF")) {
            $content = substr($content, 3);
        }
        if (! mb_check_encoding($content, 'UTF-8')) {
            $content = mb_convert_encoding($content, 'UTF-8', 'Windows-1252');
            $warnings[] = 'The file was not saved as UTF-8, so it was read as Windows text. If Hindi or symbols look wrong, save it as "CSV UTF-8" and upload again.';
        }
        if (str_contains($content, "\0")) {
            return ['items' => [], 'fileErrors' => [$this->fileError('This is not a text CSV file.', 'Save the sheet as "CSV UTF-8 (Comma delimited) (.csv)" and upload that file.')], 'warnings' => []];
        }

        $firstLine = strtok($content, "\r\n") ?: '';
        $delimiter = substr_count($firstLine, ';') > substr_count($firstLine, ',') ? ';' : ',';
        $fh = fopen('php://temp', 'r+');
        fwrite($fh, $content);
        rewind($fh);

        $header = fgetcsv($fh, null, $delimiter, '"', '');
        if (! $header || count(array_filter($header, fn ($h) => trim((string) $h) !== '')) === 0) {
            fclose($fh);

            return ['items' => [], 'fileErrors' => [$this->fileError('The file is empty.', 'Download the CSV template, add your questions under the column names and upload it.')], 'warnings' => $warnings];
        }

        $map = [];
        $unknown = [];
        foreach ($header as $i => $name) {
            $key = strtolower(trim((string) preg_replace('/\s+/', '_', trim((string) $name))));
            if ($key === '') {
                continue;
            }
            if (isset(self::COLUMNS[$key])) {
                $map[$i] = self::COLUMNS[$key];
            } else {
                $unknown[] = (string) $name;
            }
        }
        $fields = array_values($map);
        $missing = array_values(array_filter(self::REQUIRED, fn ($f) => ! in_array($f, $fields, true)));
        if (! in_array('topic', $fields, true) && ! in_array('chapter', $fields, true)) {
            $missing[] = 'topic';
        }
        if ($missing) {
            fclose($fh);
            $names = array_map(fn ($f) => match ($f) {
                'A', 'B' => 'option_'.strtolower($f), default => $f,
            }, $missing);

            return ['items' => [], 'fileErrors' => [$this->fileError(
                'Missing column'.(count($names) > 1 ? 's' : '').': '.implode(', ', $names).'.',
                'The first row must have the column names from the template. Download the CSV template and copy your questions into it.',
                'Header row',
            )], 'warnings' => $warnings];
        }
        if ($unknown) {
            $warnings[] = 'These columns are not used and were left out: '.implode(', ', $unknown).'.';
        }

        $items = [];
        $line = 1;
        while (($row = fgetcsv($fh, null, $delimiter, '"', '')) !== false) {
            $line++;
            if (count(array_filter($row, fn ($c) => trim((string) $c) !== '')) === 0) {
                continue;
            }
            // Note rows (the template's instructions) start with "#".
            if (str_starts_with(ltrim((string) ($row[0] ?? '')), '#')) {
                continue;
            }
            $values = [];
            foreach ($map as $i => $field) {
                $values[$field] = trim((string) ($row[$i] ?? ''));
            }
            $item = [
                'number' => count($items) + 1,
                'label' => 'Row '.$line,
                'fields' => [],
                'rich' => [],
                'present' => [],
                'problems' => [],
            ];
            if (count($row) > count($header) && trim(implode('', array_slice($row, count($header)))) !== '') {
                $item['problems'][] = ['field' => 'Row', 'message' => 'This row has more cells than there are columns.', 'fix' => 'A cell with a comma in it must be inside double quotes ("…"). Saving from Excel or Google Sheets as CSV does this for you.'];
            }
            foreach (['question', ...Question::OPTION_LABELS, 'explanation'] as $part) {
                $item['rich'][$part] = $this->rich($values[$part] ?? '');
            }
            foreach (Question::OPTION_LABELS as $letter) {
                if (($values[$letter] ?? '') !== '') {
                    $item['present'][$letter] = true;
                }
            }
            foreach ($values as $field => $value) {
                if (! in_array($field, ['question', ...Question::OPTION_LABELS, 'explanation'], true)) {
                    $item['fields'][$field] = $value;
                }
            }
            $items[] = $item;
        }
        fclose($fh);

        return ['items' => $items, 'fileErrors' => [], 'warnings' => $warnings];
    }

    /** A cell as editor HTML: simple HTML is kept (and cleaned later), plain text keeps its lines and $maths$. */
    private function rich(string $cell): string
    {
        if ($cell === '') {
            return '';
        }
        if (preg_match('/<\/?(p|br|b|strong|i|em|u|s|sup|sub|ul|ol|li|table|tr|td|th|span|h2|h3|a)\b[^>]*>/i', $cell)) {
            return $this->html->mathToSpans($cell);
        }

        return $this->html->fromPlainText($cell);
    }

    /** @return array{question: null, location: string, field: string, message: string, fix: string} */
    private function fileError(string $message, string $fix, string $location = 'File'): array
    {
        return ['question' => null, 'location' => $location, 'field' => 'File', 'message' => $message, 'fix' => $fix];
    }
}
