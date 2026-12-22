<?php

namespace App\Services\Email;

/**
 * A formatted text, as the editor in the admin panel (TipTap) makes it: a tree of { type, attrs?, content?,
 * marks?, text? }. Used by the email templates and by announcements. It is never HTML. `clean` keeps only what
 * is listed here, so a stored text can only contain what RichTextHtml (and the website) knows how to draw.
 */
final class RichText
{
    public const ALIGN = ['left', 'center', 'right', 'justify'];

    private const MAX_DEPTH = 12;

    private const SIMPLE_MARKS = ['bold', 'italic', 'underline', 'strike'];

    /** "Hi {name}, **bold**" with empty lines between paragraphs: how config/emails.php writes a text. @return array<string, mixed> */
    public static function fromText(string $text): array
    {
        $paragraphs = preg_split('/\R\s*\R/u', trim($text), flags: PREG_SPLIT_NO_EMPTY) ?: [''];

        return ['type' => 'doc', 'content' => array_map(function (string $paragraph): array {
            $content = [];
            foreach (preg_split('/(\*\*.+?\*\*)/u', $paragraph, flags: PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY) ?: [] as $run) {
                $bold = preg_match('/^\*\*(.+)\*\*$/us', $run, $m) === 1;
                $marks = $bold ? ['marks' => [['type' => 'bold']]] : [];
                foreach (preg_split('/(\{\w+\}|\R)/u', $bold ? $m[1] : $run, flags: PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY) ?: [] as $part) {
                    $content[] = match (true) {
                        preg_match('/^\{(\w+)\}$/', $part, $word) === 1 => ['type' => 'field', 'attrs' => ['word' => $word[1]]] + $marks,
                        preg_match('/^\R$/', $part) === 1 => ['type' => 'hardBreak'],
                        default => ['type' => 'text', 'text' => $part] + $marks,
                    };
                }
            }

            return ['type' => 'paragraph'] + ($content ? ['content' => $content] : []);
        }, $paragraphs)];
    }

    /** Plain typed text as it is: empty lines start a paragraph, a single line break stays one. No bold, no {words}. @return array<string, mixed> */
    public static function fromPlain(string $text): array
    {
        $paragraphs = preg_split('/\R\s*\R/u', trim($text), flags: PREG_SPLIT_NO_EMPTY) ?: [''];

        return ['type' => 'doc', 'content' => array_map(function (string $paragraph): array {
            $content = [];
            foreach (preg_split('/(\R)/u', $paragraph, flags: PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY) ?: [] as $part) {
                $content[] = preg_match('/^\R$/', $part) === 1 ? ['type' => 'hardBreak'] : ['type' => 'text', 'text' => $part];
            }

            return ['type' => 'paragraph'] + ($content ? ['content' => $content] : []);
        }, $paragraphs)];
    }

    /**
     * Only known parts with allowed values; anything else is left out. Null if nothing would be shown.
     *
     * @param  bool  $line  one line of text (the heading of the email)
     * @param  bool  $media  false: no uploaded pictures and no {placeholders} (an announcement)
     * @return array<string, mixed>|null
     */
    public static function clean(mixed $doc, bool $line = false, bool $media = true): ?array
    {
        if (! is_array($doc) || ($doc['type'] ?? null) !== 'doc') {
            return null;
        }
        $blocks = self::blocks($doc['content'] ?? null, 1);
        if (! $media) {
            $blocks = self::withoutMedia($blocks);
        }
        if ($line) {
            $blocks = array_slice(array_values(array_filter($blocks, fn (array $b) => $b['type'] === 'paragraph')), 0, 1);
        }
        // The editor keeps an empty line at the end to type in.
        while ($blocks && end($blocks) === ['type' => 'paragraph']) {
            array_pop($blocks);
        }
        $clean = ['type' => 'doc', 'content' => $blocks];

        return trim(self::plain($clean)) === '' && self::files($clean) === [] ? null : $clean;
    }

    /** The words only, with {placeholders} as they are written. @param array<string, mixed> $node */
    public static function plain(array $node): string
    {
        return match ($node['type']) {
            'text' => $node['text'],
            'field' => '{'.$node['attrs']['word'].'}',
            'hardBreak' => "\n",
            default => implode(in_array($node['type'], ['paragraph', 'heading'], true) ? '' : "\n", array_map(self::plain(...), $node['content'] ?? [])),
        };
    }

