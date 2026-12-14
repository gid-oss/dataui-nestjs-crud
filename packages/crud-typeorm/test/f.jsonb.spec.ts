import { Controller, INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RequestQueryBuilder } from '@dataui/crud-request';
import request from 'supertest';

import { Company } from '../../../integration/crud-typeorm/companies';
import { Note } from '../../../integration/crud-typeorm/notes';
import { Project } from '../../../integration/crud-typeorm/projects';
import { User } from '../../../integration/crud-typeorm/users';
import { UserProfile } from '../../../integration/crud-typeorm/users-profiles';
import { withCache } from '../../../integration/crud-typeorm/orm.config';
import { HttpExceptionFilter } from '../../../integration/shared/https-exception.filter';
import { Crud } from '../../crud/src/decorators';
import { CompaniesService } from './__fixture__/companies.service';
import { NotesService } from './__fixture__/notes.service';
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

    // two controllers of one service that give the same alias to different relations
    @Crud({
      model: { type: User },
      query: { join: { profile: { alias: 'boss' } }, maxLimit: 50 },
    })
    @Controller('users-boss-profile')
    class UsersBossProfileController {
      constructor(public service: UsersService) {}
    }

    @Crud({
      model: { type: User },
      query: { join: { company: { alias: 'boss' } }, maxLimit: 50 },
    })
    @Controller('users-boss-company')
    class UsersBossCompanyController {
      constructor(public service: UsersService) {}
    }

    // an alias that is also the name of a json column of the entity
    @Crud({
      model: { type: Company },
      query: { join: { users: { alias: 'metadata' } }, maxLimit: 50 },
    })
    @Controller('companies-shadow')
    class CompaniesShadowController {
      constructor(public service: CompaniesService) {}
    }

    // a nested relation, both levels joined with an alias
    @Crud({
      model: { type: User },
      query: {
        join: { projects: { alias: 'pr' }, 'projects.company': { alias: 'pc' } },
        maxLimit: 50,
      },
    })
    @Controller('users-nested')
    class UsersNestedController {
      constructor(public service: UsersService) {}
    }

    @Crud({
      model: { type: Note },
      query: { join: { ownerCompany: {} }, maxLimit: 50 },
    })
    @Controller('notes')
    class NotesController {
      constructor(public service: NotesService) {}
    }

    beforeAll(async () => {
      const fixture = await Test.createTestingModule({
        imports: [
          TypeOrmModule.forRoot({ ...withCache, logging: false }),
          TypeOrmModule.forFeature([Company, User, UserProfile, Project, Note]),
        ],
        controllers: [
          CompaniesController,
          UsersController,
          UsersAliasController,
          UsersBossProfileController,
          UsersBossCompanyController,
          CompaniesShadowController,
          UsersNestedController,
          NotesController,
        ],
        providers: [
          { provide: APP_FILTER, useClass: HttpExceptionFilter },
          CompaniesService,
          UsersService,
          NotesService,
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
        expect(res.body.map((c: any) => c.id).sort()).toEqual([3, 5, 6]);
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
        expect(res.body.map((c: any) => c.name).sort()).toEqual([
          'Name2',
          'Name3',
          'Name7',
        ]);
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

    describe('#json values that are not text', () => {
      // by id: other specs rename some companies
      const ids = async (filter: string) => {
        const res = await request(server)
          .get('/companies')
          .query(`limit=50&filter=${filter}`)
          .expect(200);
        return res.body.map((c: any) => c.id).sort();
      };

      it('should read a json null as null with $notnull', async () => {
        expect(await ids('metadata.country||$notnull')).toEqual([1, 2, 3, 4, 5]);
      });

      it('should read a json null as null with $isnull', async () => {
        expect(await ids('metadata.country||$isnull')).toContain(6);
      });

      it('should filter on a boolean', async () => {
        expect(await ids('metadata.active||$eq||true')).toEqual([6]);
        expect(await ids('metadata.active||$eq||false')).toEqual([7]);
        expect(await ids('metadata.active||$ne||true')).toEqual([7]);
      });

      it('should compare a number written with an exponent', async () => {
        expect(await ids('metadata.stats.score||$gt||1000')).toEqual([6]);
      });
    });

    describe('#json column of a relation with no foreign key property', () => {
      const cities = async (query: string) => {
        const res = await request(server).get('/notes').query(query).expect(200);
        return res.body.map((note: any) => note.ownerCompany.metadata.address.city);
      };

      it('should filter on a path', async () => {
        expect(
          await cities(
            'join=ownerCompany&filter=ownerCompany.metadata.address.city||$eq||Lyon',
          ),
        ).toEqual(['Lyon']);
      });

      it('should sort on a path', async () => {
        expect(
          await cities(
            'join=ownerCompany&filter=ownerCompany.metadata.country||$notnull' +
              '&sort=ownerCompany.metadata.stats.score,DESC',
          ),
        ).toEqual(['Lyon', 'Paris']);
      });

      it('should filter with $jsonbCont', async () => {
        expect(
          await cities(
            'join=ownerCompany&filter=ownerCompany.metadata||$jsonbCont||{"address":{"zip":"75001"}}',
          ),
        ).toEqual(['Paris']);
      });

      it('should filter with $jsonbHasKey', async () => {
        expect(
          (
            await cities(
              'join=ownerCompany&filter=ownerCompany.metadata||$jsonbHasKey||tags',
            )
          ).sort(),
        ).toEqual(['Lyon', 'Paris']);
      });
    });

    describe('#json column of a relation joined with an alias', () => {
      const get = (path: string, query: string) =>
        request(server).get(path).query(query).expect(200);

      it('should filter on a path with the name of the relation', async () => {
        const res = await get(
          '/users-alias',
          'limit=50&join=company&filter=company.metadata.address.city||$eq||Lyon',
        );
        expect(res.body.length).toBeGreaterThan(0);
        for (const user of res.body) {
          expect(user.company.metadata.address.city).toBe('Lyon');
        }
      });

      it('should sort on a path with the name of the relation', async () => {
        const res = await get(
          '/users-alias',
          'limit=5&join=company&sort=company.metadata.stats.score,DESC',
        );
        expect(res.body.length).toBe(5);
        for (const user of res.body) {
          expect(user.company.metadata.stats.score).toBe(50);
        }
      });

      it('should filter with $jsonbCont and the name of the relation', async () => {
        const res = await get(
          '/users-alias',
          'limit=50&join=company&filter=company.metadata||$jsonbCont||{"address":{"city":"Lyon"}}',
        );
        expect(res.body.length).toBeGreaterThan(0);
        for (const user of res.body) {
          expect(user.company.metadata.address.city).toBe('Lyon');
        }
      });

      it('should resolve an alias with the join options of the request', async () => {
        // the same service first serves a controller where `boss` is the profile
        await get('/users-boss-profile', 'limit=1&join=profile');
        const res = await get(
          '/users-boss-company',
          'limit=50&join=company&filter=boss.metadata.address.city||$eq||Lyon',
        );
        expect(res.body.length).toBeGreaterThan(0);
        for (const user of res.body) {
          expect(user.company.metadata.address.city).toBe('Lyon');
        }
      });
    });

    describe('#review', () => {
      const body = async (path: string, query: string) =>
        (await request(server).get(path).query(query).expect(200)).body;
      const ids = async (filter: string, path = '/companies') =>
        (await body(path, `limit=50&filter=${filter}`)).map((c: any) => c.id).sort();

      it('should prefer a json column of the entity to a join alias of the same name', async () => {
        expect(await ids('metadata.country||$eq||FR', '/companies-shadow')).toEqual([
          1, 2, 5,
        ]);
      });

      it('should compare a number as text with $eq, $ne and $in', async () => {
        expect(await ids('metadata.country||$eq||0')).toEqual([]);
        expect(await ids('metadata.country||$ne||0')).toEqual([1, 2, 3, 4, 5]);
        expect(await ids('metadata.country||$in||0,1')).toEqual([]);
        expect(await ids('metadata.stats.score||$eq||50')).toEqual([2]);
        expect(await ids('metadata.stats.score||$in||5,50')).toEqual([2, 4]);
      });

      it('should compare as numbers the numbers the parser leaves as strings', async () => {
        expect(await ids('metadata.stats.score||$gt||9.0')).toEqual([1, 2, 3, 5, 6]);
        expect(await ids('metadata.stats.score||$lt||9.50')).toEqual([4]);
        expect(await ids('metadata.stats.score||$between||6.0,100.0')).toEqual([1, 2]);
        expect(await ids('metadata.stats.score||$gte||1e21')).toEqual([6]);
      });

      it('should compare a date as the text that was sent', async () => {
        expect(await ids('metadata.since||$eq||2021-06-01')).toEqual([7]);
        expect(await ids('metadata.since||$eq||2019-05-01T00:00:00.000Z')).toEqual([1]);
        expect(await ids('metadata.since||$starts||2021-05-01')).toEqual([3]);
        expect(await ids('metadata.since||$lte||2021-06-01')).toEqual([1, 2, 3, 7]);
        expect(await ids('metadata.since||$in||2021-06-01,2020-05-01')).toEqual([7]);
      });

      it('should find a key that looks like a date with $jsonbHasKey', async () => {
        expect(await ids('metadata||$jsonbHasKey||2021-06-01')).toEqual([7]);
      });

      it('should ignore a number too large to be compared', async () => {
        const dataSource = app.get(DataSource);
        // not a valid number for the json type of MySQL
        if (dataSource.options.type !== 'postgres') {
          return;
        }
        const set = (metadata: string) =>
          dataSource.query('UPDATE companies SET metadata = $1::json WHERE id = 8', [
            metadata,
          ]);

        await set('{"stats":{"score":1e999999}}');
        try {
          expect(await ids('metadata.stats.score||$gt||100')).toEqual([3, 5, 6]);
        } finally {
          await set(null);
        }
      });

      it('should sort a json null as a missing key', async () => {
        const companies = await body('/companies', 'limit=50&sort=metadata.country,ASC');
        const withoutCountry = companies
          .map((c: any, i: number) => (c.metadata && c.metadata.country ? -1 : i))
          .filter((i: number) => i >= 0);
        // the companies that have no country follow each other, company 6 included
        expect(companies.length - withoutCountry.length).toBe(5);
        expect(withoutCountry[withoutCountry.length - 1] - withoutCountry[0]).toBe(
          withoutCountry.length - 1,
        );
      });

      it('should filter on a whole json column with the name of an aliased relation', async () => {
        const users = await body(
          '/users-alias',
          'limit=50&join=company&filter=company.metadata||$notnull',
        );
        expect(users.length).toBeGreaterThan(0);
      });

      it('should filter on a nested relation reached through an alias', async () => {
        const users = await body(
          '/users-nested',
          'join=projects&join=projects.company' +
            '&filter=pr.company.metadata.address.city||$eq||Paris',
        );
        expect(users.map((u: any) => u.id).sort()).toEqual([1, 2]);
      });

      it('should filter with $jsonbCont and an array', async () => {
        const query = qb
          .setLimit(50)
          .setFilter({
            field: 'metadata',
            operator: '$jsonbCont',
            value: { tags: ['a', 'c'] },
          })
          .query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body.map((c: any) => c.id)).toEqual([5]);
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
