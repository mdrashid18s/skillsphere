<?php

namespace App\Support;

use DOMDocument;
use DOMElement;
use DOMNode;
use DOMText;
use Illuminate\Support\Facades\Storage;

/**
 * Cleans the rich text written in the question editor down to a small allowlist, so it can be shown
 * to students as HTML safely: formatting, lists, headings, tables, links, maths and images that were
 * uploaded to our own storage. Everything else (scripts, event handlers, other sites' images, inline
 * styles other than alignment and font size) is removed.
 */
class HtmlSanitizer
{
    private const CELL = ['colspan', 'rowspan', 'colwidth', 'style'];

    /** @var array<string, list<string>> Allowed tags and the attributes each may keep. */
    private const TAGS = [
        'p' => ['style'], 'br' => [], 'strong' => [], 'b' => [], 'em' => [], 'i' => [], 'u' => [], 's' => [],
        'sup' => [], 'sub' => [], 'h2' => ['style'], 'h3' => ['style'], 'h4' => ['style'],
        'ul' => [], 'ol' => ['start'], 'li' => [], 'blockquote' => [], 'hr' => [], 'code' => [], 'pre' => [],
        'a' => ['href'], 'img' => ['src', 'alt', 'width', 'height', 'data-align'],
        'table' => ['style'], 'colgroup' => [], 'col' => ['style'], 'thead' => [], 'tbody' => [], 'tr' => [],
        'th' => self::CELL, 'td' => self::CELL,
        'span' => ['style', 'data-type', 'data-latex', 'data-display'],
    ];

    /** Removed together with everything inside them. */
    private const DROP = [
        'script', 'style', 'iframe', 'frame', 'object', 'embed', 'svg', 'math', 'template', 'noscript', 'textarea',
        'select', 'button', 'input', 'form', 'head', 'title', 'meta', 'link', 'base', 'video', 'audio', 'canvas',
    ];

    /** Tags that start a new line in the plain-text version. */
    private const BLOCKS = ['p', 'h2', 'h3', 'h4', 'li', 'blockquote', 'pre', 'tr', 'table', 'ul', 'ol', 'hr'];

    /** Clean HTML from the editor; null when nothing is left (no text, no image, no maths). */
    public function clean(?string $html): ?string
    {
        if ($html === null || trim($html) === '') {
            return null;
        }
        $body = $this->load($html);
        $this->cleanChildren($body);

        $hasContent = trim(str_replace("\u{00A0}", ' ', $body->textContent)) !== ''
            || $body->getElementsByTagName('img')->length > 0
            || str_contains($this->save($body), 'data-type="math"');

        return $hasContent ? $this->save($body) : null;
    }

    /**
     * Plain-text version of (clean) HTML for search, CSV and older screens: maths stays as $latex$,
     * images are left out and blocks become lines.
     */
    public function toPlainText(?string $html): string
    {
        if ($html === null || trim($html) === '') {
            return '';
        }
        $text = str_replace("\u{00A0}", ' ', $this->text($this->load($html)));
        $lines = array_map(fn ($l) => trim((string) preg_replace('/[ \t]+/u', ' ', $l)), explode("\n", $text));

        return trim((string) preg_replace("/\n{3,}/", "\n\n", implode("\n", $lines)));
    }

    /** $inline$ or $$display$$ maths written as text, as in the question editor's plain-text fields. */
    public const MATH_PATTERN = '/\$\$([\s\S]+?)\$\$|(?<!\\\\)\$((?:\\\\\$|[^$\n])+?)(?<!\\\\)\$/u';

    /**
     * Plain text (line breaks, $maths$) as editor HTML: paragraphs, and the maths as maths nodes so it is
     * drawn the same way as formulas written in the editor.
     */
    public function fromPlainText(?string $text): string
    {
        $paragraphs = preg_split('/\R{2,}/u', trim((string) $text)) ?: [];

        return collect($paragraphs)
            ->filter(fn ($p) => trim($p) !== '')
            ->map(fn ($p) => '<p>'.implode('<br>', array_map(fn ($line) => $this->mathToSpans(e($line)), preg_split('/\R/u', trim($p)) ?: [])).'</p>')
            ->implode('');
    }

