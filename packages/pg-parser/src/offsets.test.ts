import { describe, expect, it } from 'vitest';
import { createOffsetMapper } from './offsets.js';
import { PgParser } from './pg-parser.js';
import {
  assertAndUnwrapNode,
  unwrapParseResult,
  unwrapScanResult,
} from './util.js';

describe('createOffsetMapper', () => {
  it('maps scan token byte offsets to string indices', async () => {
    const parser = new PgParser();
    const sql = "select 'héllo', 42;";
    const tokens = await unwrapScanResult(parser.scan(sql));
    const token = tokens.find((t) => t.text === '42')!;
    const offsets = createOffsetMapper(sql);

    expect(token.start).toBe(17);
    expect(offsets.toIndex(token.start)).toBe(16);
    expect(
      sql.slice(offsets.toIndex(token.start), offsets.toIndex(token.end)),
    ).toBe('42');
  });

  it('maps node locations and statement spans to string indices', async () => {
    const parser = new PgParser();
    const sql = "select '日本'; select '🐘', 42;";
    const tree = await unwrapParseResult(parser.parse(sql));
    const offsets = createOffsetMapper(sql);

    const first = tree.stmts![0]!;
    const second = tree.stmts![1]!;
    const start = offsets.toIndex(second.stmt_location ?? 0);
    expect(
      sql.slice(offsets.toIndex(0), offsets.toIndex(first.stmt_len!)),
    ).toBe("select '日本'");
    expect(sql.slice(start)).toBe(" select '🐘', 42;");

    const select = assertAndUnwrapNode(second.stmt!, 'SelectStmt');
    const target = assertAndUnwrapNode(select.targetList![1]!, 'ResTarget');
    expect(sql.slice(offsets.toIndex(target.location!))).toBe('42;');
  });

  it('counts characters outside the BMP as two code units', () => {
    const sql = '🐘x';
    const offsets = createOffsetMapper(sql);

    expect(offsets.toIndex(0)).toBe(0);
    expect(offsets.toIndex(4)).toBe(2);
    expect(sql.slice(offsets.toIndex(4))).toBe('x');
  });

  it('maps an offset inside a multi-byte character to its start', () => {
    const offsets = createOffsetMapper('aé');

    expect(offsets.toIndex(1)).toBe(1);
    expect(offsets.toIndex(2)).toBe(1);
  });

  it('maps offsets at or past the end to the string length', () => {
    const offsets = createOffsetMapper('é');

    expect(offsets.toIndex(2)).toBe(1);
    expect(offsets.toIndex(10)).toBe(1);
    expect(createOffsetMapper('').toIndex(0)).toBe(0);
  });

  it('rejects negative and fractional offsets', () => {
    const offsets = createOffsetMapper('select 1');

    expect(() => offsets.toIndex(-1)).toThrow(RangeError);
    expect(() => offsets.toIndex(1.5)).toThrow(RangeError);
  });

  it('returns 1-based lines and columns', () => {
    const sql = "select 1;\r\nselect 'é',\n  2;";
    const offsets = createOffsetMapper(sql);
    const byteOffset = (index: number) =>
      new TextEncoder().encode(sql.slice(0, index)).length;

    expect(offsets.toLineColumn(0)).toEqual({ line: 1, column: 1 });
    expect(offsets.toLineColumn(byteOffset(sql.indexOf('select', 1)))).toEqual({
      line: 2,
      column: 1,
    });
    expect(offsets.toLineColumn(byteOffset(sql.indexOf(',')))).toEqual({
      line: 2,
      column: 11,
    });
    expect(offsets.toLineColumn(byteOffset(sql.indexOf('2')))).toEqual({
      line: 3,
      column: 3,
    });
  });
});
