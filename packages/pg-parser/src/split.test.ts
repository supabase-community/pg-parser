import { describe, expect, it } from 'vitest';
import { PgParser } from './pg-parser.js';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function statementTexts(
  sql: string,
  statements: { location: number; length: number }[],
) {
  const bytes = textEncoder.encode(sql);
  return statements.map(({ location, length }) =>
    textDecoder.decode(bytes.slice(location, location + length)),
  );
}

describe.each([15, 16, 17])('split (v%i)', (version) => {
  const pgParser = new PgParser({ version }) as PgParser;

  it('splits statements with the parser by default', async () => {
    const sql = 'select 1;  -- note\n select 2';
    const { statements, error } = await pgParser.split(sql);

    expect(error).toBeUndefined();
    expect(statements).toEqual([
      { location: 0, length: 8 },
      { location: 9, length: 19 },
    ]);
    expect(statementTexts(sql, statements!)).toEqual([
      'select 1',
      '  -- note\n select 2',
    ]);
  });

  it('matches the statement spans from parse()', async () => {
    const sql = "select 'é'; insert into t values (1);\nselect 3;";
    const { statements } = await pgParser.split(sql);
    const { tree } = await pgParser.parse(sql);

    expect(statements).toEqual(
      tree!.stmts!.map((stmt) => ({
        location: stmt.stmt_location ?? 0,
        length: stmt.stmt_len,
      })),
    );
  });

  it('returns a parse error for SQL that does not parse', async () => {
    const { statements, error } = await pgParser.split(
      'select 1; selec 2; select 3;',
    );

    expect(statements).toBeUndefined();
    expect(error?.message).toBe('syntax error at or near "selec"');
    expect(error?.type).toBe('syntax');
    expect(error?.position).toBe(10);
  });

  it('splits SQL that does not parse in scanner mode', async () => {
    const sql = 'select 1; select from where; select 3;';
    const { statements, error } = await pgParser.split(sql, {
      mode: 'scanner',
    });

    expect(error).toBeUndefined();
    expect(statementTexts(sql, statements!)).toEqual([
      'select 1',
      ' select from where',
      ' select 3',
    ]);
  });

  it('returns no statements for empty input', async () => {
    expect(await pgParser.split('')).toEqual({
      statements: [],
      error: undefined,
    });
    expect(await pgParser.split('', { mode: 'scanner' })).toEqual({
      statements: [],
      error: undefined,
    });
  });

  it('returns a scanner error for an unterminated literal', async () => {
    const { statements, error } = await pgParser.split("select 'oops", {
      mode: 'scanner',
    });

    expect(statements).toBeUndefined();
    expect(error?.message).toMatch(/^unterminated quoted string/);
  });

  it('does not grow the heap across repeated calls', async () => {
    await pgParser.split('select 1; select 2;');
    const heapSize = await pgParser.getHeapSize();
    for (let i = 0; i < 1000; i++) {
      await pgParser.split('select 1; select 2;');
      await pgParser.split('select 1; selec 2;');
      await pgParser.split('select 1; select 2;', { mode: 'scanner' });
    }
    expect(await pgParser.getHeapSize()).toBe(heapSize);
  });
});

describe('split (v17)', () => {
  it('keeps a BEGIN ATOMIC body in one statement with the parser', async () => {
    const pgParser = new PgParser({ version: 17 });
    const sql =
      'create function f() returns int language sql begin atomic select 1; select 2; end; select 3;';

    const { statements } = await pgParser.split(sql);
    expect(statementTexts(sql, statements!)).toEqual([
      'create function f() returns int language sql begin atomic select 1; select 2; end',
      ' select 3',
    ]);

    const scanned = await pgParser.split(sql, { mode: 'scanner' });
    expect(scanned.statements).toHaveLength(4);
  });
});
