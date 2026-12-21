<?php

namespace App\Console\Commands;

use App\Support\IdCipher;
use Illuminate\Console\Command;

/** The id token for a record id, e.g. to build a link to /dashboard/students/<token> by hand. */
class IdEncode extends Command
{
    protected $signature = 'id:encode {id* : One or more record ids}';

    protected $description = 'Encrypt record ids into the id tokens used in URLs';

    public function handle(): int
    {
        foreach ((array) $this->argument('id') as $id) {
            if (! ctype_digit((string) $id) || (int) $id < 1) {
                $this->error("{$id}: an id is a positive whole number.");

                return self::FAILURE;
            }
            $this->line("{$id} → ".IdCipher::encode((int) $id));
        }

        return self::SUCCESS;
    }
}
