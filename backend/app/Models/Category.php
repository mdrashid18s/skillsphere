<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Category extends Model
{
    public const CLASS_WISE = 'class';

    public const ENTRANCE = 'entrance';

    protected $fillable = ['slug', 'name'];

    public static function idFor(string $slug): int
    {
        return (int) static::query()->where('slug', $slug)->value('id');
    }
}
