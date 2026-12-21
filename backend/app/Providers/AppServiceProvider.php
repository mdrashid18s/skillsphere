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
        // Moving between the sites, twice per move: its own allowance, so it never uses up the sign-in one.
        RateLimiter::for('handoff', fn (Request $r) => Limit::perMinute(60)->by('handoff|'.($r->user()?->id ?? $r->ip())));
        RateLimiter::for('email-lookup', fn (Request $r) => Limit::perMinute(20)->by('lookup|'.$r->ip()));
        RateLimiter::for('otp-verify', fn (Request $r) => Limit::perMinute(10)->by('otp-verify|'.strtolower((string) $r->input('email')).'|'.$r->ip()));
        RateLimiter::for('otp-resend', fn (Request $r) => Limit::perMinute(3)->by('otp|'.strtolower((string) $r->input('email')).'|'.$r->ip()));
        RateLimiter::for('attempt-start', fn (Request $r) => Limit::perMinute(10)->by('start|'.$r->user()?->id));
        RateLimiter::for('export', fn (Request $r) => Limit::perMinute(10)->by('export|'.$r->user()?->id));
        RateLimiter::for('track', fn (Request $r) => Limit::perMinute(120)->by('track|'.$r->ip()));
        RateLimiter::for('contact', fn (Request $r) => [Limit::perMinute(5)->by('contact|'.$r->ip()), Limit::perDay(20)->by('contact-day|'.$r->ip())]);
        RateLimiter::for('autosave', fn (Request $r) => Limit::perMinute(240)->by('save|'.$r->user()?->id));
    }
}
