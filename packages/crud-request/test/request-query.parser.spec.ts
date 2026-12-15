import { RequestQueryException } from '../src/exceptions/request-query.exception';
import { ParamsOptions, ParsedRequestParams } from '../src/interfaces';
import { RequestQueryBuilder } from '../src/request-query.builder';
import { RequestQueryParser } from '../src/request-query.parser';
import { QueryFilter, QueryJoin, QuerySort } from '../src/types';

describe('#request-query', () => {
  describe('RequestQueryParser', () => {
    let qp: RequestQueryParser;

    beforeEach(() => {
      qp = RequestQueryParser.create();
    });

    describe('#parseQury', () => {
      it('should return instance of RequestQueryParse', () => {
        expect((qp as any).parseQuery()).toBeInstanceOf(RequestQueryParser);
        expect((qp as any).parseQuery({})).toBeInstanceOf(RequestQueryParser);
      });

      describe('#parse fields', () => {
        it('should set empty array, 1', () => {
          const query = { select: '' };
          const expected = [];
          const test = qp.parseQuery(query);
          expect(test.fields).toMatchObject(expected);
        });
        it('should set empty array, 2', () => {
          const query = { foo: '' };
          const expected = [];
          const test = qp.parseQuery(query);
          expect(test.fields).toMatchObject(expected);
        });
        it('should set array, 1', () => {
          const query = { select: 'foo' };
          const expected = ['foo'];
          const test = qp.parseQuery(query);
          expect(test.fields).toMatchObject(expected);
        });
        it('should set array, 2', () => {
          const query = { select: 'foo,bar' };
          const expected = ['foo', 'bar'];
          const test = qp.parseQuery(query);
          expect(test.fields).toMatchObject(expected);
        });
      });

      describe('#parse filter', () => {
        it('should set empty array, 1', () => {
          const query = { filter: '' };
          const expected = [];
          const test = qp.parseQuery(query);
          expect(test.filter).toMatchObject(expected);
        });
        it('should set empty array, 2', () => {
          const query = { foo: '' };
          const expected = [];
          const test = qp.parseQuery(query);
          expect(test.filter).toMatchObject(expected);
        });
        it('should throw an error, 1', () => {
          const query = { filter: 'foo||invalid||bar' };
          expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
        });
        it('should throw an error, 2', () => {
          const query = { filter: 'foo||eq' };
          expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
        });
        it('should set array, 1', () => {
          const query = { filter: 'foo||eq||bar' };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'eq', value: 'bar' },
          ];
          const test = qp.parseQuery(query);
          expect(test.filter[0]).toMatchObject(expected[0]);
        });
        it('should set array, 2', () => {
          const query = { filter: ['foo||eq||bar', 'baz||ne||boo'] };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'eq', value: 'bar' },
            { field: 'baz', operator: 'ne', value: 'boo' },
          ];
          const test = qp.parseQuery(query);
          expect(test.filter[0]).toMatchObject(expected[0]);
          expect(test.filter[1]).toMatchObject(expected[1]);
        });
        it('should set array, 3', () => {
          const query = { filter: ['foo||in||1,2'] };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'in', value: [1, 2] },
          ];
          const test = qp.parseQuery(query);
          expect(test.filter[0]).toMatchObject(expected[0]);
        });
        it('should set array, 4', () => {
          const query = { filter: ['foo||isnull'] };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'isnull', value: '' },
          ];
          const test = qp.parseQuery(query);
          expect(test.filter[0]).toMatchObject(expected[0]);
        });
        it('should set array, 5', () => {
          const query = { filter: ['foo||eq||{"foo":true}'] };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'eq', value: '{"foo":true}' },
          ];
          const test = qp.parseQuery(query);
          expect(test.filter[0]).toMatchObject(expected[0]);
        });
        it('should set array, 6', () => {
          const query = { filter: ['foo||eq||1'] };
          const expected: QueryFilter[] = [{ field: 'foo', operator: 'eq', value: 1 }];
          const test = qp.parseQuery(query);
          expect(test.filter[0]).toMatchObject(expected[0]);
        });
        it('should set date, 7', () => {
          const now = new Date();
          const query = { filter: [`foo||eq||${now.toJSON()}`] };
          const expected: QueryFilter[] = [{ field: 'foo', operator: 'eq', value: now }];
          const test = qp.parseQuery(query);
          expect(test.filter[0]).toMatchObject(expected[0]);
        });
        it('should set false, 8', () => {
          const query = { filter: [`foo||eq||false`] };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'eq', value: false },
          ];
          const test = qp.parseQuery(query);
          expect(test.filter[0]).toMatchObject(expected[0]);
        });
        it('should set true, 9', () => {
          const query = { filter: [`foo||eq||true`] };
          const expected: QueryFilter[] = [{ field: 'foo', operator: 'eq', value: true }];
          const test = qp.parseQuery(query);
          expect(test.filter[0]).toMatchObject(expected[0]);
        });
        it('should set number, 10', () => {
          const query = { filter: [`foo||eq||12345`] };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'eq', value: 12345 },
          ];
          const test = qp.parseQuery(query);
          expect(test.filter[0]).toMatchObject(expected[0]);
        });
        it('should set string, 11', () => {
          const query = { filter: ['foo||eq||4202140192612927005304000000236630'] };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'eq', value: '4202140192612927005304000000236630' },
          ];
          const test = qp.parseQuery(query);
          expect(test.filter[0]).toMatchObject(expected[0]);
        });

        it('should allow a custom operator with array', () => {
          const query = { filter: ['foo||custom||12345,6789'] };
          const expected = [{ field: 'foo', operator: 'custom', value: [12345, 6789] }];

          const test = qp.parseQuery(query, {
            custom: { isArray: true },
          });
          expect(test.filter[0]).toMatchObject(expected[0]);
        });

        it('should allow a custom operator without array', () => {
          const query = { filter: ['foo||custom||12345'] };
          const expected = [{ field: 'foo', operator: 'custom', value: 12345 }];

          const test = qp.parseQuery(query, {
            custom: { isArray: false },
          });
          expect(test.filter[0]).toMatchObject(expected[0]);
        });
      });

      describe('#parse or', () => {
        it('should set empty array, 1', () => {
          const query = { or: '' };
          const expected = [];
          const test = qp.parseQuery(query);
          expect(test.or).toMatchObject(expected);
        });
        it('should set empty array, 2', () => {
          const query = { foo: '' };
          const expected = [];
          const test = qp.parseQuery(query);
          expect(test.or).toMatchObject(expected);
        });
        it('should throw an error, 1', () => {
          const query = { or: 'foo||invalid||bar' };
          expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
        });
        it('should throw an error, 2', () => {
          const query = { or: 'foo||eq' };
          expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
        });
        it('should set array, 1', () => {
          const query = { or: 'foo||eq||bar' };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'eq', value: 'bar' },
          ];
          const test = qp.parseQuery(query);
          expect(test.or[0]).toMatchObject(expected[0]);
        });
        it('should set array, 2', () => {
          const query = { or: ['foo||eq||bar', 'baz||ne||boo'] };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'eq', value: 'bar' },
            { field: 'baz', operator: 'ne', value: 'boo' },
          ];
          const test = qp.parseQuery(query);
          expect(test.or[0]).toMatchObject(expected[0]);
          expect(test.or[1]).toMatchObject(expected[1]);
        });
        it('should set array, 3', () => {
          const query = { or: ['foo||in||1,2'] };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'in', value: [1, 2] },
          ];
          const test = qp.parseQuery(query);
          expect(test.or[0]).toMatchObject(expected[0]);
        });
        it('should set array, 4', () => {
          const query = { or: ['foo||isnull'] };
          const expected: QueryFilter[] = [
            { field: 'foo', operator: 'isnull', value: '' },
          ];
          const test = qp.parseQuery(query);
          expect(test.or[0]).toMatchObject(expected[0]);
        });
      });

      describe('#parse join', () => {
        it('should set empty array, 1', () => {
          const query = { join: '' };
          const expected = [];
          const test = qp.parseQuery(query);
          expect(test.join).toMatchObject(expected);
        });
        it('should set empty array, 2', () => {
          const query = { foo: '' };
          const expected = [];
          const test = qp.parseQuery(query);
          expect(test.join).toMatchObject(expected);
        });
        it('should set array, 1', () => {
          const query = { join: 'foo' };
          const expected: QueryJoin[] = [{ field: 'foo' }];
          const test = qp.parseQuery(query);
          expect(test.join[0]).toMatchObject(expected[0]);
        });
        it('should set array, 2', () => {
          const query = { join: ['foo', 'bar||baz,boo'] };
          const expected: QueryJoin[] = [
            { field: 'foo' },
            { field: 'bar', select: ['baz', 'boo'] },
          ];
          const test = qp.parseQuery(query);
          expect(test.join[0]).toMatchObject(expected[0]);
          expect(test.join[1]).toMatchObject(expected[1]);
        });
        it('should set array, 3', () => {
          const query = {
            join: [
              'foo',
              'bar||baz,boo',
              'bar||baz,boo||on[0]=name||eq||jhon,on[1]=foo||isnull',
            ],
          };
          const expected: QueryJoin[] = [
            { field: 'foo' },
            { field: 'bar', select: ['baz', 'boo'] },
            {
              field: 'bar',
              select: ['baz', 'boo'],
              on: [
                { field: 'name', operator: 'eq', value: 'jhon' },
                { field: 'foo', operator: 'isnull', value: '' },
              ],
            },
          ];
          const test = qp.parseQuery(query);

          expect(test.join[0]).toMatchObject(expected[0]);
          expect(test.join[1]).toMatchObject(expected[1]);
          expect(test.join[2]).toMatchObject(expected[2]);
        });
        it.each(['foo||bar||baz', 'foo||bar||on=a||eq||1', 'foo||bar||on[a]=b||eq||1'])(
          'should throw when the conditions of "%s" are not a list',
          (join) => {
            expect(qp.parseQuery.bind(qp, { join })).toThrowError(
              'Invalid join on. Array of conditions expected',
            );
          },
        );
      });

      describe('#parse limit, offset and page bounds', () => {
        it.each(['limit', 'offset', 'page'])('should throw on a negative %s', (name) => {
          expect(qp.parseQuery.bind(qp, { [name]: '-1' })).toThrowError(
            `Invalid ${name}. Non-negative integer expected`,
          );
        });
        it.each(['limit', 'offset', 'page'])(
          'should throw on a %s that is not an integer',
          (name) => {
            expect(qp.parseQuery.bind(qp, { [name]: '1.5' })).toThrowError(
              RequestQueryException,
            );
          },
        );
        it.each(['limit', 'offset', 'page'])('should accept zero as %s', (name) => {
          expect(qp.parseQuery({ [name]: '0' })[name]).toBe(0);
        });
        it('should keep accepting a negative cache and includeDeleted', () => {
          const test = qp.parseQuery({ cache: '-1', include_deleted: '-1' });
          expect(test.cache).toBe(-1);
          expect(test.includeDeleted).toBe(-1);
        });
      });

      describe('#parse join conditions with several values', () => {
        const parseOn = (join: string) => qp.parseQuery({ join }).join[0].on;

        it('should keep both values of between', () => {
          expect(parseOn('foo||bar||on[0]=baz||between||1,5')).toEqual([
            { field: 'baz', operator: 'between', value: [1, 5] },
          ]);
        });
        it('should keep both dates of between', () => {
          const on = parseOn('foo||bar||on[0]=date||$between||2023-01-01,2023-12-31');
          expect(on).toHaveLength(1);
          expect(on[0].value).toEqual([new Date('2023-01-01'), new Date('2023-12-31')]);
        });
        it('should keep all values of in, followed by another condition', () => {
          expect(parseOn('foo||bar||on[0]=id||in||1,2,3,on[1]=baz||isnull')).toEqual([
            { field: 'id', operator: 'in', value: [1, 2, 3] },
            { field: 'baz', operator: 'isnull', value: '' },
          ]);
        });
        it('should keep all values of in, preceded by another condition', () => {
          expect(
            parseOn('foo||bar||on[0]=baz||eq||jhon,on[1]=id||$notin||a,b,c'),
          ).toEqual([
            { field: 'baz', operator: 'eq', value: 'jhon' },
            { field: 'id', operator: '$notin', value: ['a', 'b', 'c'] },
          ]);
        });
        it('should keep several conditions with several values each', () => {
          expect(
            parseOn('foo||bar||on[0]=id||in||1,2,on[1]=age||between||18,30'),
          ).toEqual([
            { field: 'id', operator: 'in', value: [1, 2] },
            { field: 'age', operator: 'between', value: [18, 30] },
          ]);
        });
        it('should keep a value containing "on" that is not a new condition', () => {
          expect(parseOn('foo||bar||on[0]=state||in||on,off,only')).toEqual([
            { field: 'state', operator: 'in', value: ['on', 'off', 'only'] },
          ]);
        });
        it('should still accept conditions without an index', () => {
          expect(parseOn('foo||bar||on[]=id||in||1,2,on[]=baz||isnull')).toEqual([
            { field: 'id', operator: 'in', value: [1, 2] },
            { field: 'baz', operator: 'isnull', value: '' },
          ]);
        });
        it('should use the configured delimStr', () => {
          const options = RequestQueryBuilder.getOptions();
          const delimStr = options.delimStr;
          RequestQueryBuilder.setOptions({ delimStr: '.' });
          try {
            const on = RequestQueryParser.create().parseQuery({
              join: 'foo||bar||on[0]=id||in||1.2.3.on[1]=baz||isnull',
            }).join[0].on;
            expect(on).toEqual([
              { field: 'id', operator: 'in', value: [1, 2, 3] },
              { field: 'baz', operator: 'isnull', value: '' },
            ]);
          } finally {
            RequestQueryBuilder.setOptions({ delimStr });
          }
        });
        it('should parse what the builder generates', () => {
          const on: QueryFilter[] = [
            { field: 'id', operator: 'in', value: [1, 2, 3] },
            { field: 'age', operator: 'between', value: [18, 30] },
            { field: 'baz', operator: 'notnull' },
          ];
          const qb = RequestQueryBuilder.create().setJoin({
            field: 'foo',
            select: ['bar'],
            on,
          });
          expect(parseOn(qb.queryObject.join[0])).toEqual([
            on[0],
            on[1],
            { ...on[2], value: '' },
          ]);
        });
      });

      describe('#parse join conditions without fields', () => {
        const parseJoin = (join: string) => qp.parseQuery({ join }).join[0];

        it('should read a single condition placed right after the relation', () => {
          expect(parseJoin('foo||on[0]=id||eq||1')).toEqual({
            field: 'foo',
            select: undefined,
            on: [{ field: 'id', operator: 'eq', value: 1 }],
          });
        });
        it('should read all the conditions placed right after the relation', () => {
          expect(parseJoin('foo||on[0]=id||in||1,2,on[1]=bar||isnull')).toEqual({
            field: 'foo',
            select: undefined,
            on: [
              { field: 'id', operator: 'in', value: [1, 2] },
              { field: 'bar', operator: 'isnull', value: '' },
            ],
          });
        });
        it('should read conditions without an index', () => {
          expect(parseJoin('foo||on[]=bar||notnull').on).toEqual([
            { field: 'bar', operator: 'notnull', value: '' },
          ]);
        });
        it('should read conditions after an empty fields part', () => {
          expect(parseJoin('foo||||on[0]=id||eq||1,on[1]=bar||isnull')).toEqual({
            field: 'foo',
            select: undefined,
            on: [
              { field: 'id', operator: 'eq', value: 1 },
              { field: 'bar', operator: 'isnull', value: '' },
            ],
          });
        });
        it('should still read fields whose name starts with "on"', () => {
          expect(parseJoin('foo||on,online,only')).toEqual({
            field: 'foo',
            select: ['on', 'online', 'only'],
            on: undefined,
          });
        });
        it('should parse what the builder generates without select', () => {
          const on: QueryFilter[] = [
            { field: 'id', operator: 'in', value: [1, 2, 3] },
            { field: 'age', operator: 'between', value: [18, 30] },
          ];
          const qb = RequestQueryBuilder.create().setJoin({ field: 'foo', on });
          expect(parseJoin(qb.queryObject.join[0])).toEqual({
            field: 'foo',
            select: undefined,
            on,
          });
        });
      });

      describe('#parse sort', () => {
        it('should set empty array, 1', () => {
          const query = { sort: '' };
          const expected = [];
          const test = qp.parseQuery(query);
          expect(test.sort).toMatchObject(expected);
        });
        it('should set empty array, 2', () => {
          const query = { foo: '' };
          const expected = [];
          const test = qp.parseQuery(query);
          expect(test.sort).toMatchObject(expected);
        });
        it('should throw an error, 1', () => {
          const query = { sort: 'foo' };
          expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
        });
        it('should throw an error, 2', () => {
          const query = { sort: 'foo,boo' };
          expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
        });
        it('should set array', () => {
          const query = { sort: ['foo,ASC', 'bar,DESC'] };
          const expected: QuerySort[] = [
            { field: 'foo', order: 'ASC' },
            { field: 'bar', order: 'DESC' },
          ];
          const test = qp.parseQuery(query);
          expect(test.sort[0]).toMatchObject(expected[0]);
          expect(test.sort[1]).toMatchObject(expected[1]);
        });
      });

      describe('#parse limit', () => {
        it('should set undefined, 1', () => {
          const query = { limit: '' };
          const test = qp.parseQuery(query);
          expect(test.limit).toBeUndefined();
        });
        it('should set undefined, 2', () => {
          const query = { foo: '' };
          const test = qp.parseQuery(query);
          expect(test.limit).toBeUndefined();
        });
        it('should throw an error', () => {
          const query = { limit: 'a' };
          expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
        });
        it('should set value', () => {
          const query = { limit: '10' };
          const expected = 10;
          const test = qp.parseQuery(query);
          expect(test.limit).toBe(expected);
        });
      });

      describe('#parse offset', () => {
        it('should set undefined, 1', () => {
          const query = { offset: '' };
          const test = qp.parseQuery(query);
          expect(test.offset).toBeUndefined();
        });
        it('should set undefined, 2', () => {
          const query = { foo: '' };
          const test = qp.parseQuery(query);
          expect(test.offset).toBeUndefined();
        });
        it('should throw an error', () => {
          const query = { offset: 'a' };
          expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
        });
        it('should set value', () => {
          const query = { offset: '10' };
          const expected = 10;
          const test = qp.parseQuery(query);
          expect(test.offset).toBe(expected);
        });
      });

      describe('#parse page', () => {
        it('should set undefined, 1', () => {
          const query = { page: '' };
          const test = qp.parseQuery(query);
          expect(test.page).toBeUndefined();
        });
        it('should set undefined, 2', () => {
          const query = { foo: '' };
          const test = qp.parseQuery(query);
          expect(test.page).toBeUndefined();
        });
        it('should throw an error', () => {
          const query = { page: ['a'] };
          expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
        });
        it('should set value', () => {
          const query = { page: ['10'] };
          const expected = 10;
          const test = qp.parseQuery(query);
          expect(test.page).toBe(expected);
        });
      });

      describe('#parse cache', () => {
        it('should set undefined, 1', () => {
          const query = { cache: '' };
          const test = qp.parseQuery(query);
          expect(test.cache).toBeUndefined();
        });
        it('should set undefined, 2', () => {
          const query = { foo: '' };
          const test = qp.parseQuery(query);
          expect(test.cache).toBeUndefined();
        });
        it('should throw an error', () => {
          const query = { cache: ['a'] };
          expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
        });
        it('should set value', () => {
          const query = { cache: ['10'] };
          const expected = 10;
          const test = qp.parseQuery(query);
          expect(test.cache).toBe(expected);
        });
      });

      // what a parser that does not understand brackets returns, such as the default
      // one of Express 5
      describe('#parse indexed params', () => {
        it('should fold indexed names in the order of their index', () => {
          const query = {
            'filter[1]': 'bar||eq||2',
            'filter[0]': 'foo||eq||1',
            'sort[0]': 'foo,ASC',
          };
          const test = qp.parseQuery(query);
          expect(test.filter).toEqual([
            { field: 'foo', operator: 'eq', value: 1 },
            { field: 'bar', operator: 'eq', value: 2 },
          ]);
          expect(test.sort).toEqual([{ field: 'foo', order: 'ASC' }]);
        });
        it('should fold names with empty brackets', () => {
          const query = { 'join[]': ['foo', 'bar||baz'], 'or[]': 'foo||isnull' };
          const test = qp.parseQuery(query);
          expect(test.join).toEqual([
            { field: 'foo' },
            { field: 'bar', select: ['baz'] },
          ]);
          expect(test.or).toEqual([{ field: 'foo', operator: 'isnull', value: '' }]);
        });
        it('should keep the values of the plain name first, then indexed, then empty brackets', () => {
          const query = {
            'sort[]': 'd,ASC',
            'sort[1]': 'c,ASC',
            sort: 'a,ASC',
            'sort[0]': 'b,ASC',
          };
          const test = qp.parseQuery(query);
          expect(test.sort.map((s) => s.field)).toEqual(['a', 'b', 'c', 'd']);
        });
        it('should fold the alternative names of a param', () => {
          const query = { 'per_page[0]': '5' };
          const test = qp.parseQuery(query);
          expect(test.limit).toBe(5);
        });
        it('should not fold the names it does not know', () => {
          const query = {
            'foo[0]': 'bar',
            'extra.foo[0]': 'baz',
            'filter[a]': 'foo||isnull',
          };
          const test = qp.parseQuery(query);
          expect(test.filter).toEqual([]);
          expect(test.extra).toEqual({ 'foo[0]': 'baz' });
        });
        it('should not change the query object it receives', () => {
          const query = { 'filter[0]': 'foo||isnull' };
          qp.parseQuery(query);
          expect(query).toEqual({ 'filter[0]': 'foo||isnull' });
        });
      });
    });

    describe('#parse search', () => {
      it('should set undefined', () => {
        const query = { foo: '' };
        const test = qp.parseQuery(query);
        expect(test.search).toBeUndefined();
      });
      it('should throw an error, 1', () => {
        const query = { s: 'invalid' };
        expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
      });
      it('should throw an error, 2', () => {
        const query = { s: 'true' };
        expect(qp.parseQuery.bind(qp, query)).toThrowError(RequestQueryException);
      });
      it('should parse search', () => {
        const query = { s: '{"$or":[{"id":1},{"name":"foo"}]}' };
        const expected = { $or: [{ id: 1 }, { name: 'foo' }] };
        const test = qp.parseQuery(query);
        expect(test.search).toMatchObject(expected);
      });
      it('should parse search with $not', () => {
        const query = { s: '{"$not":[{"id":1},{"name":"foo"}]}' };
        const expected = { $not: [{ id: 1 }, { name: 'foo' }] };
        const test = qp.parseQuery(query);
        expect(test.search).toMatchObject(expected);
      });
    });

    describe('#parseParams', () => {
      it('should return instance of RequestQueryParse', () => {
        expect((qp as any).parseParams()).toBeInstanceOf(RequestQueryParser);
        expect((qp as any).parseParams({})).toBeInstanceOf(RequestQueryParser);
      });
      it('should throw an error, 1', () => {
        const params = { foo: 'bar' };
        const options = undefined;
        expect(qp.parseParams.bind(qp, params, options)).toThrowError(
          RequestQueryException,
        );
      });
      it('should throw an error, 2', () => {
        const params = { foo: 'bar' };
        const options = {};
        expect(qp.parseParams.bind(qp, params, options)).toThrowError(
          RequestQueryException,
        );
      });
      it('should throw an error, 3', () => {
        const params = { foo: 'bar' };
        const options = { foo: {} };
        expect(qp.parseParams.bind(qp, params, options)).toThrowError(
          RequestQueryException,
        );
      });
      it('should throw an error, 4', () => {
        const params = { foo: 'bar' };
        const options = { foo: { field: 'number' } };
        expect(qp.parseParams.bind(qp, params, options)).toThrowError(
          RequestQueryException,
        );
      });
      it('should throw an error, 5', () => {
        const params = { foo: 'bar' };
        const options = { foo: { field: 'foo', type: 'number' } };
        expect(qp.parseParams.bind(qp, params, options)).toThrowError(
          RequestQueryException,
        );
      });
      it('should throw an error, 6', () => {
        const params = { foo: 'bar' };
        const options = { foo: { field: 'foo', type: 'uuid' } };
        expect(qp.parseParams.bind(qp, params, options)).toThrowError(
          RequestQueryException,
        );
      });
      it('should set paramsFilter', () => {
        const params = {
          foo: 'cb1751fd-7fcf-4eb5-b38e-86428b1fd88d',
          bar: '1',
          buz: 'string',
          bigInt: '9007199254740999', // Bigger than Number.MAX_SAFE_INTEGER
        };
        const options: ParamsOptions = {
          foo: { field: 'foo', type: 'uuid' },
          bar: { field: 'bb', type: 'number' },
          buz: { field: 'buz', type: 'string' },
          bigInt: { field: 'bigInt', type: 'string' },
        };
        const test = qp.parseParams(params, options);
        const expected = [
          {
            field: 'foo',
            operator: '$eq',
            value: 'cb1751fd-7fcf-4eb5-b38e-86428b1fd88d',
          },
          { field: 'bb', operator: '$eq', value: 1 },
          { field: 'buz', operator: '$eq', value: 'string' },
          { field: 'bigInt', operator: '$eq', value: '9007199254740999' },
        ];
        expect(test.paramsFilter).toMatchObject(expected);
      });
      it('should set paramsFilter with disabled validation', () => {
        const params = {
          foo: 'cb1751fd',
          bar: '123',
        };
        const options: ParamsOptions = {
          foo: { disabled: true },
          bar: { field: 'bar', type: 'number' },
        };
        const test = qp.parseParams(params, options);
        const expected = [{ field: 'bar', operator: '$eq', value: 123 }];
        expect(test.paramsFilter).toMatchObject(expected);
      });
    });

    describe('#parse extra', () => {
      it('should set undefined 1', () => {
        const query = {};
        const test = qp.parseQuery(query);
        expect(test.extra).toBeUndefined();
      });
      it('should set undefined 2', () => {
        const query = { extra: '' };
        const test = qp.parseQuery(query);
        expect(test.extra).toBeUndefined();
      });
      it('should set as string', () => {
        const query = { extra: 'bar' };
        const test = qp.parseQuery(query);
        expect(test.extra).toBeUndefined();
      });
      it('should set as object 1', () => {
        const query = { 'extra.foo': 'bar' };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ foo: 'bar' });
      });
      it('should set as object 2', () => {
        const query = { 'extra.foo': 'bar', 'extra.foo2': 'bar2' };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ foo: 'bar', foo2: 'bar2' });
      });
      it('should set as object contain array', () => {
        const query = { 'extra.foo': ['bar', 'bar2'] };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ foo: ['bar', 'bar2'] });
      });

      it('should set as simple object', () => {
        const query = { 'extra.foo': 'bar' };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ foo: 'bar' });
      });

      it('should set as hero object', () => {
        const query = { 'extra.foo.bar.hero': 'me' };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ foo: { bar: { hero: 'me' } } });
      });

      it('should merge nested keys sharing the same parent', () => {
        const query = { 'extra.a.b': '1', 'extra.a.c': '2', 'extra.d': '3' };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ a: { b: 1, c: 2 }, d: 3 });
      });

      it('should merge deeply nested keys sharing the same parents', () => {
        const query = {
          'extra.a.b.c': 'x',
          'extra.a.b.d': 'y',
          'extra.a.e': 'z',
        };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ a: { b: { c: 'x', d: 'y' }, e: 'z' } });
      });

      it('should replace a value by an object when a nested key comes after', () => {
        const query = { 'extra.a': '1', 'extra.a.b': '2' };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ a: { b: 2 } });
      });

      it('should not write to the prototype of objects', () => {
        const query = {
          'extra.__proto__.polluted': 'yes',
          'extra.constructor.prototype.polluted': 'yes',
        };
        qp.parseQuery(query);
        expect(({} as any).polluted).toBeUndefined();
        expect((Object.prototype as any).polluted).toBeUndefined();
      });

      it('should ignore params without the extra prefix', () => {
        const query = { foo: 'bar', 'extra.baz': 'qux' };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ baz: 'qux' });
      });

      it('should parse values the same way as other params', () => {
        const query = { 'extra.num': '1', 'extra.bool': 'true', 'extra.nil': 'null' };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ num: 1, bool: true, nil: null });
      });

      describe('#custom extra param names', () => {
        let options: any;

        beforeEach(() => {
          options = (RequestQueryBuilder as any)._options;
        });

        afterEach(() => {
          (RequestQueryBuilder as any)._options = options;
        });

        it('should strip a custom prefix', () => {
          RequestQueryBuilder.setOptions({ paramNamesMap: { extra: 'meta.' } });
          const query = { 'meta.foo': 'bar', 'meta.a.b': '1', 'extra.baz': 'qux' };
          const test = RequestQueryParser.create().parseQuery(query);
          expect(test.extra).toEqual({ foo: 'bar', a: { b: 1 } });
        });

        it('should strip each prefix of a list', () => {
          RequestQueryBuilder.setOptions({
            paramNamesMap: { extra: ['extra.', 'meta.'] },
          });
          const query = { 'extra.foo': 'bar', 'meta.baz': '1', other: 'x' };
          const test = RequestQueryParser.create().parseQuery(query);
          expect(test.extra).toEqual({ foo: 'bar', baz: 1 });
        });

        it('should only strip the prefix at the start of the name', () => {
          RequestQueryBuilder.setOptions({ paramNamesMap: { extra: 'meta.' } });
          const query = { 'meta.extra.foo': 'bar', 'meta.a.meta.b': '1' };
          const test = RequestQueryParser.create().parseQuery(query);
          expect(test.extra).toEqual({ extra: { foo: 'bar' }, a: { meta: { b: 1 } } });
        });
      });

      it('should support the extra param name given as an array', () => {
        const options = (RequestQueryBuilder as any)._options;
        RequestQueryBuilder.setOptions({ paramNamesMap: { extra: ['extra.'] } });
        try {
          const query = { 'extra.foo': 'bar', other: 'baz' };
          const test = RequestQueryParser.create().parseQuery(query);
          expect(test.extra).toEqual({ foo: 'bar' });
        } finally {
          (RequestQueryBuilder as any)._options = options;
        }
      });

      it('should set as number object', () => {
        const query = { 'extra.foo.bar.number': 100 };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ foo: { bar: { number: 100 } } });
      });

      it('should set as object with undefined value', () => {
        const query = { 'extra.foo.bar.none': undefined };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ foo: { bar: { none: undefined } } });
      });

      it('should set as object with null value', () => {
        const query = { 'extra.foo.bar.none': null };
        const test = qp.parseQuery(query);
        expect(test.extra).toEqual({ foo: { bar: { none: null } } });
      });
    });

    describe('#setAuthPersist', () => {
      it('it should set authPersist, 1', () => {
        qp.setAuthPersist();
        expect(qp.authPersist).toMatchObject({});
      });
      it('it should set authPersist, 2', () => {
        const test = { foo: 'bar' };
        qp.setAuthPersist(test);
        const parsed = qp.getParsed();
        expect(parsed.authPersist).toMatchObject(test);
      });
    });

    describe('#setClassTransformOptions', () => {
      it('it should set classTransformOptions, 1', () => {
        qp.setClassTransformOptions();
        expect(qp.classTransformOptions).toMatchObject({});
      });
      it('it should set classTransformOptions, 2', () => {
        const testOptions = { groups: ['TEST'] };
        qp.setClassTransformOptions(testOptions);
        const parsed = qp.getParsed();
        expect(parsed.classTransformOptions).toMatchObject(testOptions);
      });
    });

    describe('#getParsed', () => {
      it('should return parsed params', () => {
        const expected: ParsedRequestParams = {
          fields: [],
          paramsFilter: [],
          search: undefined,
          authPersist: undefined,
          classTransformOptions: undefined,
          filter: [],
          or: [],
          join: [],
          sort: [],
          limit: undefined,
          offset: undefined,
          page: undefined,
          cache: undefined,
          includeDeleted: undefined,
        };
        const test = qp.getParsed();
        expect(test).toMatchObject(expected);
      });
    });
  });
});
