<?php

namespace App\Support;

/**
 * Turns a record id (28) into a 22-character URL-safe token ("q3Zb…") and back, with AES-256.
 *
 * One 16-byte block — the id (8 bytes) and a fixed 8-byte check — is encrypted with AES-256 under a
 * key derived from ID_CIPHER_KEY (or APP_KEY). The same id always gives the same token, so links stay
 * stable; without the key a token can't be read or guessed, and a changed or made-up token fails the
 * check on the way back. Decrypt one by hand with `php artisan id:decode <token>`.
 */
final class IdCipher
{
    /** A route parameter that is a record id: a token (or, with ENCRYPT_IDS off, the plain number). */
    public const ROUTE_PATTERN = '[A-Za-z0-9_-]{22}|[0-9]+';

    private const CHECK = "SSid\0\0\0\0";

    private static ?string $key = null;

    public static function encode(int $id): string
    {
        $block = openssl_encrypt(pack('J', $id).self::CHECK, 'aes-256-ecb', self::key(), OPENSSL_RAW_DATA | OPENSSL_ZERO_PADDING);

        return rtrim(strtr(base64_encode((string) $block), '+/', '-_'), '=');
    }

    /** The id inside a token, or null when it isn't one of ours. */
    public static function decode(string $token): ?int
    {
        if (strlen($token) !== 22 || ! preg_match('/^[A-Za-z0-9_-]{22}$/', $token)) {
            return null;
        }
        $raw = base64_decode(strtr($token, '-_', '+/').'==', true);
        if ($raw === false || strlen($raw) !== 16) {
            return null;
        }
        $plain = openssl_decrypt($raw, 'aes-256-ecb', self::key(), OPENSSL_RAW_DATA | OPENSSL_ZERO_PADDING);
        if ($plain === false || substr($plain, 8) !== self::CHECK) {
            return null;
        }
        $id = unpack('J', substr($plain, 0, 8))[1];

        return $id > 0 ? $id : null;
    }

    /** Whether ids are encrypted in API requests and responses (config app.encrypt_ids). */
    public static function enabled(): bool
    {
        return (bool) config('app.encrypt_ids', true);
    }

    /** "SS-0028" — the student number people see. */
    public static function studentCode(int $id): string
    {
        return 'SS-'.str_pad((string) $id, 4, '0', STR_PAD_LEFT);
    }

    /** Forget the cached key (after the config changes, e.g. in tests). */
    public static function flush(): void
    {
        self::$key = null;
    }

    private static function key(): string
    {
        if (self::$key === null) {
            $secret = (string) (config('app.id_cipher_key') ?: config('app.key'));
            if (str_starts_with($secret, 'base64:')) {
                $secret = (string) base64_decode(substr($secret, 7));
            }
            self::$key = hash('sha256', 'id-cipher|'.$secret, true);
        }

        return self::$key;
    }
}
