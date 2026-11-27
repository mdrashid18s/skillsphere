<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        // Named limiters have independent counters (unnamed throttles on one route share a key).
        RateLimiter::for('auth', fn (Request $r) => Limit::perMinute(10)->by('auth|'.$r->ip()));
        RateLimiter::for('otp-resend', fn (Request $r) => Limit::perMinute(3)->by('otp|'.strtolower((string) $r->input('email')).'|'.$r->ip()));
        RateLimiter::for('attempt-start', fn (Request $r) => Limit::perMinute(10)->by('start|'.$r->user()?->id));
        RateLimiter::for('track', fn (Request $r) => Limit::perMinute(120)->by('track|'.$r->ip()));
        RateLimiter::for('contact', fn (Request $r) => [Limit::perMinute(3)->by('contact|'.$r->ip()), Limit::perDay(20)->by('contact-day|'.$r->ip())]);
        RateLimiter::for('autosave', fn (Request $r) => Limit::perMinute(240)->by('save|'.$r->user()?->id));
    }
}