    /**
     * Turns $maths$ in HTML text (outside tags) into maths nodes. The text must already be HTML-escaped.
     */
    public function mathToSpans(string $html): string
    {
        $parts = preg_split('/(<[^>]*>)/u', $html, -1, PREG_SPLIT_DELIM_CAPTURE) ?: [];
        foreach ($parts as $i => $part) {
            if ($part === '' || $part[0] === '<' || ! str_contains($part, '$')) {
                continue;
            }
            $parts[$i] = (string) preg_replace_callback(self::MATH_PATTERN, function ($m) {
                $display = ($m[1] ?? '') !== '';
                $latex = html_entity_decode($display ? $m[1] : $m[2], ENT_QUOTES | ENT_HTML5, 'UTF-8');

                return '<span data-type="math" data-latex="'.e($latex).'" data-display="'.($display ? 'true' : 'false').'"></span>';
            }, $part);
        }

        return str_replace('\\$', '$', implode('', $parts));
    }

    /**
     * The image addresses in (clean) HTML.
     *
     * @return list<string>
     */
    public function images(?string $html): array
    {
        preg_match_all('/<img[^>]*\ssrc="([^"]+)"/i', (string) $html, $m);

        return $m[1];
    }

    private function load(string $html): DOMElement
    {
        $doc = new DOMDocument('1.0', 'UTF-8');
        $previous = libxml_use_internal_errors(true);
        $doc->loadHTML('<?xml encoding="UTF-8"><html><body>'.$html.'</body></html>', LIBXML_NONET);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        return $doc->getElementsByTagName('body')->item(0);
    }

    private function save(DOMElement $body): string
    {
        $out = '';
        foreach ($body->childNodes as $child) {
            $out .= $body->ownerDocument->saveHTML($child);
        }

        return trim($out);
    }

    private function cleanChildren(DOMNode $parent): void
    {
        foreach (iterator_to_array($parent->childNodes) as $child) {
            if ($child instanceof DOMText) {
                continue;
            }
            if (! $child instanceof DOMElement) {
                $parent->removeChild($child);

                continue;
            }
            $tag = strtolower($child->tagName);
            if (in_array($tag, self::DROP, true)) {
                $parent->removeChild($child);

                continue;
            }
            if (! isset(self::TAGS[$tag])) {
                $this->cleanChildren($child);
                $this->unwrap($child);

                continue;
            }
            if ($this->cleanElement($child, $tag)) {
                $this->cleanChildren($child);
            }
        }
    }

    /** Keep only the allowed attributes with safe values. Returns false when the element was removed or unwrapped. */
    private function cleanElement(DOMElement $el, string $tag): bool
    {
        $kept = [];
        foreach (self::TAGS[$tag] as $name) {
            if (! $el->hasAttribute($name)) {
                continue;
            }
            $value = $this->attribute($tag, $name, trim($el->getAttribute($name)));
            if ($value !== null) {
                $kept[$name] = $value;
            }
        }
        foreach (iterator_to_array($el->attributes) as $attr) {
            $el->removeAttribute($attr->nodeName);
        }

        if ($tag === 'img' && ! isset($kept['src'])) {
            $el->parentNode->removeChild($el);

            return false;
        }
        if ($tag === 'a') {
            if (! isset($kept['href'])) {
                $this->cleanChildren($el);
                $this->unwrap($el);

                return false;
            }
            $kept += ['target' => '_blank', 'rel' => 'noopener noreferrer nofollow'];
        }
        if ($tag === 'span') {
            if (($kept['data-type'] ?? null) === 'math') {
                if (($kept['data-latex'] ?? '') === '') {
                    $el->parentNode->removeChild($el);

                    return false;
                }
                // A maths node is drawn from its LaTeX; whatever was inside it is not kept.
                while ($el->firstChild) {
                    $el->removeChild($el->firstChild);
                }
                $kept = array_intersect_key($kept, array_flip(['data-type', 'data-latex', 'data-display']));
            } else {
                $kept = array_intersect_key($kept, ['style' => true]);
                if ($kept === []) {
                    $this->cleanChildren($el);
                    $this->unwrap($el);

                    return false;
                }
            }
        }

        foreach ($kept as $name => $value) {
            $el->setAttribute($name, $value);
        }

        return true;
    }

