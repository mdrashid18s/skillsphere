<?php

namespace Database\Seeders;

use App\Models\Profile;
use App\Models\User;
use Illuminate\Database\Seeder;

/** Creates the platform super admin from ADMIN_EMAIL / ADMIN_PASSWORD. Skips if unset. */
class AdminUserSeeder extends Seeder
{
    public function run(): void
    {
        $email = env('ADMIN_EMAIL');
        $password = env('ADMIN_PASSWORD');
        if (! $email || ! $password) {
            $this->command?->warn('ADMIN_EMAIL / ADMIN_PASSWORD not set – skipping admin user.');

            return;
        }

        $user = User::query()->updateOrCreate(['email' => strtolower($email)], [
            'name' => env('ADMIN_NAME', 'Administrator'),
            'mobile' => env('ADMIN_MOBILE', '9000000000'),
            'password' => $password,
            'role' => User::ROLE_SUPER_ADMIN,
        ]);
        $user->forceFill(['email_verified_at' => $user->email_verified_at ?? now()])->save();
        Profile::query()->firstOrCreate(['user_id' => $user->id]);
    }
}
