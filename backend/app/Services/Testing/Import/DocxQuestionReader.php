<?php

namespace App\Services\Testing\Import;

use App\Models\Question;
use App\Support\HtmlSanitizer;
use DOMDocument;
use DOMElement;
use DOMNode;
use DOMXPath;
use ZipArchive;

/**
 * Reads questions from a Word document (.docx) written like the template:
 *
 *   Q1. Question text (more paragraphs, a table or pictures may follow)
 *   A) option   B) option   C) option   D) option     (2 to 6 options, A–F, one per line; text, formula or picture)
 *   Answer: B
 *   Course: Class 12   Subject: Physics   Topic: Kinematics   Difficulty: Medium   Marks: 4
 *   Explanation: … (may go on for several paragraphs, until the next "Q…")
 *
 * Bold, italic, underline, strike, superscript, subscript, alignment, tables, pictures and Word
 * equations are kept. Anything before the first "Q1." (the instructions) is skipped.
 */
class DocxQuestionReader
{
    private const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

    private const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

    private const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';

    private const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';

    private const V = 'urn:schemas-microsoft-com:vml';

    /** Meta lines ("Answer: B"); longer names first so "Negative marks" is not read as "Marks". */
    private const META = '/^\s*(question\s*type|type|correct\s*answer|correct\s*option|answer|course|class|exam|subject|chapter|topic|difficulty|level|negative\s*marks|marks|source|year|explanation|solution)\s*[:：\-–]\s*/iu';

    private const QUESTION = '/^\s*Q(?:uestion)?\s*\.?\s*(\d{1,5})\s*[.:)\-–]\s*/iu';

    private const OPTION = '/^\s*\(?([A-Fa-f])\s*[).:]\s*/u';

    private ZipArchive $zip;

    /** @var array<string, string> relationship id → path inside the package */
    private array $rels = [];

    private OmmlToLatex $math;

    /** @var list<array<string, mixed>> */
    private array $items = [];

    /** @var array<string, mixed>|null */
    private ?array $current = null;

    /** question | A … F | explanation | meta */
    private string $field = 'question';

    /** @var list<array{question: int|null, location: string, field: string, message: string, fix: string}> */
    private array $fileErrors = [];

    /**
     * @return array{items: list<array<string, mixed>>, fileErrors: list<array<string, mixed>>, images: array<string, array{path: string}>, zip: ZipArchive|null}
     */
    public function read(string $path): array
    {
        $this->math = new OmmlToLatex;
        $this->zip = new ZipArchive;
        if ($this->zip->open($path) !== true || $this->zip->locateName('word/document.xml') === false) {
            return ['items' => [], 'fileErrors' => [$this->fileError('This is not a valid Word document (.docx).', 'Open the file in Microsoft Word or Google Docs and save it again as "Word Document (.docx)".')], 'images' => [], 'zip' => null];
        }

        $this->rels = $this->readRels();
        $doc = new DOMDocument;
        $previous = libxml_use_internal_errors(true);
        $loaded = $doc->loadXML((string) $this->zip->getFromName('word/document.xml'), LIBXML_NONET | LIBXML_COMPACT | LIBXML_PARSEHUGE);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
        if (! $loaded) {
            return ['items' => [], 'fileErrors' => [$this->fileError('The Word document could not be read (it may be damaged).', 'Open it in Word and save a new copy as .docx.')], 'images' => [], 'zip' => null];
        }

        $xp = new DOMXPath($doc);
        $xp->registerNamespace('w', self::W);
        $body = $xp->query('//w:body')->item(0);
        if ($body) {
            $this->blocks($body);
        }
        $this->finish();

        $images = [];
        foreach ($this->rels as $id => $target) {
            $images[$id] = ['path' => $target];
        }

        return ['items' => $this->items, 'fileErrors' => $this->fileErrors, 'images' => $images, 'zip' => $this->zip];
    }

    /** Body-level content in order: paragraphs, tables, and content controls around them. */
    private function blocks(DOMNode $parent): void
    {
        foreach ($parent->childNodes as $node) {
            if (! $node instanceof DOMElement || $node->namespaceURI !== self::W) {
                continue;
            }
            match ($node->localName) {
                'p' => $this->paragraph($node),
                'tbl' => $this->table($node),
                'sdt' => $this->blocks($this->child($node, 'sdtContent') ?? $node),
                default => null,
            };
        }
    }