    /** @param array<string, mixed>|null $node @return list<int> ids of the pictures in it */
    public static function files(?array $node): array
    {
        if (($node['type'] ?? null) === 'image') {
            return [$node['attrs']['file']];
        }

        return array_values(array_unique(array_merge([], ...array_map(self::files(...), $node['content'] ?? []))));
    }

    /** For the editor, which needs the address of every picture. @param array<string, mixed> $node @param array<int, string> $urls */
    public static function withUrls(array $node, array $urls): array
    {
        if ($node['type'] === 'image') {
            $node['attrs']['src'] = $urls[$node['attrs']['file']] ?? null;
        } elseif (isset($node['content'])) {
            $node['content'] = array_map(fn (array $n) => self::withUrls($n, $urls), $node['content']);
        }

        return $node;
    }

    /**
     * The same blocks without pictures and {placeholders}; a list or table left empty goes too.
     *
     * @param  list<array<string, mixed>>  $nodes
     * @return list<array<string, mixed>>
     */
    private static function withoutMedia(array $nodes): array
    {
        $kept = [];
        foreach ($nodes as $node) {
            if (in_array($node['type'], ['image', 'field'], true)) {
                continue;
            }
            if (isset($node['content'])) {
                $node['content'] = self::withoutMedia($node['content']);
                if ($node['content'] === []) {
                    unset($node['content']);
                    if (in_array($node['type'], ['bulletList', 'orderedList', 'listItem', 'table', 'tableRow'], true)) {
                        continue;
                    }
                    if (in_array($node['type'], ['tableCell', 'tableHeader'], true)) {
                        // A cell always holds a line, even an empty one.
                        $node['content'] = [['type' => 'paragraph']];
                    }
                }
            }
            $kept[] = $node;
        }

        return $kept;
    }

    /** @return list<array<string, mixed>> */
    private static function blocks(mixed $nodes, int $depth): array
    {
        return self::each($nodes, $depth, fn (array $n, string $type, array $attrs) => match ($type) {
            'paragraph' => self::node('paragraph', self::textAttrs($attrs), self::inline($n['content'] ?? null)),
            'heading' => self::node('heading', ['level' => max(1, min(3, (int) self::number($attrs['level'] ?? null, 2)))] + self::textAttrs($attrs), self::inline($n['content'] ?? null)),
            'bulletList' => self::filled('bulletList', [], self::children($n, 'listItem', $depth)),
            'orderedList' => self::filled('orderedList', ['start' => max(1, min(999, (int) self::number($attrs['start'] ?? null, 1)))], self::children($n, 'listItem', $depth)),
            'table' => self::filled('table', [], self::each($n['content'] ?? null, $depth + 1, fn (array $row, string $t) => $t !== 'tableRow' ? null : self::filled('tableRow', [], self::each($row['content'] ?? null, $depth + 2, fn (array $cell, string $c, array $a) => in_array($c, ['tableCell', 'tableHeader'], true)
                ? self::node($c, ['colspan' => self::span($a['colspan'] ?? null), 'rowspan' => self::span($a['rowspan'] ?? null)], self::blocks($cell['content'] ?? null, $depth + 3) ?: [['type' => 'paragraph']])
                : null)))),
            'image' => ($file = (int) self::number($attrs['file'] ?? null, 0)) > 0
                ? self::node('image', ['file' => $file, 'width' => max(10, min(100, (int) self::number($attrs['width'] ?? null, 100)))] + self::textAttrs(['textAlign' => $attrs['align'] ?? null]))
                : null,
            'horizontalRule' => ['type' => 'horizontalRule'],
            default => null,
        });
    }

    /** @param array<string, mixed> $node @return list<array<string, mixed>> */
    private static function children(array $node, string $type, int $depth): array
    {
        return self::each($node['content'] ?? null, $depth + 1, fn (array $n, string $t) => $t === $type ? self::filled($type, [], self::blocks($n['content'] ?? null, $depth + 2)) : null);
    }

