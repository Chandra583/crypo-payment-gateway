/**
 * A small SQL scanner for the DDL in this package and the SQL blocks of the
 * frozen design (04-lld). It is not a SQL parser: it splits statements, strips
 * comments, collapses whitespace and breaks a CREATE TABLE into its items —
 * exactly what the convention rules (rules.ts) and the design-fidelity spec
 * need, and it fails loudly on input it does not understand.
 */

export interface Statement {
  /** Comments removed, whitespace collapsed outside literals and dollar bodies. */
  readonly text: string;
  /** 1-based line of the statement's first token in the source. */
  readonly line: number;
}

/**
 * Postgres's lexer rules, so the scanner never disagrees with the server about
 * where a quoted body starts (the P1.T5 round-2 verifier smuggled SQL through
 * `ident$q$`, an identifier to Postgres, and through a `$é$` tag):
 * a dollar tag may use letters beyond ASCII, and `$` continues an identifier.
 */
const DOLLAR_TAG = /^\$([A-Za-z_\u0080-\uffff][A-Za-z0-9_\u0080-\uffff]*)?\$/u;
const IDENT_CHAR = /[A-Za-z0-9_$\u0080-\uffff]$/u;

/** Splits `sql` into statements at top-level semicolons. */
export function splitStatements(sql: string): Statement[] {
  const out: Statement[] = [];
  let buf = '';
  let line = 1;
  let startLine = 0;
  let i = 0;
  const pushSpace = (): void => {
    if (buf.length > 0 && !buf.endsWith(' ')) buf += ' ';
  };
  const emit = (): void => {
    const text = buf.trim();
    if (text.length > 0) out.push({ text, line: startLine });
    buf = '';
    startLine = 0;
  };
  const mark = (): void => {
    if (startLine === 0) startLine = line;
  };
  while (i < sql.length) {
    const ch = sql[i] as string;
    const next = sql[i + 1];
    if (ch === '\n') {
      line += 1;
      pushSpace();
      i += 1;
    } else if (ch === ' ' || ch === '\t' || ch === '\r') {
      pushSpace();
      i += 1;
    } else if (ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i += 1;
      pushSpace();
    } else if (ch === '/' && next === '*') {
      let depth = 1;
      i += 2;
      while (i < sql.length && depth > 0) {
        if (sql[i] === '\n') line += 1;
        if (sql[i] === '/' && sql[i + 1] === '*') {
          depth += 1;
          i += 2;
        } else if (sql[i] === '*' && sql[i + 1] === '/') {
          depth -= 1;
          i += 2;
        } else i += 1;
      }
      if (depth > 0) throw new SyntaxError(`unterminated block comment (line ${line})`);
      pushSpace();
    } else if (ch === "'" || ch === '"') {
      mark();
      if (ch === "'" && /[eE]$/.test(buf) && !/[A-Za-z0-9_][eE]$/.test(buf)) {
        throw new SyntaxError(`E'' escape-string literals are not supported (line ${line})`);
      }
      let j = i + 1;
      for (;;) {
        if (j >= sql.length) throw new SyntaxError(`unterminated ${ch} literal (line ${line})`);
        if (sql[j] === ch) {
          if (sql[j + 1] === ch) j += 2;
          else break;
        } else {
          if (sql[j] === '\n') line += 1;
          j += 1;
        }
      }
      buf += sql.slice(i, j + 1);
      i = j + 1;
    } else if (ch === '$' && !IDENT_CHAR.test(buf) && DOLLAR_TAG.test(sql.slice(i))) {
      mark();
      const tag = (DOLLAR_TAG.exec(sql.slice(i)) as RegExpExecArray)[0];
      const end = sql.indexOf(tag, i + tag.length);
      if (end < 0) throw new SyntaxError(`unterminated dollar-quoted body ${tag} (line ${line})`);
      const body = sql.slice(i + tag.length, end);
      line += body.split('\n').length - 1;
      // Bodies are code too: collapse their whitespace so formatting never matters.
      buf += `${tag}${collapse(stripLineComments(body))}${tag}`;
      i = end + tag.length;
    } else if (ch === ';') {
      emit();
      i += 1;
    } else {
      mark();
      buf += ch;
      i += 1;
    }
  }
  emit();
  return out;
}

/** Drops `--` comments outside single-quoted literals (a dollar body is code). */
function stripLineComments(body: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i] as string;
    if (inString) {
      out += ch;
      if (ch === "'") inString = false;
    } else if (ch === "'") {
      out += ch;
      inString = true;
    } else if (ch === '-' && body[i + 1] === '-') {
      while (i < body.length && body[i] !== '\n') i += 1;
      out += '\n';
    } else out += ch;
  }
  return out;
}

