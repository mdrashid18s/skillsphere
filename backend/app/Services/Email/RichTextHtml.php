<?php

namespace App\Services\Email;

use Illuminate\Support\HtmlString;

/**
 * Draws a RichText for an email, with the real values in the {placeholders}. Email programs ignore most
 * style sheets, so every style is written on its element. All text is escaped here, at the very end.
 */
final readonly class RichTextHtml
{
    /** Width of the text column in an email, in pixels. A picture of 100% is this wide. */
    private const COLUMN = 520;

    private const HEADINGS = [1 => 26, 2 => 21, 3 => 18];

    /**
     * @param  array<string, mixed>|null  $doc
     * @param  array<string, string>  $values
     */
    public function __construct(private ?array $doc, private array $values) {}

    public static function cid(int $file): string
    {
        return "email-file-{$file}";
    }

    public function isEmpty(): bool
    {
        return $this->doc === null;
    }

    /** @param array<string, mixed> $look  size, gap, ink, strong, line, link and align of the design */
    public function html(array $look): HtmlString
    {
        return new HtmlString($this->blocks($this->doc['content'] ?? [], $look));
    }

    /** The heading: one line, without a tag around it. @param array<string, mixed> $look */
    public function line(array $look): HtmlString
    {
        return new HtmlString($this->inline($this->doc['content'][0]['content'] ?? [], $look));
    }

    public function align(string $default): string
    {
        return $this->doc['content'][0]['attrs']['textAlign'] ?? $default;
    }

    /** For programs that show only text. */
    public function text(): string
    {
        return trim((string) preg_replace('/\n{3,}/', "\n\n", $this->plain($this->doc['content'] ?? [], '')));
    }

    /** @param list<array<string, mixed>> $nodes @param array<string, mixed> $look */
    private function blocks(array $nodes, array $look): string
    {
        return implode("\n", array_map(fn (array $n) => $this->block($n, $look), $nodes));
    }

    /** @param array<string, mixed> $n @param array<string, mixed> $look */
    private function block(array $n, array $look): string
    {
        $attrs = $n['attrs'] ?? [];
        $align = $attrs['textAlign'] ?? $look['align'];
        $content = $n['content'] ?? [];
        $text = fn (int|float $size, float $line, string $ink) => "margin: 0 0 {$look['gap']}px; font-size: {$size}px; line-height: ".($attrs['lineHeight'] ?? $line)."; color: {$ink}; text-align: {$align};";
        switch ($n['type']) {
            case 'paragraph':
                // An empty line stays an empty line.
                return '<p style="'.$text($look['size'], 1.65, $look['ink']).'">'.($this->inline($content, $look) ?: '&nbsp;').'</p>';
            case 'heading':
                return "<h{$attrs['level']} style=\"".$text(self::HEADINGS[$attrs['level']], 1.3, $look['strong']).' font-weight: 700;">'.($this->inline($content, $look) ?: '&nbsp;')."</h{$attrs['level']}>";
            case 'bulletList':
            case 'orderedList':
                $tag = $n['type'] === 'bulletList' ? 'ul' : 'ol';
                $start = ($attrs['start'] ?? 1) > 1 ? " start=\"{$attrs['start']}\"" : '';
                // The text of a list starts on the left, also in a design where everything else is centred.
                $inside = ['gap' => 6, 'align' => $look['align'] === 'center' ? 'left' : $look['align']] + $look;
                $items = array_map(fn (array $item) => "<li style=\"margin: 0; padding: 0 0 0 4px; font-size: {$look['size']}px; color: {$look['ink']}; text-align: left;\">".$this->blocks($item['content'] ?? [], $inside).'</li>', $content);

                return "<{$tag}{$start} style=\"margin: 0 0 {$look['gap']}px; padding: 0 0 0 24px;\">".implode('', $items)."</{$tag}>";
            case 'table':
                $inside = ['gap' => 0, 'align' => 'left'] + $look;
                $rows = array_map(fn (array $row) => '<tr>'.implode('', array_map(function (array $cell) use ($inside, $look): string {
                    $tag = $cell['type'] === 'tableHeader' ? 'th' : 'td';
                    $span = implode('', array_map(fn (string $k) => $cell['attrs'][$k] > 1 ? " {$k}=\"{$cell['attrs'][$k]}\"" : '', ['colspan', 'rowspan']));
                    $head = $tag === 'th' ? " background-color: {$look['box']}; font-weight: 700;" : ' font-weight: 400;';

                    return "<{$tag}{$span} valign=\"top\" style=\"padding: 8px 12px; border: 1px solid {$look['line']}; text-align: left;{$head}\">".$this->blocks($cell['content'] ?? [], $tag === 'th' ? ['ink' => $look['strong']] + $inside : $inside)."</{$tag}>";
                }, $row['content'])).'</tr>', $content);

                return "<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width: 100%; margin: 0 0 {$look['gap']}px; border-collapse: collapse; table-layout: fixed;\">".implode('', $rows).'</table>';
            case 'image':
                $width = (int) round(self::COLUMN * $attrs['width'] / 100);

                return "<p style=\"margin: 0 0 {$look['gap']}px; text-align: {$align};\"><img src=\"cid:".self::cid($attrs['file'])."\" width=\"{$width}\" alt=\"\" style=\"display: inline-block; width: 100%; max-width: {$width}px; height: auto; border: 0; border-radius: 10px; vertical-align: top;\"></p>";
            default:
                return "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin: 8px 0 24px;\"><tr><td height=\"1\" style=\"height: 1px; font-size: 0; line-height: 0; background-color: {$look['line']};\">&nbsp;</td></tr></table>";
        }
    }

    /** @param list<array<string, mixed>> $nodes @param array<string, mixed> $look */
    private function inline(array $nodes, array $look): string
    {
        return implode('', array_map(function (array $n) use ($look): string {
            if ($n['type'] === 'hardBreak') {
                return '<br>';
            }
            // Two spaces next to each other would be shown as one.
            $html = str_replace('  ', ' &nbsp;', e($this->value($n)));
            $link = null;
            foreach ($n['marks'] ?? [] as $mark) {
                $a = $mark['attrs'] ?? [];
                $html = match ($mark['type']) {
                    'bold' => "<strong>{$html}</strong>",
                    'italic' => "<em>{$html}</em>",
                    'underline' => "<u>{$html}</u>",
                    'strike' => "<s>{$html}</s>",
                    'textStyle' => '<span style="'.e(implode(' ', array_filter([
                        isset($a['fontFamily']) ? 'font-family: '.config("emails.fonts.{$a['fontFamily']}").';' : null,
                        isset($a['fontSize']) ? "font-size: {$a['fontSize']}px;" : null,
                        isset($a['color']) ? "color: {$a['color']};" : null,
                        isset($a['backgroundColor']) ? "background-color: {$a['backgroundColor']};" : null,
                    ]))).'">'.$html.'</span>',
                    default => $html,
                };
                $link = $mark['type'] === 'link' ? $a['href'] : $link;
            }

            return $link === null ? $html : '<a href="'.e($link)."\" target=\"_blank\" rel=\"noopener\" style=\"color: {$look['link']}; text-decoration: underline;\">{$html}</a>";
        }, $nodes));
    }

    /** @param array<string, mixed> $n a text or a placeholder */
    private function value(array $n): string
    {
        return EmailBuilder::fill($n['type'] === 'field' ? '{'.$n['attrs']['word'].'}' : $n['text'], $this->values);
    }

    /** @param list<array<string, mixed>> $nodes */
    private function plain(array $nodes, string $indent): string
    {
        $text = '';
        foreach ($nodes as $i => $n) {
            $content = $n['content'] ?? [];
            $text .= match ($n['type']) {
                'paragraph', 'heading' => $indent.implode('', array_map(fn (array $x) => $x['type'] === 'hardBreak' ? "\n{$indent}" : $this->value($x), $content)).($indent === '' ? "\n\n" : "\n"),
                'bulletList', 'orderedList' => implode('', array_map(fn (array $item, int $at) => $indent.($n['type'] === 'bulletList' ? '- ' : ($n['attrs']['start'] + $at).'. ').ltrim($this->plain($item['content'] ?? [], $indent.'  ')), $content, array_keys($content))).($indent === '' ? "\n" : ''),
                'table' => implode('', array_map(fn (array $row) => $indent.implode(' | ', array_map(fn (array $cell) => trim((string) preg_replace('/\s+/u', ' ', $this->plain($cell['content'] ?? [], ''))), $row['content']))."\n", $content))."\n",
                default => '',
            };
        }

        return $text;
    }
}
