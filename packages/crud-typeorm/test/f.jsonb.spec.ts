import { Controller, INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RequestQueryBuilder } from '@dataui/crud-request';
import 'jest-extended';
import * as request from 'supertest';

import { Company } from '../../../integration/crud-typeorm/companies';
import { withCache } from '../../../integration/crud-typeorm/orm.config';
import { HttpExceptionFilter } from '../../../integration/shared/https-exception.filter';
import { Crud } from '../../crud/src/decorators';
import { CompaniesService } from './__fixture__/companies.service';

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
        maxLimit: 50,
      },
    })
    @Controller('companies')
    class CompaniesController {
      constructor(public service: CompaniesService) {}
    }

    beforeAll(async () => {
      const fixture = await Test.createTestingModule({
        imports: [
          TypeOrmModule.forRoot({ ...withCache, logging: false }),
          TypeOrmModule.forFeature([Company]),
        ],
        controllers: [CompaniesController],
        providers: [
          { provide: APP_FILTER, useClass: HttpExceptionFilter },
          CompaniesService,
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
      it('should filter with $eq on a jsonb key', (done) => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.country', operator: '$eq', value: 'FR' })
          .query();
        return request(server)
          .get('/companies')
          .query(query)
          .end((_, res) => {
            expect(res.status).toBe(200);
            expect(res.body.length).toBe(3);
            for (const c of res.body) {
              expect(c.metadata.country).toBe('FR');
            }
            done();
          });
      });

      it('should filter with $ne on a jsonb key', (done) => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.country', operator: '$ne', value: 'FR' })
          .setFilter({ field: 'metadata.country', operator: '$notnull' })
          .query();
        return request(server)
          .get('/companies')
          .query(query)
          .end((_, res) => {
            expect(res.status).toBe(200);
            expect(res.body.length).toBe(2);
            for (const c of res.body) {
              expect(c.metadata.country).not.toBe('FR');
            }
            done();
          });
      });

      it('should filter with $gt on a nested jsonb numeric path', (done) => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.stats.score', operator: '$gt', value: 100 })
          .query();
        return request(server)
          .get('/companies')
          .query(query)
          .end((_, res) => {
            expect(res.status).toBe(200);
            expect(res.body.length).toBe(2);
            for (const c of res.body) {
              expect(Number(c.metadata.stats.score)).toBeGreaterThan(100);
            }
            done();
          });
      });

      it('should filter on a deeply nested jsonb path', (done) => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.address.city', operator: '$eq', value: 'Paris' })
          .query();
        return request(server)
          .get('/companies')
          .query(query)
          .end((_, res) => {
            expect(res.status).toBe(200);
            expect(res.body.length).toBe(2);
            for (const c of res.body) {
              expect(c.metadata.address.city).toBe('Paris');
            }
            done();
          });
      });

      it('should filter with $isnull on a missing jsonb key', (done) => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.country', operator: '$isnull' })
          .query();
        return request(server)
          .get('/companies')
          .query(query)
          .end((_, res) => {
            expect(res.status).toBe(200);
            // companies 6-10 have no metadata at all
            expect(res.body.length).toBeGreaterThanOrEqual(4);
            done();
          });
      });
    });

    describe('#search (s param) on jsonb', () => {
      it('should search with $eq on a jsonb key', (done) => {
        const query = qb
          .setLimit(50)
          .search({ 'metadata.country': { $eq: 'DE' } })
          .query();
        return request(server)
          .get('/companies')
          .query(query)
          .end((_, res) => {
            expect(res.status).toBe(200);
            expect(res.body.length).toBe(1);
            expect(res.body[0].metadata.country).toBe('DE');
            done();
          });
      });

      it('should search with $or on jsonb keys', (done) => {
        const query = qb
          .setLimit(50)
          .search({
            $or: [
              { 'metadata.country': { $eq: 'US' } },
              { 'metadata.address.city': { $eq: 'Lyon' } },
            ],
          })
          .query();
        return request(server)
          .get('/companies')
          .query(query)
          .end((_, res) => {
            expect(res.status).toBe(200);
            expect(res.body.length).toBe(2);
            done();
          });
      });
    });

    describe('#jsonb operators', () => {
      it('should filter with $jsonbCont (object containment)', (done) => {
        const query = qb
          .setLimit(50)
          .setFilter({
            field: 'metadata',
            operator: '$jsonbCont',
            value: { country: 'FR', address: { city: 'Paris' } },
          })
          .query();
        return request(server)
          .get('/companies')
          .query(query)
          .end((_, res) => {
            expect(res.status).toBe(200);
            expect(res.body.length).toBe(2);
            for (const c of res.body) {
              expect(c.metadata.country).toBe('FR');
              expect(c.metadata.address.city).toBe('Paris');
            }
            done();
          });
      });

      it('should filter with $jsonbHasKey', (done) => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata', operator: '$jsonbHasKey', value: 'tags' })
          .query();
        return request(server)
          .get('/companies')
          .query(query)
          .end((_, res) => {
            expect(res.status).toBe(200);
            expect(res.body.length).toBe(5);
            for (const c of res.body) {
              expect(c.metadata).toHaveProperty('tags');
            }
            done();
          });
      });
    });

    describe('#sort on jsonb sub-field', () => {
      it('should sort by a jsonb key ASC', (done) => {
        const query = qb
          .setLimit(50)
          .setFilter({ field: 'metadata.country', operator: '$notnull' })
          .sortBy({ field: 'metadata.country', order: 'ASC' })
          .query();
        return request(server)
          .get('/companies')
          .query(query)
          .end((_, res) => {
            expect(res.status).toBe(200);
            const countries = res.body.map((c: any) => c.metadata.country);
            const sorted = [...countries].sort();
            expect(countries).toEqual(sorted);
            done();
          });
      });
    });

    describe('#security', () => {
      it('should reject a forged jsonb path', (done) => {
        const forged = 'metadata.1=1) OR (Company.id';
        const query = qb
          .setLimit(50)
          .setFilter({ field: forged, operator: '$eq', value: 'x' })
          .query();
        return request(server)
          .get('/companies')
          .query(query)
          .end((_, res) => {
            expect(res.status).toBe(400);
            done();
          });
      });
    });
  });
});
