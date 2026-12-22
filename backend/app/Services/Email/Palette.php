<?php

namespace App\Services\Email;

/**
 * Everything an email needs from its one colour, so any colour can be chosen and the text stays readable.
 * Mirrored in frontend/lib/email-colors.ts: the editor shows the same colours. Change both.
 */
final class Palette
{
    private const WHITE = '#FFFFFF';

    private const INK = '#18202F';

    /** The card of the dark design. */
    private const NIGHT = '#151E33';

    /**
     * base: big areas and buttons, with text in `on`. glow: the square of the icon on the base. tint: pale
     * backgrounds. text: words in this colour on white or on the tint. night, nightOn: the same on the dark design.
     *
     * @return array{base: string, on: string, glow: string, tint: string, text: string, night: string, nightOn: string}
     */
    public static function of(string $hex): array
    {
        $base = preg_match('/^#[0-9A-F]{6}$/iD', $hex) ? strtoupper($hex) : '#1C2541';
        $tint = self::mix($base, self::WHITE, 0.92);
        $night = self::until($base, 0.02, fn (string $c) => self::contrast($c, self::NIGHT) >= 2.6);

        return [
            'base' => $base,
            'on' => self::on($base),
            'glow' => self::mix($base, self::on($base), 0.18),
            'tint' => $tint,
            'text' => self::until($base, -0.02, fn (string $c) => self::contrast($c, $tint) >= 4.5),
            'night' => $night,
            'nightOn' => self::on($night),
        ];
    }

    /** White, or dark on a light colour. */
    private static function on(string $hex): string
    {
        return self::contrast(self::WHITE, $hex) >= 3 ? self::WHITE : self::INK;
    }

    /** Lighter or darker in small steps until it is good enough. */
    private static function until(string $hex, float $step, callable $good): string
    {
        [$h, $s, $l] = self::toHsl($hex);
        $color = $hex;
        while (! $good($color) && $l > 0 && $l < 1) {
            $l = max(0, min(1, $l + $step));
            $color = self::fromHsl($h, $s, $l);
        }

        return $color;
    }

    private static function contrast(string $a, string $b): float
    {
        $light = function (string $hex): float {
            [$r, $g, $b] = array_map(fn (float $v) => $v <= 0.04045 ? $v / 12.92 : (($v + 0.055) / 1.055) ** 2.4, self::rgb($hex));

            return 0.2126 * $r + 0.7152 * $g + 0.0722 * $b;
        };
        [$x, $y] = [$light($a) + 0.05, $light($b) + 0.05];

        return max($x, $y) / min($x, $y);
    }

    private static function mix(string $a, string $b, float $part): string
    {
        return self::hex(array_map(fn (float $x, float $y) => $x + ($y - $x) * $part, self::rgb($a), self::rgb($b)));
    }

    /** @return list<float> 0 to 1 */
    private static function rgb(string $hex): array
    {
        return array_map(fn (string $part) => hexdec($part) / 255, str_split(substr($hex, 1), 2));
    }

    /** @param list<float> $rgb */
    private static function hex(array $rgb): string
    {
        return '#'.strtoupper(implode('', array_map(fn (float $v) => str_pad(dechex((int) round($v * 255)), 2, '0', STR_PAD_LEFT), $rgb)));
    }

    /** @return array{float, float, float} */
    private static function toHsl(string $hex): array
    {
        [$r, $g, $b] = self::rgb($hex);
        $max = max($r, $g, $b);
        $min = min($r, $g, $b);
        $d = $max - $min;
        $l = ($max + $min) / 2;
        if ($d == 0) {
            return [0, 0, $l];
        }
        $h = match ($max) {
            $r => fmod(($g - $b) / $d + 6, 6),
            $g => ($b - $r) / $d + 2,
            default => ($r - $g) / $d + 4,
        };

        return [$h / 6, $d / (1 - abs(2 * $l - 1)), $l];
    }

    private static function fromHsl(float $h, float $s, float $l): string
    {
        $part = function (int $n) use ($h, $s, $l): float {
            $k = fmod($n + $h * 12, 12);

            return $l - $s * min($l, 1 - $l) * max(-1, min($k - 3, 9 - $k, 1));
        };

        return self::hex([$part(0), $part(8), $part(4)]);
    }
}