    private function attribute(string $tag, string $name, string $value): ?string
    {
        return match ($name) {
            'style' => $this->style($tag, $value),
            'href' => preg_match('#^(https?://|mailto:)[^\s"\'<>]+$#i', $value) ? $value : null,
            'src' => $this->imageSrc($value),
            'alt' => mb_substr($value, 0, 200),
            'width', 'height' => preg_match('/^\d{1,4}$/', $value) && (int) $value > 0 ? $value : null,
            'data-align' => in_array($value, ['left', 'center', 'right'], true) ? $value : null,
            'data-type' => $value === 'math' ? $value : null,
            'data-latex' => mb_substr((string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $value), 0, 2000),
            'data-display' => $value === 'true' ? 'true' : 'false',
            'start', 'colspan', 'rowspan' => preg_match('/^\d{1,3}$/', $value) ? $value : null,
            'colwidth' => preg_match('/^\d{1,4}(,\d{1,4})*$/', $value) ? $value : null,
            default => null,
        };
    }

    /** Only alignment, font size and table widths are kept. */
    private function style(string $tag, string $style): ?string
    {
        $keep = [];
        foreach (explode(';', $style) as $declaration) {
            if (! str_contains($declaration, ':')) {
                continue;
            }
            [$prop, $value] = array_map(fn ($s) => strtolower(trim($s)), explode(':', $declaration, 2));
            $ok = match ($prop) {
                'text-align' => in_array($tag, ['p', 'h2', 'h3', 'h4', 'td', 'th'], true) && in_array($value, ['left', 'center', 'right', 'justify'], true),
                'font-size' => $tag === 'span' && preg_match('/^\d{1,2}(\.\d{1,2})?(px|em|rem)$/', $value) === 1,
                'width', 'min-width' => in_array($tag, ['table', 'col', 'td', 'th'], true) && preg_match('/^\d{1,4}px$/', $value) === 1,
                default => false,
            };
            if ($ok) {
                $keep[] = "{$prop}: {$value}";
            }
        }

        return $keep ? implode('; ', $keep).';' : null;
    }

    /**
     * Images must be files we stored under questions/ on the public disk. The address is rebuilt from the
     * stored path, so a question keeps working when the site moves to another domain and is saved again.
     */
    private function imageSrc(string $src): ?string
    {
        $scheme = parse_url($src, PHP_URL_SCHEME);
        if ($scheme !== null && ! in_array(strtolower((string) $scheme), ['http', 'https'], true)) {
            return null;
        }
        $path = (string) parse_url($src, PHP_URL_PATH);
        $storage = rtrim((string) parse_url(Storage::disk('public')->url(''), PHP_URL_PATH), '/').'/';
        if (! str_starts_with($path, $storage.'questions/') || str_contains($path, '..') || ! preg_match('#^[\w./-]+$#', $path)) {
            return null;
        }

        return Storage::disk('public')->url(substr($path, strlen($storage)));
    }

    private function unwrap(DOMElement $el): void
    {
        $parent = $el->parentNode;
        while ($el->firstChild) {
            $parent->insertBefore($el->firstChild, $el);
        }
        $parent->removeChild($el);
    }

    private function text(DOMNode $node): string
    {
        if ($node instanceof DOMText) {
            return (string) preg_replace('/\s+/u', ' ', $node->nodeValue);
        }
        if (! $node instanceof DOMElement) {
            return '';
        }
        $tag = strtolower($node->tagName);
        if ($tag === 'span' && $node->getAttribute('data-type') === 'math') {
            $latex = $node->getAttribute('data-latex');

            return $node->getAttribute('data-display') === 'true' ? '$$'.$latex.'$$' : '$'.$latex.'$';
        }
        if ($tag === 'img') {
            return '';
        }
        if ($tag === 'br') {
            return "\n";
        }
        $inner = '';
        foreach ($node->childNodes as $child) {
            $inner .= $this->text($child);
        }

        return match (true) {
            $tag === 'li' => "\n• ".trim($inner)."\n",
            in_array($tag, ['td', 'th'], true) => trim($inner)."\t",
            in_array($tag, self::BLOCKS, true) => "\n".$inner."\n",
            default => $inner,
        };
    }
}
