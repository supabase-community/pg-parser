import { describe, expect, it } from 'vitest';
import { PgParser } from './pg-parser.js';

describe.each([15, 16, 17])('synchronous methods (v%i)', (version) => {
  it('throw before the parser is ready', () => {
    const pgParser = new PgParser({ version }) as PgParser;

    expect(() => pgParser.parseSync('SELECT 1')).toThrow(
      'parseSync() called before the parser was ready',
    );
    expect(() => pgParser.scanSync('SELECT 1')).toThrow(
      'scanSync() called before the parser was ready',
    );
    expect(() => pgParser.deparseSync({ version: 170004, stmts: [] })).toThrow(
      'deparseSync() called before the parser was ready',
    );
  });

  it('return the same results as the async methods once ready', async () => {
    const pgParser = new PgParser({ version }) as PgParser;
    await pgParser.ready;

    const sql = 'SELECT id, name FROM users WHERE id = 1';

    const parsed = pgParser.parseSync(sql);
    expect(parsed).toEqual(await pgParser.parse(sql));
    expect(pgParser.scanSync(sql)).toEqual(await pgParser.scan(sql));

    const tree = parsed.tree!;
    expect(pgParser.deparseSync(tree)).toEqual(await pgParser.deparse(tree));
    expect(pgParser.deparseSync(tree).sql).toBe(sql);
  });

  it('return errors in the result instead of throwing', async () => {
    const pgParser = new PgParser({ version }) as PgParser;
    await pgParser.ready;

    const parsed = pgParser.parseSync('SELECT FROM WHERE');
    expect(parsed.tree).toBeUndefined();
    expect(parsed.error?.message).toBe('syntax error at or near "WHERE"');
    expect(parsed.error?.position).toBe(12);

    const scanned = pgParser.scanSync("SELECT 'unterminated");
    expect(scanned.tokens).toBeUndefined();
    expect(scanned.error?.message).toMatch(/^unterminated quoted string/);
  });

  it('do not grow the heap across repeated calls', async () => {
    const pgParser = new PgParser({ version }) as PgParser;
    await pgParser.ready;

    for (let i = 0; i < 100; i++) {
      pgParser.parseSync('SELECT 1');
    }
    const heapSize = await pgParser.getHeapSize();
    for (let i = 0; i < 1000; i++) {
      const { tree } = pgParser.parseSync('SELECT 1');
      pgParser.deparseSync(tree!);
      pgParser.scanSync('SELECT 1');
    }
    expect(await pgParser.getHeapSize()).toBe(heapSize);
  });
});
