/**
 * A 1-based line and column in a SQL string. `column` counts UTF-16 code
 * units, the same unit as JavaScript string indices.
 */
export type LineColumn = {
  line: number;
  column: number;
};

/**
 * Converts UTF-8 byte offsets in a SQL string to JavaScript string indices.
 */
export type OffsetMapper = {
  /**
   * Returns the UTF-16 string index for a UTF-8 byte offset.
   *
   * An offset inside a multi-byte character maps to the start of that
   * character. Offsets past the end of the input map to `sql.length`.
   */
  toIndex(byteOffset: number): number;

  /**
   * Returns the 1-based line and column for a UTF-8 byte offset.
   */
  toLineColumn(byteOffset: number): LineColumn;
};

/**
 * Creates a mapper from the UTF-8 byte offsets that `parse()` and `scan()`
 * return (`stmt_location`, `stmt_len`, node `location`, token `start` and
 * `end`) to positions in the original JavaScript string.
 *
 * Build one mapper per SQL string and reuse it for every offset in it.
 *
 * @example
 * const sql = "select 'héllo', 42;";
 * const tokens = await unwrapScanResult(parser.scan(sql));
 * const token = tokens.find((t) => t.text === '42')!; // start: 17
 * const offsets = createOffsetMapper(sql);
 * sql.slice(offsets.toIndex(token.start), offsets.toIndex(token.end)); // '42'
 */
export function createOffsetMapper(sql: string): OffsetMapper {
  // indexByByte[b] is the string index of the character that contains byte b.
  const indexByByte: number[] = [];
  // Line starts as string indices, in ascending order.
  const lineStarts: number[] = [0];

  for (let index = 0; index < sql.length; ) {
    const codePoint = sql.codePointAt(index)!;
    const units = codePoint > 0xffff ? 2 : 1;

    for (let i = 0; i < utf8Length(codePoint); i++) {
      indexByByte.push(index);
    }

    index += units;

    if (codePoint === 0x0a) {
      lineStarts.push(index);
    }
  }

  const byteLength = indexByByte.length;

  function toIndex(byteOffset: number) {
    if (!Number.isInteger(byteOffset) || byteOffset < 0) {
      throw new RangeError(`invalid byte offset: ${byteOffset}`);
    }
    return byteOffset >= byteLength ? sql.length : indexByByte[byteOffset]!;
  }

  function toLineColumn(byteOffset: number): LineColumn {
    const index = toIndex(byteOffset);

    // Find the last line that starts at or before `index`.
    let low = 0;
    let high = lineStarts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (lineStarts[mid]! <= index) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }

    return { line: low + 1, column: index - lineStarts[low]! + 1 };
  }

  return { toIndex, toLineColumn };
}

/**
 * Number of bytes a code point takes in UTF-8. A lone surrogate is encoded
 * as U+FFFD (3 bytes), matching `TextEncoder`.
 */
function utf8Length(codePoint: number) {
  if (codePoint < 0x80) return 1;
  if (codePoint < 0x800) return 2;
  if (codePoint < 0x10000) return 3;
  return 4;
}
