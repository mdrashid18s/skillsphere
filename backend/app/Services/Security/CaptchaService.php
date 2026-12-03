<?php

namespace App\Services\Security;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Self-hosted image captcha (no third-party keys): a short code drawn as an SVG picture.
 *
 * Letters are drawn as distorted strokes from our own outline set (no text in the SVG, no font
 * needed), each one moved, scaled, rotated and slanted, with every point jittered so the same
 * letter never draws the same path twice. Only a hash of the code is kept, in the cache, and it
 * can be checked once.
 */
class CaptchaService
{
    public const LENGTH = 5;

    public const TTL_MINUTES = 15;

    private const WIDTH = 200;

    private const HEIGHT = 64;

    /** Letters that can't be mixed up with each other (no I/1/L, O/0/Q, S/5, B/8, G/6). */
    private const GLYPHS = [
        'A' => 'M0 30 L10 0 L20 30 M4 19 L16 19',
        'C' => 'M19 5 Q15 0 10 0 Q0 0 0 15 Q0 30 10 30 Q15 30 19 25',
        'D' => 'M1 0 L1 30 L8 30 Q20 30 20 15 Q20 0 8 0 L1 0',
        'E' => 'M19 0 L1 0 L1 30 L19 30 M1 15 L14 15',
        'F' => 'M19 0 L1 0 L1 30 M1 15 L14 15',
        'H' => 'M1 0 L1 30 M19 0 L19 30 M1 15 L19 15',
        'J' => 'M19 0 L19 21 Q19 30 10 30 Q2 30 1 22',
        'K' => 'M1 0 L1 30 M19 0 L1 18 M7 13 L19 30',
        'M' => 'M0 30 L1 0 L10 18 L19 0 L20 30',
        'N' => 'M1 30 L1 0 L19 30 L19 0',
        'P' => 'M1 30 L1 0 L11 0 Q19 0 19 8 Q19 16 11 16 L1 16',
        'R' => 'M1 30 L1 0 L11 0 Q19 0 19 8 Q19 16 11 16 L1 16 M10 16 L19 30',
        'T' => 'M0 0 L20 0 M10 0 L10 30',
        'U' => 'M1 0 L1 20 Q1 30 10 30 Q19 30 19 20 L19 0',
        'V' => 'M0 0 L10 30 L20 0',
        'W' => 'M0 0 L5 30 L10 12 L15 30 L20 0',
        'X' => 'M0 0 L20 30 M20 0 L0 30',
        'Y' => 'M0 0 L10 15 L20 0 M10 15 L10 30',
        'Z' => 'M0 0 L20 0 L0 30 L20 30',
        '2' => 'M1 7 Q2 0 10 0 Q19 0 19 8 Q19 14 10 20 L0 30 L20 30',
        '3' => 'M1 4 Q4 0 10 0 Q18 0 18 7 Q18 14 9 14 Q19 14 19 22 Q19 30 10 30 Q3 30 0 26',
        '4' => 'M14 30 L14 0 L0 21 L20 21',
        '7' => 'M0 0 L20 0 L7 30',
        '9' => 'M18 10 Q18 18 10 18 Q2 18 2 9 Q2 0 10 0 Q18 0 18 10 L16 22 Q14 30 7 30 Q3 30 1 27',
    ];

    /** Lower-case letters whose shape differs from their capital (so case is always readable; no q/g, they look like 9). */
    private const LOWER_GLYPHS = [
        'a' => 'M18 12 L18 30 M18 21 Q18 12 10 12 Q2 12 2 21 Q2 30 10 30 Q18 30 18 21',
        'b' => 'M2 0 L2 30 M2 21 Q2 12 10 12 Q18 12 18 21 Q18 30 10 30 Q2 30 2 21',
        'd' => 'M18 0 L18 30 M18 21 Q18 12 10 12 Q2 12 2 21 Q2 30 10 30 Q18 30 18 21',
        'e' => 'M2 21 L18 21 Q18 12 10 12 Q2 12 2 21 Q2 30 10 30 Q15 30 18 27',
        'f' => 'M16 2 Q14 0 11 0 Q6 0 6 6 L6 30 M1 12 L14 12',
        'h' => 'M2 0 L2 30 M2 20 Q4 12 10 12 Q18 12 18 20 L18 30',
        'n' => 'M2 12 L2 30 M2 20 Q4 12 10 12 Q18 12 18 20 L18 30',
        'r' => 'M3 12 L3 30 M3 20 Q5 12 12 12 Q16 12 18 14',
        't' => 'M8 2 L8 26 Q8 30 13 30 Q16 30 18 28 M2 12 L16 12',
    ];

    /** Site theme: navy and royal blues. */
    private const INKS = ['#1C2541', '#2A3A8C', '#3E55C8', '#5468D4'];

    /**
     * A new captcha. `code` is for tests only; the API returns the token and the image.
     *
     * @return array{token: string, image: string, code: string}
     */
    public function issue(): array
    {
        $code = $this->code();

        $token = Str::random(40);
        Cache::put($this->key($token), hash('sha256', $code), now()->addMinutes(self::TTL_MINUTES));

        return [
            'token' => $token,
            'image' => 'data:image/svg+xml;base64,'.base64_encode($this->draw($code)),
            'code' => $code,
        ];
    }

    /** Checks an answer (case-sensitive, spaces ignored). Each token works once, right or wrong. */
    public function verify(?string $token, ?string $answer): bool
    {
        if (! is_string($token) || $token === '' || ! is_string($answer)) {
            return false;
        }
        $hash = Cache::pull($this->key($token));
        $clean = (string) preg_replace('/\s+/', '', $answer);

        return is_string($hash) && $clean !== '' && hash_equals($hash, hash('sha256', $clean));
    }

