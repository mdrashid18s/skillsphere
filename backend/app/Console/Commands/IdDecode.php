<?php

namespace App\Console\Commands;

use App\Support\IdCipher;
use Illuminate\Console\Command;

/** The record id inside an id token from a URL or an API reply (see IdCipher). */
class IdDecode extends Command
{
    protected $signature = 'id:decode {token* : One or more id tokens}';

    protected $description = 'Decrypt id tokens back to record ids';

    public function handle(): int
    {
        $ok = true;
        foreach ((array) $this->argument('token') as $token) {
            $id = IdCipher::decode((string) $token);
            if ($id === null) {
                $this->error("{$token}: not a valid id token (made with another key, or changed).");
                $ok = false;

                continue;
            }
            $this->line("{$token} → {$id}");
        }

        return $ok ? self::SUCCESS : self::FAILURE;
    }
}
