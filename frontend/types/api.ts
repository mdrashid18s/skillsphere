/** Envelope returned by every Laravel API endpoint (see apis/README.md). */
export interface ApiSuccess<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorBody {
  message: string;
  /** Laravel validation errors: field -> messages */
  errors?: Record<string, string[]>;
  code?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly errors: Record<string, string[]>;
  readonly code?: string;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = "ApiError";
    this.status = status;
    this.errors = body.errors ?? {};
    this.code = body.code;
  }

  /** First validation message for a field, if any. */
  field(name: string): string | undefined {
    return this.errors[name]?.[0];
  }
}

export interface Paginated<T> {
  items: T[];
  page: number;
  perPage: number;
  total: number;
}
