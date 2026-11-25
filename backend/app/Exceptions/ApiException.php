<?php

namespace App\Exceptions;

use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Domain error rendered as {"message", "code", "errors"} (see apis/README.md → Errors).
 * `code` is a stable machine-readable identifier the frontend can branch on.
 */
class ApiException extends HttpException
{
    /** @param array<string, string[]> $errors */
    public function __construct(int $status, string $message, public readonly string $errorCode, public readonly array $errors = [])
    {
        parent::__construct($status, $message);
    }
}