    /** @return list<array<string, mixed>> */
    private static function inline(mixed $nodes): array
    {
        return self::each($nodes, 1, function (array $n, string $type, array $attrs): ?array {
            $marks = self::marks($n['marks'] ?? null);
            $marks = $marks ? ['marks' => $marks] : [];
            if ($type === 'text' && is_string($n['text'] ?? null)) {
                $text = (string) preg_replace('/[\x00-\x1F\x7F]+/', ' ', $n['text']);

                return $text === '' ? null : ['type' => 'text', 'text' => $text] + $marks;
            }
            if ($type === 'field' && is_string($attrs['word'] ?? null) && preg_match('/^\w{1,30}$/D', $attrs['word'])) {
                return ['type' => 'field', 'attrs' => ['word' => $attrs['word']]] + $marks;
            }

            return $type === 'hardBreak' ? ['type' => 'hardBreak'] : null;
        });
    }

    /** @return list<array<string, mixed>> */
    private static function marks(mixed $marks): array
    {
        return self::each($marks, 1, function (array $mark, string $type, array $attrs): ?array {
            if (in_array($type, self::SIMPLE_MARKS, true)) {
                return ['type' => $type];
            }
            if ($type === 'link') {
                $href = is_string($attrs['href'] ?? null) ? trim($attrs['href']) : '';

                return strlen($href) <= 500 && preg_match('~^(https?://|mailto:|tel:)[^\s<>"\']+$~iD', $href) ? ['type' => 'link', 'attrs' => ['href' => $href]] : null;
            }
            if ($type !== 'textStyle') {
                return null;
            }
            $color = fn (string $key) => is_string($attrs[$key] ?? null) && preg_match('/^#[0-9a-f]{6}$/iD', $attrs[$key]) ? strtoupper($attrs[$key]) : null;
            $size = (int) self::number($attrs['fontSize'] ?? null, 0);
            $look = array_filter([
                'fontFamily' => is_string($attrs['fontFamily'] ?? null) && config("emails.fonts.{$attrs['fontFamily']}") ? $attrs['fontFamily'] : null,
                'fontSize' => $size >= 8 && $size <= 72 ? $size : null,
                'color' => $color('color'),
                'backgroundColor' => $color('backgroundColor'),
            ], fn ($v) => $v !== null);

            return $look ? ['type' => 'textStyle', 'attrs' => $look] : null;
        });
    }

    /** @param array<string, mixed> $attrs @return array<string, mixed> */
    private static function textAttrs(array $attrs): array
    {
        $line = self::number($attrs['lineHeight'] ?? null, 0);

        return array_filter([
            'textAlign' => in_array($attrs['textAlign'] ?? null, self::ALIGN, true) ? $attrs['textAlign'] : null,
            'lineHeight' => $line >= 1 && $line <= 3 ? round($line, 2) : null,
        ], fn ($v) => $v !== null);
    }

    /**
     * @param  callable(array<string, mixed>, string, array<string, mixed>): (array<string, mixed>|null)  $make
     * @return list<array<string, mixed>>
     */
    private static function each(mixed $nodes, int $depth, callable $make): array
    {
        $made = [];
        foreach (is_array($nodes) && $depth <= self::MAX_DEPTH ? $nodes : [] as $node) {
            if (is_array($node) && is_string($node['type'] ?? null)) {
                $made[] = $make($node, $node['type'], is_array($node['attrs'] ?? null) ? $node['attrs'] : []);
            }
        }

        return array_values(array_filter($made));
    }

    /** @param array<string, mixed> $attrs @param list<array<string, mixed>> $content @return array<string, mixed> */
    private static function node(string $type, array $attrs, array $content = []): array
    {
        return ['type' => $type] + ($attrs ? ['attrs' => $attrs] : []) + ($content ? ['content' => $content] : []);
    }

    /** A list or table without anything in it is left out. @param array<string, mixed> $attrs @param list<array<string, mixed>> $content @return array<string, mixed>|null */
    private static function filled(string $type, array $attrs, array $content): ?array
    {
        return $content ? self::node($type, $attrs, $content) : null;
    }

    private static function number(mixed $value, float $else): float
    {
        return is_numeric($value) ? (float) $value : $else;
    }

    private static function span(mixed $value): int
    {
        return max(1, min(10, (int) self::number($value, 1)));
    }
}
