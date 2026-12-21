<?php

namespace App\Http\Middleware;

use App\Support\IdCipher;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use stdClass;
use Symfony\Component\HttpFoundation\Response;

/**
 * Keeps record ids out of URLs and API traffic (see IdCipher).
 *
 * In: an id token in the URL path, the query or the body becomes the plain id again before routing,
 * validation and model binding see it. A plain number in the URL path is refused (404), so ids can't
 * be guessed one by one.
 * Out: every id in a JSON response — keys "id", "…Id", "…_id", and lists under "…Ids" / "…_ids" — is
 * sent as a token. Next to a person's id the student number people see ("SS-0028") is added: "code"
 * beside an "id" in an object with an "email", and "userCode" / "studentCode" beside "userId" / "studentId".
 */
class EncryptIds
{
    /** Response maps whose keys are record ids (the frontend looks them up by an id it was sent). */
    private const ID_KEYED_MAPS = ['subjectLevels'];

    public function handle(Request $request, Closure $next): Response
    {
        if (! IdCipher::enabled()) {
            return $next($request);
        }

        $this->decodeRequest($request);

        $response = $next($request);

        if ($response instanceof JsonResponse) {
            $response->setData($this->encode($response->getData()));
        }

        return $response;
    }

    private function decodeRequest(Request $request): void
    {
        $route = $request->route();
        if (is_object($route) && method_exists($route, 'parameters')) {
            foreach ($route->parameters() as $name => $value) {
                if (! is_string($value)) {
                    continue;
                }
                abort_if(ctype_digit($value), 404, 'Not found.');
                $id = IdCipher::decode($value);
                if ($id !== null) {
                    $route->setParameter($name, (string) $id);
                }
            }
        }

        // "Read as this student" carries the student's id in a header (see ViewAsStudent).
        $viewAs = (string) $request->headers->get(ViewAsStudent::HEADER, '');
        if ($viewAs !== '') {
            abort_if(ctype_digit($viewAs), 404, 'Not found.');
            if (($id = IdCipher::decode($viewAs)) !== null) {
                $request->headers->set(ViewAsStudent::HEADER, (string) $id);
            }
        }

        // The same bags Laravel's TransformsRequest cleans.
        $request->query->replace($this->decode($request->query->all()));
        if ($request->isJson()) {
            $request->json()->replace($this->decode($request->json()->all()));
        } elseif ($request->request !== $request->query) {
            $request->request->replace($this->decode($request->request->all()));
        }
    }

    /**
     * @param  array<array-key, mixed>  $values
     * @return array<array-key, mixed>
     */
    private function decode(array $values): array
    {
        $out = [];
        foreach ($values as $key => $value) {
            // A map keyed by ids (e.g. subjectLevels { <subject token>: "weak" }) gets its plain ids back as keys.
            if (is_string($key) && ($keyId = IdCipher::decode($key)) !== null) {
                $key = $keyId;
            }
            if (is_array($value)) {
                $value = $this->decode($value);
            } elseif (is_string($value) && ($id = IdCipher::decode($value)) !== null) {
                $value = $id;
            }
            $out[$key] = $value;
        }

        return $out;
    }

    /** @param  string|null  $parentKey  the key this value sits under ("student", "user" …) */
    private function encode(mixed $data, ?string $parentKey = null): mixed
    {
        if (is_array($data)) {
            return array_map(fn ($v) => $this->encode($v, $parentKey), $data);
        }
        if (! $data instanceof stdClass) {
            return $data;
        }

        foreach (get_object_vars($data) as $key => $value) {
            $key = (string) $key;
            if (self::isIdKey($key) && ($id = self::asId($value)) !== null) {
                $data->{$key} = IdCipher::encode($id);
                $this->addCode($data, $key, $id, $parentKey);
            } elseif (self::isIdListKey($key) && is_array($value)) {
                $data->{$key} = array_map(fn ($v) => ($id = self::asId($v)) !== null ? IdCipher::encode($id) : $v, $value);
            } elseif (in_array($key, self::ID_KEYED_MAPS, true) && $value instanceof stdClass) {
                $data->{$key} = $this->encodeKeys($this->encode($value, $key));
            } else {
                $data->{$key} = $this->encode($value, $key);
            }
        }

        return $data;
    }

    /** The same map with each id key ("12") as a token. */
    private function encodeKeys(stdClass $map): stdClass
    {
        $out = new stdClass;
        foreach (get_object_vars($map) as $key => $value) {
            $id = self::asId((string) $key);
            $out->{$id !== null ? IdCipher::encode($id) : (string) $key} = $value;
        }

        return $out;
    }

    /** The student number beside a person's id, unless the response already has one. */
    private function addCode(stdClass $data, string $key, int $id, ?string $parentKey): void
    {
        $codeKey = match (true) {
            $key === 'id' && (property_exists($data, 'email') || in_array($parentKey, ['student', 'user', 'students', 'users'], true)) => 'code',
            $key === 'userId' => 'userCode',
            $key === 'studentId' => 'studentCode',
            default => null,
        };
        if ($codeKey !== null && ! property_exists($data, $codeKey)) {
            $data->{$codeKey} = IdCipher::studentCode($id);
        }
    }

    private static function isIdKey(string $key): bool
    {
        return $key === 'id' || str_ends_with($key, '_id') || (strlen($key) > 2 && str_ends_with($key, 'Id'));
    }

    private static function isIdListKey(string $key): bool
    {
        return str_ends_with($key, '_ids') || (strlen($key) > 3 && str_ends_with($key, 'Ids'));
    }

    /** A record id: a positive whole number, or a string of digits. Anything else (uuids, "pay_…") stays as it is. */
    private static function asId(mixed $value): ?int
    {
        if (is_int($value)) {
            return $value > 0 ? $value : null;
        }
        if (is_string($value) && $value !== '' && strlen($value) <= 18 && ctype_digit($value) && $value[0] !== '0') {
            return (int) $value;
        }

        return null;
    }
}
