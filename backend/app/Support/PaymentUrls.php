<?php

namespace App\Support;

/**
 * Where a student is sent around a Razorpay payment, all from the .env (config/services.php → razorpay):
 *
 * - return:   the website page after a successful payment (PAYMENT_RETURN_URL, e.g. …/thank-you);
 * - cancel:   the website page after a failed or abandoned payment (PAYMENT_CANCEL_URL, e.g. …/cart);
 * - callback: this API's address Razorpay posts the result to (RAZORPAY_CALLBACK_URL). Empty = Razorpay's
 *             own window hands the result to the page (the recommended way for a website); set = the
 *             student is redirected through it instead (useful in app web views).
 *
 * The website runs on more than one address (main, Classes and Entrance sites, see SUBDOMAIN_SETUP.md):
 * a payment started on one of them comes back to the same one, when it is an allowed address (CORS).
 */
final class PaymentUrls
{
    /**
     * The three addresses for a payment started by the current request.
     *
     * @return array{return: string, cancel: string, callback: string|null}
     */
    public static function forCurrentRequest(): array
    {
        $origin = self::allowedOrigin(request()->headers->get('Origin'));
        $callback = trim((string) config('services.razorpay.callback_url'));

        return [
            'return' => self::onOrigin((string) config('services.razorpay.return_url'), $origin),
            'cancel' => self::onOrigin((string) config('services.razorpay.cancel_url'), $origin),
            'callback' => $callback !== '' ? $callback : null,
        ];
    }

    /**
     * The url with a query added (`?a=1`, or `&a=1` when it already has one); empty values are left out.
     *
     * @param  array<string, string|int|null>  $query
     */
    public static function withQuery(string $url, array $query): string
    {
        $query = array_filter($query, fn ($v) => $v !== null && $v !== '');
        if ($query === []) {
            return $url;
        }

        return $url.(str_contains($url, '?') ? '&' : '?').http_build_query($query);
    }

    /** The browser's Origin when it is one of the website's addresses (config/cors.php), else null. */
    private static function allowedOrigin(?string $origin): ?string
    {
        $origin = rtrim((string) $origin, '/');
        $allowed = array_map(fn ($o) => rtrim((string) $o, '/'), (array) config('cors.allowed_origins', []));

        return $origin !== '' && in_array($origin, $allowed, true) ? $origin : null;
    }

    /** The same page on another of the website's addresses ("http://localhost:3000/thank-you" → "http://class…:3000/thank-you"). */
    private static function onOrigin(string $url, ?string $origin): string
    {
        if ($origin === null) {
            return $url;
        }
        $parts = parse_url($url);
        $path = ($parts['path'] ?? '/').(isset($parts['query']) ? '?'.$parts['query'] : '');

        return $origin.$path;
    }
}