function collapse(text: string): string {
  return ` ${text.replace(/\s+/g, ' ').trim()} `;
}

/** Splits at top-level commas (outside parentheses and literals). */
export function splitTopLevel(text: string, separator = ','): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  let quote: string | undefined;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote !== undefined) {
      if (ch === quote) quote = undefined;
      continue;
    }
    if (ch === "'" || ch === '"') quote = ch;
    else if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    else if (ch === separator && depth === 0) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (depth !== 0 || quote !== undefined)
    throw new SyntaxError(`unbalanced input: ${text.slice(0, 80)}`);
  parts.push(text.slice(start).trim());
  return parts.filter((p) => p.length > 0);
}

/** Index of the parenthesis closing the one opening at `open`. */
function closingParen(text: string, open: number): number {
  let depth = 0;
  let quote: string | undefined;
  for (let i = open; i < text.length; i += 1) {
    const ch = text[i];
    if (quote !== undefined) {
      if (ch === quote) quote = undefined;
      continue;
    }
    if (ch === "'" || ch === '"') quote = ch;
    else if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  throw new SyntaxError(`unbalanced parentheses: ${text.slice(0, 80)}`);
}

export interface Column {
  readonly name: string;
  /** Normalised type, e.g. `NUMERIC(78,0)`, `TEXT[]`, `TIMESTAMPTZ`. */
  readonly type: string;
  /** Everything after the type: constraints, default, references. */
  readonly rest: string;
  /** The item text as written (normalised whitespace). */
  readonly text: string;
}

export interface CreateTable {
  readonly name: string;
  readonly columns: readonly Column[];
  /** Table-level constraints (CONSTRAINT/UNIQUE/PRIMARY KEY/CHECK/FOREIGN KEY). */
  readonly constraints: readonly string[];
  /** Every item in order, columns and constraints alike. */
  readonly items: readonly string[];
  /** Partition key column when `PARTITION BY RANGE (col)`, else undefined. */
  readonly partitionBy: string | undefined;
}

const CONSTRAINT_START = /^(CONSTRAINT|UNIQUE|PRIMARY KEY|CHECK|FOREIGN KEY|EXCLUDE)\b/i;
const TYPE_END =
  /\s(PRIMARY|NOT|NULL|DEFAULT|CHECK|REFERENCES|UNIQUE|CONSTRAINT|GENERATED|COLLATE)\b/i;

export function parseCreateTable(statement: string): CreateTable | undefined {
  const head = /^CREATE TABLE (?:IF NOT EXISTS )?([a-z_][a-z0-9_]*) \(/i.exec(statement);
  if (head === null) return undefined;
  const open = head[0].length - 1;
  const close = closingParen(statement, open);
  const tail = statement.slice(close + 1).trim();
  let partitionBy: string | undefined;
  if (tail.length > 0) {
    const part = /^PARTITION BY RANGE \(([a-z_][a-z0-9_]*)\)$/i.exec(tail);
    if (part === null) throw new SyntaxError(`unsupported CREATE TABLE tail: ${tail}`);
    partitionBy = part[1];
  }
  const items = splitTopLevel(statement.slice(open + 1, close));
  const columns: Column[] = [];
  const constraints: string[] = [];
  for (const item of items) {
    if (CONSTRAINT_START.test(item)) {
      constraints.push(item);
      continue;
    }
    const m = /^([a-z_][a-z0-9_]*) (.*)$/i.exec(item);
    if (m === null) throw new SyntaxError(`cannot parse column: ${item}`);
    const def = m[2] as string;
    const end = TYPE_END.exec(` ${def}`);
    // `end` indexes ` ${def}`, so its leading space is def[end.index - 1].
    const typeText = (end === null ? def : def.slice(0, end.index - 1)).trim();
    const rest = end === null ? '' : def.slice(end.index).trim();
    columns.push({ name: m[1] as string, type: normaliseType(typeText), rest, text: item });
  }
  return { name: head[1] as string, columns, constraints, items, partitionBy };
}

export function normaliseType(type: string): string {
  return type
    .replace(/\s+/g, ' ')
    .replace(/\s*\(\s*/g, '(')
    .replace(/\s*,\s*/g, ',')
    .replace(/\s*\)/g, ')')
    .toUpperCase();
}