    private function paragraph(DOMElement $p): void
    {
        $segments = $this->merge($this->inline($p));
        $plain = $this->plain($segments);
        $align = $this->align($p);

        if (preg_match(self::QUESTION, $plain, $m)) {
            $this->finish();
            $this->current = [
                'number' => count($this->items) + 1,
                'label' => 'Q'.$m[1],
                'fields' => [],
                'rich' => ['question' => '', 'A' => '', 'B' => '', 'C' => '', 'D' => '', 'E' => '', 'F' => '', 'explanation' => ''],
                'present' => [],
                'problems' => [],
            ];
            $this->field = 'question';
            $this->append($this->strip($segments, mb_strlen($m[0])), $align);

            return;
        }
        if ($this->current === null) {
            return; // instructions above the first question
        }
        if (preg_match(self::META, $plain, $m)) {
            $key = $this->metaKey($m[1]);
            $rest = $this->strip($segments, mb_strlen($m[0]));
            if ($key === 'explanation') {
                $this->field = 'explanation';
                $this->append($rest, $align);
            } else {
                $this->current['fields'][$key] = trim($this->plain($rest));
                $this->field = 'meta';
            }

            return;
        }
        if (in_array($this->field, ['question', ...Question::OPTION_LABELS], true) && preg_match(self::OPTION, $plain, $m)) {
            $letter = strtoupper($m[1]);
            if (isset($this->current['present'][$letter])) {
                $this->problem("Option {$letter}", "Option {$letter} appears twice.", "Keep one line starting with \"{$letter})\" for this question.");
            }
            $this->current['present'][$letter] = true;
            $this->field = $letter;
            $this->append($this->strip($segments, mb_strlen($m[0])), $align);

            return;
        }
        if ($this->isEmpty($segments)) {
            return;
        }
        if ($this->field === 'meta') {
            $this->problem('Layout', 'There is text after the details lines that is not part of the question: "'.mb_strimwidth(trim($plain), 0, 60, '…').'"', 'Put it in the question, an option or after "Explanation:", or start the next question with "Q" and its number.');

            return;
        }
        $this->append($segments, $align);
    }

    private function table(DOMElement $tbl): void
    {
        if ($this->current === null) {
            return;
        }
        if ($this->field === 'meta') {
            $this->problem('Layout', 'A table comes after the details lines.', 'Move the table into the question, an option or the explanation.');

            return;
        }
        $rows = '';
        foreach ($tbl->childNodes as $tr) {
            if (! $tr instanceof DOMElement || $tr->localName !== 'tr') {
                continue;
            }
            $cells = '';
            foreach ($tr->childNodes as $tc) {
                if (! $tc instanceof DOMElement || $tc->localName !== 'tc') {
                    continue;
                }
                $inner = '';
                foreach ($tc->childNodes as $cp) {
                    if ($cp instanceof DOMElement && $cp->localName === 'p') {
                        $inner .= '<p>'.$this->html($this->merge($this->inline($cp))).'</p>';
                    }
                }
                $cells .= '<td>'.$inner.'</td>';
            }
            $rows .= '<tr>'.$cells.'</tr>';
        }
        $this->current['rich'][$this->field] .= '<table><tbody>'.$rows.'</tbody></table>';
    }

    /**
     * A paragraph's content as segments: text with formatting, line breaks, pictures and formulas.
     *
     * @return list<array<string, mixed>>
     */
    private function inline(DOMElement $parent): array
    {
        $out = [];
        foreach ($parent->childNodes as $node) {
            if (! $node instanceof DOMElement) {
                continue;
            }
            if ($node->namespaceURI === OmmlToLatex::NS) {
                if ($node->localName === 'oMathPara') {
                    foreach ($node->getElementsByTagNameNS(OmmlToLatex::NS, 'oMath') as $math) {
                        $out[] = ['t' => 'math', 'latex' => $this->math->convert($math), 'display' => true];
                    }
                } elseif ($node->localName === 'oMath') {
                    $out[] = ['t' => 'math', 'latex' => $this->math->convert($node), 'display' => false];
                }

                continue;
            }
            if ($node->namespaceURI !== self::W) {
                continue;
            }
            switch ($node->localName) {
                case 'r':
                    array_push($out, ...$this->run($node));
                    break;
                case 'hyperlink':
                case 'ins':
                case 'smartTag':
                case 'fldSimple':
                case 'customXml':
                case 'sdt':
                case 'sdtContent':
                    array_push($out, ...$this->inline($node));
                    break;
            }
        }

        return $out;
    }

