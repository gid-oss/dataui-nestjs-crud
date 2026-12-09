import { Controller, INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RequestQueryBuilder } from '@dataui/crud-request';
import request from 'supertest';

import { Company } from '../../../integration/crud-typeorm/companies';
import { Project } from '../../../integration/crud-typeorm/projects';
import { User } from '../../../integration/crud-typeorm/users';
import { UserProfile } from '../../../integration/crud-typeorm/users-profiles';
import { withCache } from '../../../integration/crud-typeorm/orm.config';
import { HttpExceptionFilter } from '../../../integration/shared/https-exception.filter';
import { Crud } from '../../crud/src/decorators';
import { CompaniesService } from './__fixture__/companies.service';
import { UsersService } from './__fixture__/users.service';

// tslint:disable:max-classes-per-file
describe('#crud-typeorm', () => {
  describe('#jsonb', () => {
    let app: INestApplication;
    let server: any;
    let qb: RequestQueryBuilder;

    @Crud({
      model: { type: Company },
      query: {
        allow: ['id', 'name', 'domain', 'description', 'metadata'],
        join: { users: {} },
        maxLimit: 50,
      },
    })
    @Controller('companies')
    class CompaniesController {
      constructor(public service: CompaniesService) {}
    }

    @Crud({
      model: { type: User },
      query: { join: { company: {} }, maxLimit: 50 },
    })
    @Controller('users')
    class UsersController {
      constructor(public service: UsersService) {}
    }

    @Crud({
      model: { type: User },
      query: { join: { company: { alias: 'employer' } }, maxLimit: 50 },
    })
    @Controller('users-alias')
    class UsersAliasController {
      constructor(public service: UsersService) {}
    }

    beforeAll(async () => {
      const fixture = await Test.createTestingModule({
        imports: [
          TypeOrmModule.forRoot({ ...withCache, logging: false }),
          TypeOrmModule.forFeature([Company, User, UserProfile, Project]),
        ],
        controllers: [CompaniesController, UsersController, UsersAliasController],
        providers: [
          { provide: APP_FILTER, useClass: HttpExceptionFilter },
          CompaniesService,
          UsersService,
        ],
      }).compile();

      app = fixture.createNestApplication();
      await app.init();
      server = app.getHttpServer();
    });

    beforeEach(() => {
      qb = RequestQueryBuilder.create();
    });

    afterAll(async () => {
      await app.close();
    });

    describe('#filter on jsonb sub-field (dotted notation)', () => {
      it('should filter with $eq on a jsonb key', async () => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.country', operator: '$eq', value: 'FR' })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.length).toBe(3);
        for (const c of res.body) {
          expect(c.metadata.country).toBe('FR');
        }
      });

      it('should filter with $ne on a jsonb key', async () => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.country', operator: '$ne', value: 'FR' })
          .setFilter({ field: 'metadata.country', operator: '$notnull' })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.length).toBe(2);
        for (const c of res.body) {
          expect(c.metadata.country).not.toBe('FR');
        }
      });

      it('should filter with $gt on a nested jsonb numeric path', async () => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.stats.score', operator: '$gt', value: 100 })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.length).toBe(2);
        for (const c of res.body) {
          expect(Number(c.metadata.stats.score)).toBeGreaterThan(100);
        }
      });

      it('should filter on a deeply nested jsonb path', async () => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.address.city', operator: '$eq', value: 'Paris' })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.length).toBe(2);
        for (const c of res.body) {
          expect(c.metadata.address.city).toBe('Paris');
        }
      });

      it('should filter with $isnull on a missing jsonb key', async () => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.country', operator: '$isnull' })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        // companies 6-10 have no metadata at all
        expect(res.body.length).toBeGreaterThanOrEqual(4);
      });
    });

    describe('#search (s param) on jsonb', () => {
      it('should search with $eq on a jsonb key', async () => {
        const query = qb
          .setLimit(50)
          .search({ 'metadata.country': { $eq: 'DE' } })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.length).toBe(1);
        expect(res.body[0].metadata.country).toBe('DE');
      });

      it('should search with $or on jsonb keys', async () => {
        const query = qb
          .setLimit(50)
          .search({
            $or: [
              { 'metadata.country': { $eq: 'US' } },
              { 'metadata.address.city': { $eq: 'Lyon' } },
            ],
          })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.length).toBe(2);
      });
    });

    describe('#jsonb operators', () => {
      it('should filter with $jsonbCont (object containment)', async () => {
        const query = qb
          .setLimit(50)
          .setFilter({
            field: 'metadata',
            operator: '$jsonbCont',
            value: { country: 'FR', address: { city: 'Paris' } },
          })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.length).toBe(2);
        for (const c of res.body) {
          expect(c.metadata.country).toBe('FR');
          expect(c.metadata.address.city).toBe('Paris');
        }
      });

      it('should filter with $jsonbHasKey', async () => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata', operator: '$jsonbHasKey', value: 'tags' })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.length).toBe(5);
        for (const c of res.body) {
          expect(c.metadata).toHaveProperty('tags');
        }
      });
    });

    describe('#sort on jsonb sub-field', () => {
      it('should sort by a jsonb key ASC', async () => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.country', operator: '$notnull' })
          .sortBy({ field: 'metadata.country', order: 'ASC' })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        const countries = res.body.map((c: any) => c.metadata.country);
        const sorted = [...countries].sort();
        expect(countries).toEqual(sorted);
      });
    });

    describe('#comparison on a json sub-field', () => {
      const get = (filter: any) =>
        request(server)
          .get('/companies')
          .query(qb.setLimit(50).setFilter(filter).query());

      it('should compare as text when the value is not a number', async () => {
        const res = await get({
          field: 'metadata.country',
          operator: '$gt',
          value: 'E',
        }).expect(200);
        expect(res.body.map((c: any) => c.metadata.country).sort()).toEqual([
          'FR',
          'FR',
          'FR',
          'US',
        ]);
      });

      it('should ignore the values that are not numbers when the value is a number', async () => {
        const res = await get({
          field: 'metadata.address.city',
          operator: '$gt',
          value: 5,
        }).expect(200);
        expect(res.body.length).toBe(0);
      });

      it('should filter with $between on numbers', async () => {
        const res = await get({
          field: 'metadata.stats.score',
          operator: '$between',
          value: [6, 100],
        }).expect(200);
        expect(res.body.map((c: any) => c.metadata.stats.score).sort()).toEqual([10, 50]);
      });

      it('should compare a date with the ISO strings of the json', async () => {
        const res = await request(server)
          .get('/companies')
          .query('filter=metadata.since||$gt||2021-06-01')
          .expect(200);
        expect(res.body.map((c: any) => c.name).sort()).toEqual(['Name4', 'Name5']);
      });

      it('should filter with $between on dates', async () => {
        const res = await request(server)
          .get('/companies')
          .query('filter=metadata.since||$between||2019-06-01,2021-06-01')
          .expect(200);
        expect(res.body.map((c: any) => c.name).sort()).toEqual(['Name2', 'Name3']);
      });
    });

    describe('#sort on a json sub-field', () => {
      it('should sort numbers as numbers', async () => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.country', operator: '$notnull' })
          .sortBy({ field: 'metadata.stats.score', order: 'ASC' })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.map((c: any) => c.metadata.stats.score)).toEqual([
          5, 10, 50, 150, 200,
        ]);
      });

      it('should sort a paginated query that has a join', async () => {
        const query = qb
          .setLimit(3)
          .setPage(1)
          .setJoin({ field: 'users' })
          .setFilter({ field: 'metadata.country', operator: '$notnull' })
          .sortBy({ field: 'metadata.stats.score', order: 'DESC' })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.data.map((c: any) => c.metadata.stats.score)).toEqual([
          200, 150, 50,
        ]);
        expect(res.body.total).toBe(5);
        expect(res.body.data[0]).not.toHaveProperty('sort_expression_0');
      });
    });

    describe('#json column of a joined relation', () => {
      it('should filter on a path', async () => {
        const query = qb
          .setLimit(50)
          .setJoin({ field: 'company' })
          .setFilter({
            field: 'company.metadata.address.city',
            operator: '$eq',
            value: 'Lyon',
          })
          .query();
        const res = await request(server).get('/users').query(query).expect(200);
        expect(res.body.length).toBeGreaterThan(0);
        for (const user of res.body) {
          expect(user.company.metadata.address.city).toBe('Lyon');
        }
      });

      it('should sort on a path', async () => {
        const query = qb
          .setLimit(5)
          .setJoin({ field: 'company' })
          .sortBy({ field: 'company.metadata.stats.score', order: 'DESC' })
          .query();
        const res = await request(server).get('/users').query(query).expect(200);
        expect(res.body.length).toBe(5);
        for (const user of res.body) {
          expect(user.company.metadata.stats.score).toBe(50);
        }
      });

      it('should filter with $jsonbCont', async () => {
        const query = qb
          .setLimit(50)
          .setJoin({ field: 'company' })
          .setFilter({
            field: 'company.metadata',
            operator: '$jsonbCont',
            value: { address: { city: 'Paris' } },
          })
          .query();
        const res = await request(server).get('/users').query(query).expect(200);
        expect(res.body.length).toBeGreaterThan(0);
        for (const user of res.body) {
          expect(user.company.metadata.address.city).toBe('Paris');
        }
      });

      it('should filter on a path with the alias of the relation', async () => {
        const query = qb
          .setLimit(50)
          .setJoin({ field: 'company' })
          .search({ 'employer.metadata.address.city': 'Lyon' })
          .query();
        const res = await request(server).get('/users-alias').query(query).expect(200);
        expect(res.body.length).toBeGreaterThan(0);
        for (const user of res.body) {
          expect(user.company.metadata.address.city).toBe('Lyon');
        }
      });
    });

    describe('#validation', () => {
      const get = (query: string) => request(server).get('/companies').query(query);

      it('should search with $jsonbCont and an object', async () => {
        const query = qb
          .setLimit(50)
          .search({ metadata: { $jsonbCont: { address: { city: 'Paris' } } } })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.length).toBe(2);
      });

      it('should reject $jsonbCont with a value that is not JSON', async () => {
        await get('filter=metadata||$jsonbCont||{bad').expect(400);
      });

      it('should reject $jsonbCont on a column that is not json', async () => {
        await get('filter=name||$jsonbCont||{"a":1}').expect(400);
      });

      it('should reject $jsonbCont on a path', async () => {
        await get('filter=metadata.address||$jsonbCont||{"city":"Paris"}').expect(400);
      });

      it('should reject $jsonbHasKey on a path', async () => {
        await get('filter=metadata.address||$jsonbHasKey||city').expect(400);
      });

      it('should find no key with a name that needs quoting', async () => {
        const res = await get('filter=metadata||$jsonbHasKey||a"b.c').expect(200);
        expect(res.body.length).toBe(0);
      });
    });

    describe('#security', () => {
      it('should reject a forged jsonb path', async () => {
        const forged = 'metadata.1=1) OR (Company.id';
        const query = qb
          .setLimit(50)
          .setFilter({ field: forged, operator: '$eq', value: 'x' })
          .query();
        await request(server).get('/companies').query(query).expect(400);
      });
    });
  });
});
