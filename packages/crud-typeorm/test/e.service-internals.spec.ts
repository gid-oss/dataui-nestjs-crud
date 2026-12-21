import {
  BadRequestException,
  Controller,
  INestApplication,
  NotFoundException,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';

import { Crud } from '@dataui/crud';
import { RequestQueryBuilder, RequestQueryParser } from '@dataui/crud-request';
import request from 'supertest';
import { Company } from '../../../integration/crud-typeorm/companies';
import { withCache } from '../../../integration/crud-typeorm/orm.config';
import { Project } from '../../../integration/crud-typeorm/projects';
import { HttpExceptionFilter } from '../../../integration/shared/https-exception.filter';
import { ProjectsService } from './__fixture__/projects.service';

const isMysql = withCache.type === 'mysql';

// These tests only read from the database.
// tslint:disable:max-classes-per-file no-shadowed-variable
describe('#crud-typeorm', () => {
  describe('#service internals', () => {
    let app: INestApplication;
    let server: any;
    let qb: RequestQueryBuilder;
    let service: any;

    @Crud({
      model: { type: Project },
      query: { sort: [{ field: 'id', order: 'ASC' }] },
    })
    @Controller('projects')
    class ProjectsController {
      constructor(public service: ProjectsService) {}
    }

    const createParsed = (search: any) => {
      const parser = RequestQueryParser.create();
      parser.parseQuery({});
      parser.search = search;
      return parser.getParsed();
    };

    const field = (name: string): string => service.getFieldWithAlias(name);

    beforeAll(async () => {
      const fixture = await Test.createTestingModule({
        imports: [
          TypeOrmModule.forRoot({ ...withCache, logging: false }),
          TypeOrmModule.forFeature([Company, Project]),
        ],
        controllers: [ProjectsController],
        providers: [
          { provide: APP_FILTER, useClass: HttpExceptionFilter },
          ProjectsService,
        ],
      }).compile();

      app = fixture.createNestApplication();
      service = app.get<ProjectsService>(ProjectsService);

      await app.init();
      server = app.getHttpServer();
    });

    beforeEach(() => {
      qb = RequestQueryBuilder.create();
    });

    afterAll(async () => {
      await app.close();
    });

    describe('#search with $not', () => {
      const ids = (res: any): number[] => res.body.map((item: any) => item.id);

      it('should combine $not with other conditions of an $or', async () => {
        const query = qb
          .search({ $or: [{ id: 1 }, { $not: [{ id: { $ne: 2 } }] }] })
          .query();
        const res = await request(server).get('/projects').query(query).expect(200);
        expect(ids(res)).toEqual([1, 2]);
      });

      it('should combine $not with other conditions of an $and', async () => {
        const query = qb
          .search({ $and: [{ id: { $in: [1, 2, 3] } }, { $not: [{ id: 2 }] }] })
          .query();
        const res = await request(server).get('/projects').query(query).expect(200);
        expect(ids(res)).toEqual([1, 3]);
      });

      it('should negate the conjunction of several conditions', async () => {
        const query = qb
          .search({
            $and: [
              { id: { $in: [1, 2, 3] } },
              { $not: [{ id: { $gte: 2 } }, { id: { $lte: 2 } }] },
            ],
          })
          .query();
        const res = await request(server).get('/projects').query(query).expect(200);
        expect(ids(res)).toEqual([1, 3]);
      });
    });

    describe('#createBuilder', () => {
      it('should work without operators and join options', async () => {
        const builder = await service.createBuilder(createParsed({ id: 1 }), {
          query: {},
        });
        const data = await builder.getMany();
        expect(data).toBeArrayOfSize(1);
        expect(data[0].id).toBe(1);
      });

      it('should throw on a search or a sort on an unknown column', async () => {
        const options = { query: {} };
        await expect(
          service.createBuilder(createParsed({ notAColumn: 1 }), options),
        ).rejects.toBeInstanceOf(BadRequestException);
        await expect(
          service.createBuilder(
            { ...createParsed({}), sort: [{ field: 'notAColumn', order: 'ASC' }] },
            options,
          ),
        ).rejects.toBeInstanceOf(BadRequestException);
        await expect(
          service.createBuilder(createParsed({}), {
            query: { sort: [{ field: 'notAColumn', order: 'ASC' }] },
          }),
        ).rejects.toBeInstanceOf(BadRequestException);
      });

      it('should throw when page and limit give an offset out of range', async () => {
        const parsed = {
          ...createParsed({}),
          limit: Number.MAX_SAFE_INTEGER,
          page: 3,
        };
        await expect(service.createBuilder(parsed, { query: {} })).rejects.toBeInstanceOf(
          BadRequestException,
        );
      });

      it('should keep a nested relation usable after it was asked without its parent', async () => {
        // a service of its own: the metadata of a relation is kept by the instance
        const fresh: any = new ProjectsService(app.get(getRepositoryToken(Project)));
        const options = { query: { join: { company: {}, 'company.users': {} } } };
        const withJoin = (...fields: string[]) => ({
          ...createParsed({}),
          join: fields.map((field) => ({ field })),
        });

        const orphan = await fresh.createBuilder(withJoin('company.users'), options);
        expect(orphan.expressionMap.joinAttributes).toHaveLength(0);

        const nested = await fresh.createBuilder(
          withJoin('company', 'company.users'),
          options,
        );
        expect(
          nested.expressionMap.joinAttributes.map((join: any) => join.alias.name),
        ).toEqual(['company', 'users']);
        await expect(nested.getMany()).resolves.toBeInstanceOf(Array);
      });

      it('should join a relation once', async () => {
        const options = { query: { join: { company: {} } } };
        const parsed = {
          ...createParsed({}),
          join: [{ field: 'company' }, { field: 'company' }],
        };
        const builder = await service.createBuilder(parsed, options);
        expect(builder.expressionMap.joinAttributes).toHaveLength(1);
      });
    });

    describe('#getSearchFields', () => {
      it('should return the fields that the search reads', () => {
        expect(service.getSearchFields(undefined)).toEqual([]);
        expect(service.getSearchFields({ a: 1, b: { $eq: 2 } })).toEqual(['a', 'b']);
        expect(
          service.getSearchFields({ $and: [{ a: 1 }, { $or: [{ b: 1 }] }] }),
        ).toEqual(['a', 'b']);
        expect(service.getSearchFields({ a: 1, $or: [{ b: 1 }, { c: 1 }] })).toEqual([
          'a',
          'b',
          'c',
        ]);
        expect(service.getSearchFields({ $not: [{ a: 1 }, { b: 1 }] })).toEqual([
          'a',
          'b',
        ]);
      });
    });

    describe('#getOneOrFail', () => {
      it('should throw on a search on an unknown column, shallow or not', async () => {
        const req = { parsed: createParsed({ notAColumn: 1 }), options: { query: {} } };
        await expect(service.getOneOrFail(req, true)).rejects.toBeInstanceOf(
          BadRequestException,
        );
        await expect(service.getOneOrFail(req)).rejects.toBeInstanceOf(
          BadRequestException,
        );
      });

      it('should throw on a search on a relation in a shallow query', async () => {
        const req = {
          parsed: {
            ...createParsed({ 'company.name': 'x' }),
            join: [{ field: 'company' }],
          },
          options: { query: { join: { company: {} } } },
        };
        await expect(service.getOneOrFail(req, true)).rejects.toBeInstanceOf(
          BadRequestException,
        );
      });

      it('should return a shallow entity without operators options', async () => {
        const req = { parsed: createParsed({ id: 1 }), options: { query: {} } };
        const data = await service.getOneOrFail(req, true);
        expect(data.id).toBe(1);
      });

      it('should throw when the entity is not found', async () => {
        const req = { parsed: createParsed({ id: -1 }), options: { query: {} } };
        await expect(service.getOneOrFail(req, true)).rejects.toBeInstanceOf(
          NotFoundException,
        );
        await expect(service.getOneOrFail(req)).rejects.toBeInstanceOf(NotFoundException);
      });
    });

    describe('#mapOperatorsToQuery', () => {
      const like = isMysql ? 'LIKE' : 'ILIKE';
      const map = (operator: string, value?: any, customOperators?: any) =>
        service.mapOperatorsToQuery(
          { field: 'name', operator, value },
          'p',
          customOperators,
        );

      it.each([
        ['$eq', ' = :p'],
        ['$ne', ' != :p'],
        ['$gt', ' > :p'],
        ['$lt', ' < :p'],
        ['$gte', ' >= :p'],
        ['$lte', ' <= :p'],
      ])('should map %s', (operator, expected) => {
        expect(map(operator, 'v')).toEqual({
          str: `${field('name')}${expected}`,
          params: { p: 'v' },
        });
      });

      it.each([
        ['$starts', ' LIKE :p', 'v%'],
        ['$ends', ' LIKE :p', '%v'],
        ['$cont', ' LIKE :p', '%v%'],
        ['$excl', ' NOT LIKE :p', '%v%'],
      ])('should map %s', (operator, expected, param) => {
        expect(map(operator, 'v')).toEqual({
          str: `${field('name')}${expected}`,
          params: { p: param },
        });
      });

      it.each([
        ['$eqL', ' = :p', 'v'],
        ['$neL', ' != :p', 'v'],
        ['$startsL', ` ${like} :p`, 'v%'],
        ['$endsL', ` ${like} :p`, '%v'],
        ['$contL', ` ${like} :p`, '%v%'],
        ['$exclL', ` NOT ${like} :p`, '%v%'],
      ])('should map %s', (operator, expected, param) => {
        expect(map(operator, 'v')).toEqual({
          str: `LOWER(${field('name')})${expected}`,
          params: { p: param },
        });
      });

      it.each([
        ['$isnull', ' IS NULL'],
        ['$notnull', ' IS NOT NULL'],
      ])('should map %s without params', (operator, expected) => {
        expect(map(operator, true)).toEqual({
          str: `${field('name')}${expected}`,
          params: {},
        });
      });

      it.each([
        ['$in', (f: string) => `${f} IN (:...p)`],
        ['$notin', (f: string) => `${f} NOT IN (:...p)`],
        ['$inL', (f: string) => `LOWER(${f}) IN (:...p)`],
        ['$notinL', (f: string) => `LOWER(${f}) NOT IN (:...p)`],
        ['$contArr', (f: string) => `${f} @> ARRAY[:...p]::varchar[]`],
        ['$intersectsArr', (f: string) => `${f} && ARRAY[:...p]::varchar[]`],
      ])('should map %s', (operator, expected: (f: string) => string) => {
        expect(map(operator, ['a', 'b'])).toEqual({
          str: expected(field('name')),
          params: { p: ['a', 'b'] },
        });
      });

      it.each(['$in', '$notin', '$inL', '$notinL', '$contArr', '$intersectsArr'])(
        'should throw when the value of %s is not a full array',
        (operator) => {
          expect(() => map(operator, 'a')).toThrowError(BadRequestException);
          expect(() => map(operator, [])).toThrowError(BadRequestException);
          expect(() => map(operator, [])).toThrowError(`Invalid column 'name' value`);
        },
      );

      it('should map $between', () => {
        expect(map('$between', [1, 2])).toEqual({
          str: `${field('name')} BETWEEN :p0 AND :p1`,
          params: { p0: 1, p1: 2 },
        });
      });

      it('should throw when $between does not get two values', () => {
        expect(() => map('$between', [1])).toThrowError(BadRequestException);
        expect(() => map('$between', [1, 2, 3])).toThrowError(BadRequestException);
        expect(() => map('$between', [])).toThrowError(BadRequestException);
      });

      it('should add the $ prefix to deprecated operators', () => {
        const cond = { field: 'name', operator: 'eq', value: 'v' };
        const res = service.mapOperatorsToQuery(cond, 'p');
        expect(res.str).toBe(`${field('name')} = :p`);
        expect(cond.operator).toBe('$eq');
      });

      it('should fall back to equality for an unknown operator', () => {
        expect(map('$unknown', 'v')).toEqual({
          str: `${field('name')} = :p`,
          params: { p: 'v' },
        });
      });

      describe('#custom operators', () => {
        it('should use the query of the custom operator', () => {
          const query = vi.fn((f: string, p: string) => `${f} <> :${p}`);
          const res = map('$custom', 'v', { $custom: { query } });
          expect(query).toHaveBeenCalledWith(field('name'), 'p');
          expect(res).toEqual({ str: `${field('name')} <> :p`, params: { p: 'v' } });
        });

        it('should use the params of the custom operator', () => {
          const res = map('$custom', 'v', {
            $custom: { query: () => 'TRUE', params: { foo: 'bar' } },
          });
          expect(res).toEqual({ str: 'TRUE', params: { foo: 'bar' } });
        });

        it('should accept a full array for an array operator', () => {
          const res = map('$custom', ['a'], {
            $custom: {
              isArray: true,
              query: (f: string, p: string) => `${f} IN (:...${p})`,
            },
          });
          expect(res).toEqual({
            str: `${field('name')} IN (:...p)`,
            params: { p: ['a'] },
          });
        });

        it('should throw when the value of an array operator is not a full array', () => {
          const query = vi.fn(() => 'TRUE');
          const customOperators = { $custom: { isArray: true, query } };
          expect(() => map('$custom', 'a', customOperators)).toThrowError(
            BadRequestException,
          );
          expect(() => map('$custom', [], customOperators)).toThrowError(
            BadRequestException,
          );
          expect(query).not.toHaveBeenCalled();
        });

        it('should throw when the query of the custom operator throws', () => {
          const customOperators = {
            $custom: {
              query: () => {
                throw new Error('boom');
              },
            },
          };
          expect(() => map('$custom', 'v', customOperators)).toThrowError(
            BadRequestException,
          );
          expect(() => map('$custom', 'v', customOperators)).toThrowError(
            `Invalid custom operator '${field('name')}' query`,
          );
        });
      });
    });

    describe('#getColumnType', () => {
      it('should return the type of an own column', () => {
        expect(service.getColumnType('name')).toBe('varchar');
        expect(service.getColumnType('description')).toBe('text');
        expect(service.getColumnType('isActive')).toBe('boolean');
      });

      it('should return the type of a column of a relation', () => {
        expect(service.getColumnType('company.name')).toBe('varchar');
        expect(service.getColumnType('company.description')).toBe('text');
      });

      it('should return the type of a column of a nested relation', () => {
        expect(service.getColumnType('company.users.email')).toBe('varchar');
        expect(service.getColumnType('company.users.isActive')).toBe('boolean');
      });

      it('should return undefined for an unknown column or relation', () => {
        expect(service.getColumnType('unknown')).toBeUndefined();
        expect(service.getColumnType('company.unknown')).toBeUndefined();
        expect(service.getColumnType('unknown.name')).toBeUndefined();
        expect(service.getColumnType('company.unknown.name')).toBeUndefined();
      });
    });

    describe('#array operators', () => {
      const map = (name: string, operator: string) =>
        service.mapOperatorsToQuery({ field: name, operator, value: ['a'] }, 'p').str;

      it('should cast to the type of a column of a relation', () => {
        expect(map('company.name', '$contArr')).toBe(
          'company.name @> ARRAY[:...p]::varchar[]',
        );
        expect(map('company.name', '$intersectsArr')).toBe(
          'company.name && ARRAY[:...p]::varchar[]',
        );
      });

      it('should not cast when the column is unknown', () => {
        expect(map('company.unknown', '$contArr')).toBe(
          'company.unknown @> ARRAY[:...p]',
        );
        expect(map('company.unknown', '$intersectsArr')).toBe(
          'company.unknown && ARRAY[:...p]',
        );
      });

      it('should not cast when the column has no explicit type', () => {
        expect(service.getColumnType('companyId')).not.toBeString();
        expect(map('companyId', '$contArr')).toBe(
          `${field('companyId')} @> ARRAY[:...p]`,
        );
        expect(map('companyId', '$intersectsArr')).toBe(
          `${field('companyId')} && ARRAY[:...p]`,
        );
      });

      it('should build a query filtering on a column of a relation', async () => {
        const parser = RequestQueryParser.create();
        parser.parseQuery({ join: 'company' });
        parser.search = { 'company.name': { $contArr: ['a'] } };
        const builder = await service.createBuilder(parser.getParsed(), {
          query: { join: { company: {} } },
        });
        expect(builder.getSql()).toContain('::varchar[]');
      });
    });

    describe('#checkSqlInjection', () => {
      it('should return a safe field', () => {
        expect(service.checkSqlInjection('Project.name')).toBe('Project.name');
      });

      it.each(["name'", 'name--', 'name#', 'name=1;', "name' or", "name'union"])(
        'should throw on %s',
        (value) => {
          expect(() => service.checkSqlInjection(value)).toThrowError(
            BadRequestException,
          );
        },
      );

      it('should include the field in the message', () => {
        expect(() => service.checkSqlInjection('name--')).toThrowError(
          'SQL injection detected: "name--"',
        );
      });

      it('should give the same result when called again on the same instance', () => {
        const long = 'aaaaaaaaaaaaaaaaaaaaaaaa--';
        expect(() => service.checkSqlInjection(long)).toThrowError(BadRequestException);
        // a shorter value used to be accepted right after a longer one was rejected
        expect(() => service.checkSqlInjection('name--')).toThrowError(
          BadRequestException,
        );
        expect(() => service.checkSqlInjection('name--')).toThrowError(
          BadRequestException,
        );
        expect(service.checkSqlInjection('Project.name')).toBe('Project.name');
        expect(() => service.checkSqlInjection("x'")).toThrowError(BadRequestException);
        expect(() => service.checkSqlInjection("'")).toThrowError(BadRequestException);
      });
    });

    describe('#getFieldWithAlias', () => {
      it('should quote an own column', () => {
        const i = isMysql ? '`' : '"';
        expect(service.getFieldWithAlias('name')).toBe(`${i}Project${i}.${i}name${i}`);
      });

      it('should not quote an own column for sorting', () => {
        expect(service.getFieldWithAlias('name', true)).toBe('Project.name');
      });

      it.each(['notAColumn', 'constructor', 'toString', '__proto__'])(
        'should throw on "%s", which is not a column',
        (value) => {
          expect(() => service.getFieldWithAlias(value)).toThrowError(
            'Invalid column name',
          );
          expect(() => service.getFieldWithAlias(value, true)).toThrowError(
            'Invalid column name',
          );
        },
      );

      it('should keep a relation field as is', () => {
        expect(service.getFieldWithAlias('company.name')).toBe('company.name');
      });

      it('should keep the last two parts of a nested relation field', () => {
        expect(service.getFieldWithAlias('company.users.name')).toBe('users.name');
      });

      it.each(['name--', 'name;', '(name)', 'name name', '1name', 'company..name', ''])(
        'should throw on the invalid field name "%s"',
        (value) => {
          expect(() => service.getFieldWithAlias(value)).toThrowError(
            BadRequestException,
          );
        },
      );
    });
  });
});