    /** A mixed code: at least one capital, one small letter and one number, in random order. */
    private function code(): string
    {
        $glyphs = $this->glyphs();
        $capitals = array_values(array_filter(array_map('strval', array_keys($glyphs)), fn (string $c) => ctype_upper($c)));
        $smalls = array_map('strval', array_keys(self::LOWER_GLYPHS));
        $numbers = array_values(array_filter(array_map('strval', array_keys($glyphs)), fn (string $c) => ctype_digit($c)));
        $all = array_merge($capitals, $smalls, $numbers);

        $pick = fn (array $set): string => $set[random_int(0, count($set) - 1)];
        $chars = [$pick($capitals), $pick($smalls), $pick($numbers)];
        while (count($chars) < self::LENGTH) {
            $chars[] = $pick($all);
        }
        for ($i = count($chars) - 1; $i > 0; $i--) {
            $j = random_int(0, $i);
            [$chars[$i], $chars[$j]] = [$chars[$j], $chars[$i]];
        }

        return implode('', $chars);
    }

    /** @return array<string, string> */
    private function glyphs(): array
    {
        return self::GLYPHS + self::LOWER_GLYPHS;
    }

    private function key(string $token): string
    {
        return 'captcha:'.hash('sha256', $token);
    }

    private function draw(string $code): string
    {
        $w = self::WIDTH;
        $h = self::HEIGHT;
        $parts = [];

        // Background speckles and two faint curves behind the letters.
        for ($i = 0; $i < 34; $i++) {
            $parts[] = sprintf('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="%.2f"/>', $this->rand(0, $w), $this->rand(0, $h), $this->rand(0.8, 2.2), $this->ink(), $this->rand(0.15, 0.4));
        }
        for ($i = 0; $i < 2; $i++) {
            $parts[] = sprintf('<path d="%s" fill="none" stroke="%s" stroke-width="%.1f" opacity="0.28" stroke-linecap="round"/>', $this->wave(), $this->ink(), $this->rand(1.2, 2));
        }

        // Letters, each with its own placement, written to the SVG in a shuffled order.
        $letters = [];
        $slot = ($w - 24) / self::LENGTH;
        foreach (str_split($code) as $i => $char) {
            $scale = $this->rand(0.95, 1.12);
            $angle = deg2rad($this->rand(-20, 20));
            $skew = tan(deg2rad($this->rand(-12, 12)));
            $ox = 12 + $i * $slot + $slot / 2 + $this->rand(-3, 3);
            $oy = $h / 2 + $this->rand(-4, 4);
            $map = function (float $x, float $y) use ($scale, $angle, $skew, $ox, $oy): string {
                // Centre the 20x30 outline, slant, scale, rotate, place, then jitter the point.
                $x = ($x - 10) + ($y - 15) * $skew;
                $y -= 15;
                $x *= $scale;
                $y *= $scale;
                $rx = $x * cos($angle) - $y * sin($angle);
                $ry = $x * sin($angle) + $y * cos($angle);

                return sprintf('%.1f %.1f', $ox + $rx + $this->rand(-1.1, 1.1), $oy + $ry + $this->rand(-1.1, 1.1));
            };
            $path = $this->transform($this->glyphs()[$char], $map);
            $letters[] = sprintf('<path d="%s" fill="none" stroke="%s" stroke-width="%.1f" stroke-linecap="round" stroke-linejoin="round"/>', $path, $this->ink(true), $this->rand(3, 3.6));
        }
        shuffle($letters);
        array_push($parts, ...$letters);

        // One thin line across the letters.
        $parts[] = sprintf('<path d="%s" fill="none" stroke="%s" stroke-width="1.6" opacity="0.6" stroke-linecap="round"/>', $this->wave(), $this->ink(true));

        return sprintf(
            '<svg xmlns="http://www.w3.org/2000/svg" width="%1$d" height="%2$d" viewBox="0 0 %1$d %2$d"><rect width="%1$d" height="%2$d" fill="#F4F6FC"/>%3$s</svg>',
            $w,
            $h,
            implode('', $parts),
        );
    }

    /** Rewrites an outline's coordinates (M/L take one point, Q two) through $map. */
    private function transform(string $outline, callable $map): string
    {
        $tokens = preg_split('/\s+/', trim($outline)) ?: [];
        $out = [];
        for ($i = 0; $i < count($tokens);) {
            $cmd = $tokens[$i][0];
            $nums = [(float) substr($tokens[$i], 1), (float) $tokens[$i + 1]];
            $i += 2;
            if ($cmd === 'Q') {
                $nums[] = (float) $tokens[$i];
                $nums[] = (float) $tokens[$i + 1];
                $i += 2;
                $out[] = 'Q'.$map($nums[0], $nums[1]).' '.$map($nums[2], $nums[3]);
            } else {
                $out[] = $cmd.$map($nums[0], $nums[1]);
            }
        }

        return implode(' ', $out);
    }

    private function wave(): string
    {
        $y = fn () => $this->rand(10, self::HEIGHT - 10);

        return sprintf('M-5 %.1f C%.1f %.1f %.1f %.1f %d %.1f', $y(), $this->rand(40, 80), $y(), $this->rand(120, 160), $y(), self::WIDTH + 5, $y());
    }

    private function ink(bool $dark = false): string
    {
        $inks = $dark ? array_slice(self::INKS, 0, 3) : self::INKS;

        return $inks[random_int(0, count($inks) - 1)];
    }

    private function rand(float $min, float $max): float
    {
        return $min + (random_int(0, 10000) / 10000) * ($max - $min);
    }
}