    /** @return list<array<string, mixed>> */
    private function run(DOMElement $r): array
    {
        $marks = $this->marks($r);
        $out = [];
        foreach ($r->childNodes as $node) {
            if (! $node instanceof DOMElement) {
                continue;
            }
            $name = $node->localName;
            if ($name === 't') {
                $out[] = ['t' => 'text', 'text' => $node->textContent, 'marks' => $marks];
            } elseif ($name === 'tab') {
                $out[] = ['t' => 'text', 'text' => ' ', 'marks' => $marks];
            } elseif ($name === 'br' || $name === 'cr') {
                $out[] = ['t' => 'br'];
            } elseif ($name === 'noBreakHyphen') {
                $out[] = ['t' => 'text', 'text' => '-', 'marks' => $marks];
            } elseif ($name === 'drawing' || $name === 'pict' || $name === 'object') {
                array_push($out, ...$this->pictures($node));
            }
        }

        return $out;
    }

    /** @return list<array<string, mixed>> */
    private function pictures(DOMElement $node): array
    {
        $out = [];
        foreach ($node->getElementsByTagNameNS(self::A, 'blip') as $blip) {
            $id = $blip->getAttributeNS(self::R, 'embed');
            $extent = $node->getElementsByTagNameNS(self::WP, 'extent')->item(0);
            $width = $extent instanceof DOMElement ? (int) round(((int) $extent->getAttribute('cx')) / 9525) : 0;
            $out[] = ['t' => 'img', 'id' => $id, 'width' => $width];
        }
        if (! $out) {
            foreach ($node->getElementsByTagNameNS(self::V, 'imagedata') as $img) {
                $out[] = ['t' => 'img', 'id' => $img->getAttributeNS(self::R, 'id'), 'width' => 0];
            }
        }

        return $out;
    }

    /** @return list<string> */
    private function marks(DOMElement $r): array
    {
        $props = $this->child($r, 'rPr');
        if (! $props) {
            return [];
        }
        $on = function (string $name) use ($props): bool {
            $el = $this->child($props, $name);
            if (! $el) {
                return false;
            }
            $val = $el->getAttributeNS(self::W, 'val');

            return ! in_array(strtolower($val), ['0', 'false', 'none', 'off'], true);
        };
        $marks = [];
        foreach (['b' => 'strong', 'i' => 'em', 'u' => 'u', 'strike' => 's', 'dstrike' => 's'] as $tag => $mark) {
            if ($on($tag)) {
                $marks[] = $mark;
            }
        }
        $vert = $this->child($props, 'vertAlign')?->getAttributeNS(self::W, 'val');
        if ($vert === 'superscript') {
            $marks[] = 'sup';
        } elseif ($vert === 'subscript') {
            $marks[] = 'sub';
        }

        return array_values(array_unique($marks));
    }

    private function align(DOMElement $p): ?string
    {
        $jc = $this->child($this->child($p, 'pPr') ?? $p, 'jc')?->getAttributeNS(self::W, 'val');

        return match ($jc) {
            'center' => 'center', 'right', 'end' => 'right', 'both', 'distribute' => 'justify', default => null,
        };
    }

    private function child(DOMElement $el, string $name): ?DOMElement
    {
        foreach ($el->childNodes as $c) {
            if ($c instanceof DOMElement && $c->namespaceURI === self::W && $c->localName === $name) {
                return $c;
            }
        }

        return null;
    }

    /**
     * Joins neighbouring text with the same formatting (Word splits words into many runs).
     *
     * @param  list<array<string, mixed>>  $segments
     * @return list<array<string, mixed>>
     */
    private function merge(array $segments): array
    {
        $out = [];
        foreach ($segments as $s) {
            $last = array_key_last($out);
            if ($s['t'] === 'text' && $last !== null && $out[$last]['t'] === 'text' && $out[$last]['marks'] === $s['marks']) {
                $out[$last]['text'] .= $s['text'];
            } else {
                $out[] = $s;
            }
        }

        return $out;
    }

    /** @param list<array<string, mixed>> $segments */
    private function plain(array $segments): string
    {
        return implode('', array_map(fn ($s) => match ($s['t']) {
            'text' => $s['text'], 'math' => '$'.$s['latex'].'$', 'br' => ' ', default => '',
        }, $segments));
    }

