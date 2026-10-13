/**
 * RFC 9457 `application/problem+json` documents over the closed 20-slug catalog
 * (03-lld §4.3; DESIGN II.2.4; RULES.md §5.5). The vocabulary (slug → status +
 * title) lives in @gateway/shared; this module turns a slug into the wire
 * document. The `type` URL is `https://docs.<domain>/errors/<slug>`; the domain
 * is unpinned (GD-04), so the base is a parameter with the design's placeholder
 * as default.
 */
import { PROBLEM_CATALOG, isProblemSlug, isUlid, type ProblemSlug } from '@gateway/shared';

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';
export const REQUEST_ID_HEADER = 'X-Request-Id';
/** Placeholder until GD-04 pins the domain; the slug after `/errors/` is the contract. */
export const DEFAULT_PROBLEM_TYPE_BASE = 'https://docs.gateway.example/errors/';

export interface ProblemFieldError {
  readonly field: string;
  readonly message: string;
}

/** The wire document. Extensions (`required_scope`, `current_status`, …) are allowed. */
export interface Problem {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail?: string;
  readonly instance?: string;
  /** Bare ULID, echoed as `X-Request-Id` (registry decision, DESIGN IV.3). */
  readonly request_id: string;
  readonly errors?: readonly ProblemFieldError[];
  readonly [extension: string]: unknown;
}

export interface ProblemOptions {
  readonly requestId: string;
  readonly detail?: string;
  /** The request path. */
  readonly instance?: string;
  readonly errors?: readonly ProblemFieldError[];
  /** Extra members such as `required_scope` or `current_status`. */
  readonly extensions?: Readonly<Record<string, unknown>>;
  readonly typeBase?: string;
}

const RESERVED = new Set(['type', 'title', 'status', 'detail', 'instance', 'request_id', 'errors']);

/** Builds a problem document for `slug`. Throws on an unknown slug or a bad request id. */
export function problem(slug: ProblemSlug, options: ProblemOptions): Problem {
  if (!isProblemSlug(slug)) throw new TypeError(`unknown problem slug: ${JSON.stringify(slug)}`);
  if (!isUlid(options.requestId)) {
    throw new TypeError(
      `request_id must be a canonical ULID: ${JSON.stringify(options.requestId)}`,
    );
  }
  const entry = PROBLEM_CATALOG[slug];
  const base = options.typeBase ?? DEFAULT_PROBLEM_TYPE_BASE;
  if (!base.startsWith('https://') || !base.endsWith('/errors/')) {
    throw new TypeError(`typeBase must look like https://<host>/errors/: ${JSON.stringify(base)}`);
  }
  const doc: Record<string, unknown> = {
    type: `${base}${slug}`,
    title: entry.title,
    status: entry.status,
  };
  if (options.detail !== undefined) doc['detail'] = options.detail;
  if (options.instance !== undefined) doc['instance'] = options.instance;
  doc['request_id'] = options.requestId;
  if (options.errors !== undefined) doc['errors'] = options.errors;
  for (const [k, v] of Object.entries(options.extensions ?? {})) {
    if (RESERVED.has(k)) throw new TypeError(`extension may not shadow the RFC 9457 member "${k}"`);
    doc[k] = v;
  }
  return doc as Problem;
}

/** Reads the slug back out of a problem `type` URL; `undefined` if it is not one of ours. */
export function problemSlugFromType(type: string): ProblemSlug | undefined {
  const idx = type.lastIndexOf('/errors/');
  if (idx < 0 || !type.startsWith('https://')) return undefined;
  const slug = type.slice(idx + '/errors/'.length);
  return isProblemSlug(slug) ? slug : undefined;
}
