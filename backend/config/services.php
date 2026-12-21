<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    // Online payments for test packages. Leave the keys empty to keep the manual flow
    // (student requests a package, the super admin approves it after receiving payment).
    'razorpay' => [
        'api_url' => env('RAZORPAY_API_URL', 'https://api.razorpay.com/v1'),
        'key_id' => env('RAZORPAY_KEY_ID'),
        'key_secret' => env('RAZORPAY_KEY_SECRET'),
        'webhook_secret' => env('RAZORPAY_WEBHOOK_SECRET'),
        'sync_cron' => env('RAZORPAY_SYNC_CRON', '*/5 * * * *'),
        'pending_expiry_minutes' => (int) env('RAZORPAY_PENDING_EXPIRY_MINUTES', 15),
        // Where the student goes after paying (App\Support\PaymentUrls). Website pages:
        'return_url' => env('PAYMENT_RETURN_URL', rtrim((string) env('FRONTEND_URL', explode(',', (string) env('FRONTEND_URLS', 'http://localhost:3000'))[0]), '/').'/thank-you'),
        'cancel_url' => env('PAYMENT_CANCEL_URL', rtrim((string) env('FRONTEND_URL', explode(',', (string) env('FRONTEND_URLS', 'http://localhost:3000'))[0]), '/').'/cart'),
        // This API's /payments/razorpay/callback. Empty: Razorpay's window hands the result to the page.
        'callback_url' => env('RAZORPAY_CALLBACK_URL'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
