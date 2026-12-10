<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A kind of question: "Multiple choice – single correct" or "Multiple choice – multiple correct".
 * min_correct / max_correct: how many of the question's options may be correct. marking_scheme: how an answer
 * is marked (see AnswerMarker); for multiple correct the super admin picks it on Settings → Question Types.
 */
class QuestionType extends Model
{
    public const SINGLE = 'single_correct';

    public const MULTIPLE = 'multiple_correct';

    /** Right = full marks, wrong = minus the course's negative marks (single correct). */
    public const SCHEME_STANDARD = 'standard';

    /** JEE Advanced style: all right = full; some right and none wrong = +1 per right option; any wrong = minus. */
    public const SCHEME_PARTIAL = 'partial';

    /** Exactly the right options = full marks; anything else = minus. */
    public const SCHEME_ALL_OR_NOTHING = 'all_or_nothing';

    /** Exactly the right options = full marks; anything else = 0. */
    public const SCHEME_ALL_OR_NOTHING_NO_NEGATIVE = 'all_or_nothing_no_negative';

    /** The schemes a multiple-correct type may use. */
    public const MULTIPLE_SCHEMES = [self::SCHEME_PARTIAL, self::SCHEME_ALL_OR_NOTHING, self::SCHEME_ALL_OR_NOTHING_NO_NEGATIVE];

    protected $fillable = ['key', 'name', 'short_name', 'description', 'min_correct', 'max_correct', 'marking_scheme', 'is_active', 'sort_order'];

    /** @var array<string, self>|null One lookup per request (types change rarely). */
    private static ?array $byKey = null;

    /** @var array<int, self>|null */
    private static ?array $byId = null;

    protected function casts(): array
    {
        return ['min_correct' => 'integer', 'max_correct' => 'integer', 'is_active' => 'boolean', 'sort_order' => 'integer'];
    }

    protected static function booted(): void
    {
        static::saved(fn () => self::forgetCache());
        static::deleted(fn () => self::forgetCache());
    }

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class);
    }

    public function isMultiple(): bool
    {
        return $this->max_correct > 1;
    }

    /** @return Collection<int, self> */
    public static function ordered(): Collection
    {
        return self::query()->orderBy('sort_order')->orderBy('id')->get();
    }

    public static function findByKey(?string $key): ?self
    {
        self::warmCache();

        return $key === null ? null : (self::$byKey[$key] ?? null);
    }

    public static function findById(int $id): ?self
    {
        self::warmCache();

        return self::$byId[$id] ?? null;
    }

    public static function idFor(string $key): int
    {
        return (int) self::findByKey($key)?->id;
    }

    /** The single-correct type (also stands in when a question's type is unknown). */
    public static function single(): self
    {
        return self::findByKey(self::SINGLE)
            ?? new self(['key' => self::SINGLE, 'name' => 'Multiple choice – single correct', 'short_name' => 'Single correct', 'min_correct' => 1, 'max_correct' => 1, 'marking_scheme' => self::SCHEME_STANDARD]);
    }

    public static function forgetCache(): void
    {
        self::$byKey = null;
        self::$byId = null;
    }

    private static function warmCache(): void
    {
        if (self::$byKey === null || self::$byId === null) {
            $all = self::ordered();
            self::$byKey = $all->keyBy('key')->all();
            self::$byId = $all->keyBy('id')->all();
        }
    }

    /** @return array<string, mixed> The API shape (admin and question editor). */
    public function toApi(?int $questions = null): array
    {
        return [
            'value' => $this->key,
            'name' => $this->name,
            'shortName' => $this->short_name,
            'description' => $this->description,
            'minCorrect' => $this->min_correct,
            'maxCorrect' => $this->max_correct,
            'multiple' => $this->isMultiple(),
            'markingScheme' => $this->marking_scheme,
            'active' => $this->is_active,
        ] + ($questions === null ? [] : ['questions' => $questions]);
    }
}
