import type { MainModule as MainModule15 } from '../../wasm/15/pg-parser.js';
import type { MainModule as MainModule16 } from '../../wasm/16/pg-parser.js';
import type { MainModule as MainModule17 } from '../../wasm/17/pg-parser.js';

import type { Node15, ParseResult15 } from './15.js';
import type { Node16, ParseResult16 } from './16.js';
import type { Node17, ParseResult17 } from './17.js';

import type { SUPPORTED_VERSIONS } from '../constants.js';
import type { DeparseError, ScanError } from '../errors.js';
import type { ParseError } from '../errors.js';

export type SupportedVersion = (typeof SUPPORTED_VERSIONS)[number];

type ModuleVersionMap = {
  15: MainModule15;
  16: MainModule16;
  17: MainModule17;
};

type ParseResultVersionMap = {
  15: ParseResult15;
  16: ParseResult16;
  17: ParseResult17;
};

type NodeVersionMap = {
  15: Node15;
  16: Node16;
  17: Node17;
};

export type MainModule<Version extends SupportedVersion> =
  ModuleVersionMap[Version];
export type PgParserModule<T extends SupportedVersion> = (
  options?: unknown
) => Promise<MainModule<T>>;

export type ParseResult<T extends SupportedVersion = SupportedVersion> =
  ParseResultVersionMap[T];

export type Node<Version extends SupportedVersion = SupportedVersion> =
  NodeVersionMap[Version];

export type WrappedParseSuccess<Version extends SupportedVersion> = {
  tree: ParseResult<Version>;
  error: undefined;
};

export type WrappedParseError = {
  tree: undefined;
  error: ParseError;
};

export type WrappedParseResult<Version extends SupportedVersion> =
  | WrappedParseSuccess<Version>
  | WrappedParseError;

export type WrappedDeparseSuccess = {
  sql: string;
  error: undefined;
};

export type WrappedDeparseError = {
  sql: undefined;
  error: DeparseError;
};

export type WrappedDeparseResult = WrappedDeparseSuccess | WrappedDeparseError;

export type KeywordKind =
  | 'none'
  | 'unreserved'
  | 'col_name'
  | 'type_func_name'
  | 'reserved';

export interface ScanToken {
  /** Token kind — raw PG token name (e.g. 'SELECT', 'IDENT', 'ASCII_40', 'NOT_EQUALS') */
  kind: string;
  /** The actual text of the token from the SQL input */
  text: string;
  /** Start byte offset in the input (0-based, inclusive) */
  start: number;
  /** End byte offset in the input (exclusive) */
  end: number;
  /** Keyword classification */
  keywordKind: KeywordKind;
}

export type WrappedScanSuccess = {
  tokens: ScanToken[];
  error: undefined;
};

export type WrappedScanError = {
  tokens: undefined;
  error: ScanError;
};

export type WrappedScanResult = WrappedScanSuccess | WrappedScanError;

export interface SplitStatement {
  /** Start byte offset of the statement in the input (0-based, inclusive) */
  location: number;
  /** Length of the statement in bytes, without the terminating semicolon */
  length: number;
}

export type SplitMode = 'parser' | 'scanner';

export type SplitOptions = {
  /**
   * `'parser'` (default) uses the full Postgres grammar, so a `;` inside a
   * `BEGIN ATOMIC` body or a multi-action rule is not a boundary. It fails
   * when the SQL does not parse.
   *
   * `'scanner'` only tokenizes, so it also splits SQL that does not parse.
   * It treats every `;` outside parentheses as a boundary and skips a
   * statement that contains no keyword.
   */
  mode?: SplitMode;
};

export type WrappedSplitSuccess = {
  statements: SplitStatement[];
  error: undefined;
};

export type WrappedSplitError = {
  statements: undefined;
  error: ParseError;
};

export type WrappedSplitResult = WrappedSplitSuccess | WrappedSplitError;