    /**
     * Drops the first $chars characters ("Q12. ", "B) ", "Answer: ") from the start of the segments.
     *
     * @param  list<array<string, mixed>>  $segments
     * @return list<array<string, mixed>>
     */
    private function strip(array $segments, int $chars): array
    {
        $out = [];
        foreach ($segments as $s) {
            if ($chars > 0) {
                $len = match ($s['t']) {
                    'text' => mb_strlen($s['text']), 'math' => mb_strlen($s['latex']) + 2, 'br' => 1, default => 0,
                };
                if ($s['t'] === 'text' && $len > $chars) {
                    $s['text'] = mb_substr($s['text'], $chars);
                    $chars = 0;
                } elseif ($len > 0) {
                    $chars -= $len;

                    continue;
                }
            }
            $out[] = $s;
        }

        return $out;
    }

    /** @param list<array<string, mixed>> $segments */
    private function isEmpty(array $segments): bool
    {
        foreach ($segments as $s) {
            if ($s['t'] === 'img' || $s['t'] === 'math' || ($s['t'] === 'text' && trim(str_replace("\u{00A0}", ' ', $s['text'])) !== '')) {
                return false;
            }
        }

        return true;
    }

    /** @param list<array<string, mixed>> $segments */
    private function append(array $segments, ?string $align): void
    {
        if ($this->isEmpty($segments)) {
            return;
        }
        $style = $align ? ' style="text-align: '.$align.';"' : '';
        $this->current['rich'][$this->field] .= '<p'.$style.'>'.$this->html($segments).'</p>';
    }

    /**
     * Segments as editor HTML. Text written as $latex$ becomes a formula too; pictures get a placeholder
     * address ("import:rId7") that is swapped for the stored file when the import is saved.
     *
     * @param  list<array<string, mixed>>  $segments
     */
    private function html(array $segments): string
    {
        $html = '';
        foreach ($segments as $s) {
            if ($s['t'] === 'text') {
                $inner = app(HtmlSanitizer::class)->mathToSpans(e($s['text']));
                foreach ($s['marks'] as $mark) {
                    $inner = "<{$mark}>{$inner}</{$mark}>";
                }
                $html .= $inner;
            } elseif ($s['t'] === 'br') {
                $html .= '<br>';
            } elseif ($s['t'] === 'math') {
                $html .= '<span data-type="math" data-latex="'.e($s['latex']).'" data-display="'.($s['display'] ? 'true' : 'false').'"></span>';
            } elseif ($s['t'] === 'img') {
                $width = $s['width'] > 0 ? ' width="'.min(800, $s['width']).'"' : '';
                $html .= '<img src="import:'.e($s['id']).'"'.$width.' data-align="center">';
            }
        }

        return $html;
    }

    private function metaKey(string $label): string
    {
        $l = strtolower((string) preg_replace('/\s+/', ' ', trim($label)));

        return match ($l) {
            'question type', 'type' => 'question_type',
            'correct answer', 'correct option', 'answer' => 'correct_answer',
            'course', 'class', 'exam' => 'course',
            'level', 'difficulty' => 'difficulty',
            'negative marks' => 'negative_marks',
            'solution', 'explanation' => 'explanation',
            default => $l,
        };
    }

    private function finish(): void
    {
        if ($this->current !== null) {
            $this->items[] = $this->current;
        }
        $this->current = null;
        $this->field = 'question';
    }

    private function problem(string $field, string $message, string $fix): void
    {
        $this->current['problems'][] = ['field' => $field, 'message' => $message, 'fix' => $fix];
    }

    /** @return array{question: null, location: string, field: string, message: string, fix: string} */
    private function fileError(string $message, string $fix): array
    {
        return ['question' => null, 'location' => 'Document', 'field' => 'File', 'message' => $message, 'fix' => $fix];
    }

    /** @return array<string, string> */
    private function readRels(): array
    {
        $xml = $this->zip->getFromName('word/_rels/document.xml.rels');
        if ($xml === false) {
            return [];
        }
        $doc = new DOMDocument;
        $previous = libxml_use_internal_errors(true);
        $ok = $doc->loadXML($xml, LIBXML_NONET);
        libxml_use_internal_errors($previous);
        if (! $ok) {
            return [];
        }
        $rels = [];
        foreach ($doc->getElementsByTagName('Relationship') as $rel) {
            if (str_ends_with($rel->getAttribute('Type'), '/image') && $rel->getAttribute('TargetMode') !== 'External') {
                $target = ltrim($rel->getAttribute('Target'), '/');
                $rels[$rel->getAttribute('Id')] = str_starts_with($target, 'word/') ? $target : 'word/'.$target;
            }
        }

        return $rels;
    }
}
