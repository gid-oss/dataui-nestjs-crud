import { BadRequestException, Controller, INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RequestQueryBuilder } from '@dataui/crud-request';
import request from 'supertest';

import { Company } from '../../../integration/crud-typeorm/companies';
import { Note } from '../../../integration/crud-typeorm/notes';
import { withCache } from '../../../integration/crud-typeorm/orm.config';
import { Project } from '../../../integration/crud-typeorm/projects';
import { User } from '../../../integration/crud-typeorm/users';
import { UserProfile } from '../../../integration/crud-typeorm/users-profiles';
import { HttpExceptionFilter } from '../../../integration/shared/https-exception.filter';
import { Crud } from '../../crud/src/decorators';
import { CompaniesService } from './__fixture__/companies.service';
import { NotesService } from './__fixture__/notes.service';
import { ProjectsService } from './__fixture__/projects.service';
import { UsersService, UsersService2 } from './__fixture__/users.service';
import { UserProfilesService } from './__fixture__/UserProfile.service';

// tslint:disable:max-classes-per-file
describe('#crud-typeorm', () => {
  describe('#query params', () => {
    let app: INestApplication;
    let server: any;
    let qb: RequestQueryBuilder;

    @Crud({
      model: { type: Company },
      query: {
        exclude: ['updatedAt'],
        allow: ['id', 'name', 'domain', 'description'],
        filter: [{ field: 'id', operator: 'ne', value: 1 }],
        join: {
          users: {
            allow: ['id'],
          },
        },
        maxLimit: 5,
      },
    })
    @Controller('companies')
    class CompaniesController {
      constructor(public service: CompaniesService) {}
    }

    @Crud({
      model: { type: Project },
      routes: {
        updateOneBase: {
          returnShallow: true,
        },
      },
      query: {
        join: {
          company: {
            eager: true,
            persist: ['id'],
            exclude: ['updatedAt', 'createdAt'],
          },
          users: {},
          userProjects: {},
        },
        sort: [{ field: 'id', order: 'ASC' }],
        limit: 100,
      },
    })
    @Controller('projects')
    class ProjectsController {
      constructor(public service: ProjectsService) {}
    }

    @Crud({
      model: { type: Project },
    })
    @Controller('projects2')
    class ProjectsController2 {
      constructor(public service: ProjectsService) {}
    }

    @Crud({
      model: { type: Project },
      query: {
        filter: [{ field: 'isActive', operator: 'eq', value: false }],
      },
    })
    @Controller('projects3')
    class ProjectsController3 {
      constructor(public service: ProjectsService) {}
    }

    @Crud({
      model: { type: Project },
      query: {
        filter: { isActive: true },
      },
      operators: {
        custom: {
          $customEqual: { query: (field, param) => `${field} = :${param}` },
          $customArrayIn: {
            isArray: true,
            query: (field, param) => {
              return `${field} IN (:...${param})`;
            },
          },
        },
      },
    })
    @Controller('projects4')
    class ProjectsController4 {
      constructor(public service: ProjectsService) {}
    }

    @Crud({
      model: { type: User },
      query: {
        join: {
          company: {},
          'company.projects': {},
          userLicenses: {},
          invalid: {
            eager: true,
          },
          'foo.bar': {
            eager: true,
          },
        },
      },
    })
    @Controller('users')
    class UsersController {
      constructor(public service: UsersService) {}
    }

    @Crud({
      model: { type: User },
      query: {
        join: {
          company: {},
          'company.projects': {
            alias: 'pr',
          },
        },
      },
    })
    @Controller('users2')
    class UsersController2 {
      constructor(public service: UsersService) {}
    }

    @Crud({
      model: { type: User },
      query: {
        join: {
          company: {
            alias: 'userCompany',
            eager: true,
            select: false,
          },
        },
      },
    })
    @Controller('myusers')
    class UsersController3 {
      constructor(public service: UsersService2) {}
    }

    @Crud({
      model: { type: UserProfile },
      query: {
        join: {
          user: {},
        },
      },
    })
    @Controller('profiles')
    class UserProfilesController {
      constructor(public service: UserProfilesService) {}
    }

    @Crud({
      model: { type: Note },
    })
    @Controller('notes')
    class NotesController {
      constructor(public service: NotesService) {}
    }

    beforeAll(async () => {
      const fixture = await Test.createTestingModule({
        imports: [
          TypeOrmModule.forRoot({ ...withCache, logging: true }),
          TypeOrmModule.forFeature([Company, Project, User, UserProfile, Note]),
        ],
        controllers: [
          CompaniesController,
          ProjectsController,
          ProjectsController2,
          ProjectsController3,
          ProjectsController4,
          UsersController,
          UsersController2,
          UsersController3,
          UserProfilesController,
          NotesController,
        ],
        providers: [
          { provide: APP_FILTER, useClass: HttpExceptionFilter },
          CompaniesService,
          UsersService,
          UsersService2,
          ProjectsService,
          UserProfilesService,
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

    describe('#select', () => {
      it('should throw status 400', async () => {
        const query = qb.setFilter({ field: 'invalid', operator: 'isnull' }).query();
        const res = await request(server).get('/companies').query(query);
        expect(res.status).toBe(400);
      });
    });

    describe('#unknown fields', () => {
      const search = (s: any) => ({ s: JSON.stringify(s) });
      const expectUnknown = (res: any, field: string) => {
        expect(res.status).toBe(400);
        expect(res.body.message).toBe(`Invalid column name: "${field}"`);
      };

      it.each(['notAColumn', 'test.notAColumn', 'constructor', '__proto__'])(
        'should return status 400 for a filter on "%s"',
        async (field) => {
          const res = await request(server)
            .get('/users')
            .query({ filter: `${field}||$eq||x` });
          expectUnknown(res, field);
        },
      );
      it('should return status 400 for an or on an unknown column', async () => {
        const res = await request(server)
          .get('/users')
          .query({ or: 'notAColumn||$eq||x' });
        expectUnknown(res, 'notAColumn');
      });
      it.each([
        [{ notAColumn: 'x' }],
        [{ 'test.notAColumn': { $eq: 'x' } }],
        [{ $and: [{ id: 1 }, { notAColumn: 'x' }] }],
        [{ $or: [{ id: 1 }, { notAColumn: 'x' }] }],
        [{ id: 1, $or: [{ id: 2 }, { notAColumn: 'x' }] }],
        [{ $not: [{ notAColumn: 'x' }] }],
      ])('should return status 400 for the search %j', async (s) => {
        const res = await request(server).get('/users').query(search(s));
        expect(res.status).toBe(400);
        expect(res.body.message).toContain('Invalid column name');
      });
      it('should return status 400 for a sort on an unknown column', async () => {
        const res = await request(server).get('/users').query({ sort: 'notAColumn,ASC' });
        expectUnknown(res, 'notAColumn');
      });
      it('should return status 400 on one entity too', async () => {
        const res = await request(server)
          .get('/users/1')
          .query({ filter: 'notAColumn||$eq||x' });
        expectUnknown(res, 'notAColumn');
      });
      it('should return status 400 before a shallow update', async () => {
        const res = await request(server)
          .patch('/projects/1')
          .query({ filter: 'notAColumn||$eq||x' })
          .send({});
        expectUnknown(res, 'notAColumn');
      });
      it('should accept a column under the alias of the entity', async () => {
        const res = await request(server)
          .get('/users')
          .query({ filter: 'User.id||$eq||1', sort: 'User.id,ASC' });
        expect(res.status).toBe(200);
        expect(res.body).toBeArrayOfSize(1);
      });

      describe('#relations', () => {
        it('should return status 400 when the relation is not joined', async () => {
          const filtered = await request(server)
            .get('/users')
            .query({ filter: 'company.id||$eq||1' });
          expectUnknown(filtered, 'company.id');
          const sorted = await request(server)
            .get('/users')
            .query({ sort: 'company.id,ASC' });
          expectUnknown(sorted, 'company.id');
        });
        it('should accept a column of a joined relation', async () => {
          const res = await request(server).get('/users').query({
            join: 'company',
            filter: 'company.id||$eq||1',
            sort: 'company.id,ASC',
          });
          expect(res.status).toBe(200);
          expect(res.body.length).toBeGreaterThan(0);
        });
        it('should return status 400 for an unknown column of a joined relation', async () => {
          const filtered = await request(server)
            .get('/users')
            .query({ join: 'company', filter: 'company.notAColumn||$eq||1' });
          expectUnknown(filtered, 'company.notAColumn');
          const sorted = await request(server)
            .get('/users')
            .query({ join: 'company', sort: 'company.notAColumn,ASC' });
          expectUnknown(sorted, 'company.notAColumn');
        });
        it('should know a joined relation by its alias only', async () => {
          const join = ['company', 'company.projects'];
          const byAlias = await request(server)
            .get('/users2')
            .query({ join, filter: 'pr.id||$eq||1' });
          expect(byAlias.status).toBe(200);
          const byName = await request(server)
            .get('/users2')
            .query({ join, filter: 'projects.id||$eq||1' });
          expectUnknown(byName, 'projects.id');
        });
        it('should accept a column of an eager relation', async () => {
          const res = await request(server)
            .get('/myusers')
            .query({ sort: 'userCompany.id,DESC' });
          expect(res.status).toBe(200);
        });
        it('should check the columns of the conditions of a join', async () => {
          const known = await request(server)
            .get('/profiles')
            .query({ join: 'user||email||on[0]=user.id||$eq||1' });
          expect(known.status).toBe(200);
          const unknown = await request(server)
            .get('/profiles')
            .query({ join: 'user||email||on[0]=user.notAColumn||$eq||1' });
          expectUnknown(unknown, 'user.notAColumn');
        });
        it('should ignore a relation asked twice', async () => {
          const res = await request(server)
            .get('/users')
            .query({ join: ['company', 'company'] });
          expect(res.status).toBe(200);
          expect(res.body[0].company).toBeDefined();
        });
        it('should ignore a nested relation asked without its parent', async () => {
          const res = await request(server)
            .get('/users')
            .query({ join: 'company.projects' });
          expect(res.status).toBe(200);
          expect(res.body[0].company).toBeUndefined();
        });
        it('should return status 400 when the conditions of a join are not a list', async () => {
          const res = await request(server)
            .get('/users')
            .query({ join: 'company||name||on=x' });
          expect(res.status).toBe(400);
        });
      });
    });

    describe('#paging bounds', () => {
      it.each(['limit', 'offset', 'page'])(
        'should return status 400 for a negative %s',
        async (name) => {
          const res = await request(server)
            .get('/users')
            .query({ limit: 1, [name]: -1 });
          expect(res.status).toBe(400);
          expect(res.body.message).toBe(`Invalid ${name}. Non-negative integer expected`);
        },
      );
      it.each(['limit', 'offset', 'page'])(
        'should return status 400 for a %s that is not an integer',
        async (name) => {
          const res = await request(server)
            .get('/users')
            .query({ limit: 1, [name]: 1.5 });
          expect(res.status).toBe(400);
        },
      );
      it('should not let a negative limit go around maxLimit', async () => {
        const res = await request(server).get('/companies').query({ limit: -1 });
        expect(res.status).toBe(400);
      });
      it('should return status 400 when page and limit give an offset out of range', async () => {
        const res = await request(server)
          .get('/users')
          .query({ limit: Number.MAX_SAFE_INTEGER, page: 3 });
        expect(res.status).toBe(400);
        expect(res.body.message).toBe('Invalid page. Out of range');
      });
      it('should keep accepting zero', async () => {
        const res = await request(server)
          .get('/users')
          .query({ limit: 0, offset: 0, page: 0 });
        expect(res.status).toBe(200);
      });
    });

    describe('#field name injection', () => {
      // A field name crafted to break out of the WHERE clause and inject SQL.
      const forged = '1=1) OR (Company.id';

      it('should reject a forged field name in filter', async () => {
        const query = qb.setFilter({ field: forged, operator: 'notnull' }).query();
        const res = await request(server).get('/companies').query(query);
        expect(res.status).toBe(400);
      });

      it('should reject a forged field name in or', async () => {
        const query = qb
          .setFilter({ field: 'name', operator: 'notnull' })
          .setOr({ field: forged, operator: 'notnull' })
          .query();
        const res = await request(server).get('/companies').query(query);
        expect(res.status).toBe(400);
      });

      it('should reject a forged field name in search (s)', async () => {
        const query = qb.search({ [forged]: { $notnull: true } }).query();
        const res = await request(server).get('/companies').query(query);
        expect(res.status).toBe(400);
      });

      it('should reject a forged field name in a join condition', async () => {
        const query = qb
          .setJoin({ field: 'users', select: ['id'] })
          .setFilter({ field: `users.${forged}`, operator: 'notnull' })
          .query();
        const res = await request(server).get('/companies').query(query);
        expect(res.status).toBe(400);
      });

      it('should reject a forged field name in sort', async () => {
        const query = qb.sortBy({ field: forged, order: 'ASC' }).query();
        const res = await request(server).get('/companies').query(query);
        expect(res.status).toBe(400);
      });

      it('should still accept a legitimate dotted field name', async () => {
        const query = qb
          .setJoin({ field: 'users', select: ['id'] })
          .setFilter({ field: 'users.id', operator: 'notnull' })
          .query();
        const res = await request(server).get('/companies').query(query);
        expect(res.status).toBe(200);
      });
    });

    describe('#query filter', () => {
      it('should return data with limit', async () => {
        const query = qb.setLimit(4).query();
        const res = await request(server).get('/companies').query(query);
        expect(res.status).toBe(200);
        expect(res.body.length).toBe(4);
        res.body.forEach((e: Company) => {
          expect(e.id).not.toBe(1);
        });
      });
      it('should return with maxLimit', async () => {
        const query = qb.setLimit(7).query();
        const res = await request(server).get('/companies').query(query);
        expect(res.status).toBe(200);
        expect(res.body.length).toBe(5);
      });
      it('should return with filter and or, 1', async () => {
        const query = qb
          .setFilter({ field: 'name', operator: 'notin', value: ['Name2', 'Name3'] })
          .setOr({ field: 'domain', operator: 'cont', value: 5 })
          .query();
        const res = await request(server).get('/companies').query(query);
        expect(res.status).toBe(200);
        expect(res.body.length).toBe(5);
      });
      it('should return with filter and or, 2', async () => {
        const query = qb
          .setFilter({ field: 'name', operator: 'ends', value: 'foo' })
          .setOr({ field: 'name', operator: 'starts', value: 'P' })
          .setOr({ field: 'isActive', operator: 'eq', value: true })
          .query();
        const res = await request(server).get('/projects').query(query);
        expect(res.status).toBe(200);
        expect(res.body.length).toBe(10);
      });
      it('should return with filter and or, 3', async () => {
        const query = qb
          .setOr({ field: 'companyId', operator: 'gt', value: 22 })
          .setFilter({ field: 'companyId', operator: 'gte', value: 6 })
          .setFilter({ field: 'companyId', operator: 'lt', value: 10 })
          .query();
        const res = await request(server).get('/projects').query(query);
        expect(res.status).toBe(200);
        expect(res.body.length).toBe(8);
      });
      it('should return with filter and or, 4', async () => {
        const query = qb
          .setOr({ field: 'companyId', operator: 'in', value: [6, 10] })
          .setOr({ field: 'companyId', operator: 'lte', value: 10 })
          .setFilter({ field: 'isActive', operator: 'eq', value: false })
          .setFilter({ field: 'description', operator: 'notnull' })
          .query();
        const res = await request(server).get('/projects').query(query);
        expect(res.status).toBe(200);
        expect(res.body.length).toBe(10);
      });
      it('should return with filter and or, 5', async () => {
        const query = qb.setOr({ field: 'companyId', operator: 'isnull' }).query();
        const res = await request(server).get('/projects').query(query);
        expect(res.status).toBe(200);
        expect(res.body.length).toBe(0);
      });
      it('should return with filter and or, 6', async () => {
        const query = qb
          .setOr({ field: 'companyId', operator: 'between', value: [1, 5] })
          .query();
        const res = await request(server).get('/projects').query(query);
        expect(res.status).toBe(200);
        expect(res.body.length).toBe(10);
      });
      it('should return with filter, 1', async () => {
        const query = qb.setOr({ field: 'companyId', operator: 'eq', value: 1 }).query();
        const res = await request(server).get('/projects').query(query);
        expect(res.status).toBe(200);
        expect(res.body.length).toBe(2);
      });
    });

    describe('#query join', () => {
      it('should return joined entity, 1', async () => {
        const query = qb.setJoin({ field: 'company', select: ['name'] }).query();
        const res = await request(server).get('/projects/2').query(query);
        expect(res.status).toBe(200);
        expect(res.body.company).toBeDefined();
      });
      it('should return joined entity, 2', async () => {
        const query = qb.setJoin({ field: 'users', select: ['name'] }).query();
        const res = await request(server).get('/companies/2').query(query);
        expect(res.status).toBe(200);
        expect(res.body.users).toBeDefined();
        expect(res.body.users.length).not.toBe(0);
      });
      it('should return joined entity, 3', async () => {
        const query = qb
          .setJoin({
            field: 'user',
            select: ['email'],
            on: [{ field: 'user.id', operator: '$eq', value: 1 }],
          })
          .query();
        const res = await request(server).get('/profiles').query(query);
        expect(res.status).toBe(200);
        expect(res.body.length).not.toBe(0);
        expect(res.body[0].user).toBeDefined();
      });
      it('should apply a join condition with several values, $in', async () => {
        const query = qb
          .setJoin({
            field: 'user',
            select: ['email'],
            on: [{ field: 'user.id', operator: '$in', value: [1, 2] }],
          })
          .query();
        const res = await request(server).get('/profiles').query(query);
        expect(res.status).toBe(200);
        const userIds = res.body.filter((p) => p.user).map((p) => p.user.id);
        expect(userIds).toIncludeSameMembers([1, 2]);
      });
      it('should apply a join condition with several values, $between', async () => {
        const query = qb
          .setJoin({
            field: 'user',
            select: ['email'],
            on: [
              { field: 'user.id', operator: '$between', value: [2, 4] },
              { field: 'user.email', operator: '$notnull' },
            ],
          })
          .query();
        const res = await request(server).get('/profiles').query(query);
        expect(res.status).toBe(200);
        const userIds = res.body.filter((p) => p.user).map((p) => p.user.id);
        expect(userIds).toIncludeSameMembers([2, 3, 4]);
      });
      it('should apply a join condition given without select', async () => {
        const query = qb
          .setJoin({
            field: 'user',
            on: [{ field: 'user.id', operator: '$in', value: [1, 2] }],
          })
          .query();
        const res = await request(server).get('/profiles').query(query);
        expect(res.status).toBe(200);
        const userIds = res.body.filter((p) => p.user).map((p) => p.user.id);
        expect(userIds).toIncludeSameMembers([1, 2]);
      });
      it('should apply a join condition written right after the relation', async () => {
        const res = await request(server)
          .get('/profiles')
          .query({ join: 'user||on[0]=user.id||$eq||1,on[1]=user.email||$notnull' });
        expect(res.status).toBe(200);
        const userIds = res.body.filter((p) => p.user).map((p) => p.user.id);
        expect(userIds).toEqual([1]);
      });
      it('should eager join without selection', async () => {
        const query = qb.search({ 'userCompany.id': { $eq: 1 } }).query();
        const res = await request(server).get('/myusers').query(query);
        // other specs move users to another company, so the expected users are read
        // from the database with a filter on the column itself
        const byColumn = RequestQueryBuilder.create()
          .search({ companyId: { $eq: 1 } })
          .query();
        const expected = await request(server)
          .get('/myusers')
          .query(byColumn)
          .expect(200);
        expect(res.status).toBe(200);
        expect(res.body.length).toBeGreaterThan(0);
        expect(res.body.map((user) => user.id)).toIncludeSameMembers(
          expected.body.map((user) => user.id),
        );
        expect(res.body[0].company).toBeUndefined();
      });
    });

    describe('#query nested join', () => {
      it('should return status 400, 1', async () => {
        const query = qb
          .setJoin({ field: 'company' })
          .setJoin({ field: 'company.projects' })
          .setFilter({
            field: 'company.projects.foo',
            operator: 'excl',
            value: 'invalid',
          })
          .query();
        const res = await request(server).get('/users/1').query(query);
        expect(res.status).toBe(400);
      });
      it('should return status 400, 2', async () => {
        const query = qb
          .setJoin({ field: 'company' })
          .setJoin({ field: 'company.projects' })
          .setFilter({
            field: 'invalid.projects',
            operator: 'excl',
            value: 'invalid',
          })
          .query();
        const res = await request(server).get('/users/1').query(query);
        expect(res.status).toBe(400);
      });
      it('should return status 400, 3', async () => {
        const query = qb
          .setJoin({ field: 'company' })
          .setJoin({ field: 'company.projects' })
          .setFilter({
            field: 'company.foo',
            operator: 'excl',
            value: 'invalid',
          })
          .query();
        const res = await request(server).get('/users/1').query(query);
        expect(res.status).toBe(400);
      });
      it('should return status 200', async () => {
        const query = qb
          .setJoin({ field: 'company' })
          .setJoin({ field: 'company.projectsinvalid' })
          .query();
        const res = await request(server).get('/users/1').query(query);
        expect(res.status).toBe(200);
      });
      it('should return joined entity, 1', async () => {
        const query = qb
          .setFilter({ field: 'company.name', operator: 'excl', value: 'invalid' })
          .setJoin({ field: 'company' })
          .setJoin({ field: 'company.projects' })
          .query();
        const res = await request(server).get('/users/1').query(query);
        expect(res.status).toBe(200);
        expect(res.body.company).toBeDefined();
        expect(res.body.company.projects).toBeDefined();
      });
      it('should return joined entity, 2', async () => {
        const query = qb
          .setFilter({ field: 'company.projects.id', operator: 'notnull' })
          .setJoin({ field: 'company' })
          .setJoin({ field: 'company.projects' })
          .query();
        const res = await request(server).get('/users/1').query(query);
        expect(res.status).toBe(200);
        expect(res.body.company).toBeDefined();
        expect(res.body.company.projects).toBeDefined();
      });
      it('should return joined entity with alias', async () => {
        const query = qb
          .setFilter({ field: 'pr.id', operator: 'notnull' })
          .setJoin({ field: 'company' })
          .setJoin({ field: 'company.projects' })
          .query();
        const res = await request(server).get('/users2/1').query(query);
        expect(res.status).toBe(200);
        expect(res.body.company).toBeDefined();
        expect(res.body.company.projects).toBeDefined();
      });
      it('should return joined entity with ManyToMany pivot table', async () => {
        const query = qb
          .setJoin({ field: 'users' })
          .setJoin({ field: 'userProjects' })
          .query();
        const res = await request(server).get('/projects/1').query(query);
        expect(res.status).toBe(200);
        expect(res.body.users).toBeDefined();
        expect(res.body.users.length).toBe(2);
        expect(res.body.users[0].id).toBe(1);
        expect(res.body.userProjects).toBeDefined();
        expect(res.body.userProjects.length).toBe(2);
        expect(res.body.userProjects[0].review).toBe('User project 1 1');
      });
    });

    describe('#query composite key join', () => {
      it('should return joined relation', async () => {
        const query = qb.setJoin({ field: 'userLicenses' }).query();
        const res = await request(server).get('/users/1').query(query);
        expect(res.status).toBe(200);
        expect(res.body.userLicenses).toBeDefined();
      });
    });

    describe('#sort', () => {
      it('should sort by field', async () => {
        const query = qb.sortBy({ field: 'id', order: 'DESC' }).query();
        const res = await request(server).get('/users').query(query).expect(200);
        expect(res.body[1].id).toBeLessThan(res.body[0].id);
      });

      it('should sort by nested field, 1', async () => {
        const query = qb
          .setFilter({ field: 'company.id', operator: 'notnull' })
          .setJoin({ field: 'company' })
          .sortBy({ field: 'company.id', order: 'DESC' })
          .query();
        const res = await request(server).get('/users').query(query).expect(200);
        expect(res.body[res.body.length - 1].company.id).toBeLessThan(
          res.body[0].company.id,
        );
      });

      it('should sort by nested field, 2', async () => {
        const query = qb
          .setFilter({ field: 'id', operator: 'eq', value: 1 })
          .setFilter({ field: 'company.id', operator: 'notnull' })
          .setFilter({ field: 'projects.id', operator: 'notnull' })
          .setJoin({ field: 'company' })
          .setJoin({ field: 'company.projects' })
          .sortBy({ field: 'projects.id', order: 'DESC' })
          .query();
        const res = await request(server).get('/users').query(query).expect(200);
        expect(res.body[0].company.projects[1].id).toBeLessThan(
          res.body[0].company.projects[0].id,
        );
      });

      it('should sort by nested field, 3', async () => {
        const query = qb
          .setFilter({ field: 'id', operator: 'eq', value: 1 })
          .setFilter({ field: 'company.id', operator: 'notnull' })
          .setFilter({ field: 'projects.id', operator: 'notnull' })
          .setJoin({ field: 'company' })
          .setJoin({ field: 'company.projects' })
          .sortBy({ field: 'company.projects.id', order: 'DESC' })
          .query();
        const res = await request(server).get('/users').query(query).expect(200);
        expect(res.body[0].company.projects[1].id).toBeLessThan(
          res.body[0].company.projects[0].id,
        );
      });

      it('should throw 400 if SQL injection has been detected', async () => {
        const query = qb
          .sortBy({
            field: ' ASC; SELECT CAST( version() AS INTEGER); --',
            order: 'DESC',
          })
          .query();

        const res = await request(server).get('/companies').query(query);
        expect(res.status).toBe(400);
      });
    });

    describe('#search', () => {
      const projects2 = () => request(server).get('/projects2');
      const projects3 = () => request(server).get('/projects3');
      const projects4 = () => request(server).get('/projects4');

      it('should return with search, 1', async () => {
        const query = qb.search({ id: 1 }).query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(1);
      });
      it('should return with search, 2', async () => {
        const query = qb.search({ id: 1, name: 'Project1' }).query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(1);
      });
      it('should return with search, 3', async () => {
        const query = qb.search({ id: 1, name: { $eq: 'Project1' } }).query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(1);
      });
      it('should return with search, 4', async () => {
        const query = qb.search({ name: { $eq: 'Project1' } }).query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(1);
      });
      it('should return with search, 5', async () => {
        const query = qb.search({ id: { $notnull: true, $eq: 1 } }).query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(1);
      });
      it('should return with search, 6', async () => {
        const query = qb.search({ id: { $or: { $isnull: true, $eq: 1 } } }).query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(1);
      });
      it('should return with search, 7', async () => {
        const query = qb.search({ id: { $or: { $eq: 1 } } }).query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(1);
      });
      it('should return with search, 8', async () => {
        const query = qb
          .search({ id: { $notnull: true, $or: { $eq: 1, $in: [30, 31] } } })
          .query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(1);
      });
      it('should return with search, 9', async () => {
        const query = qb.search({ id: { $notnull: true, $or: { $eq: 1 } } }).query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(1);
      });
      it('should return with search, 10', async () => {
        const query = qb.search({ id: null }).query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(0);
      });
      it('should return with search, 11', async () => {
        const query = qb
          .search({ $and: [{ id: { $notin: [5, 6, 7, 8, 9, 10] } }, { isActive: true }] })
          .query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(4);
      });
      it('should return with search, 12', async () => {
        const query = qb
          .search({ $and: [{ id: { $notin: [5, 6, 7, 8, 9, 10] } }] })
          .query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(14);
      });
      it('should return with search, 13', async () => {
        const query = qb.search({ $or: [{ id: 54 }] }).query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(0);
      });
      it('should return with search, 14', async () => {
        const query = qb
          .search({ $or: [{ id: 54 }, { id: 33 }, { id: { $in: [1, 2] } }] })
          .query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(2);
        expect(res.body[0].id).toBe(1);
        expect(res.body[1].id).toBe(2);
      });
      it('should return with search, 15', async () => {
        const query = qb.search({ $or: [{ id: 54 }], name: 'Project1' }).query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(0);
      });
      it('should return with search, 16', async () => {
        const query = qb
          .search({ $or: [{ isActive: false }, { id: 3 }], name: 'Project3' })
          .query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(3);
      });
      it('should return with search, 17', async () => {
        const query = qb
          .search({ $or: [{ isActive: false }, { id: { $eq: 3 } }], name: 'Project3' })
          .query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(3);
      });
      it('should return with search, 18', async () => {
        const query = qb
          .search({
            $or: [{ isActive: false }, { id: { $eq: 3 } }],
            name: { $eq: 'Project3' },
          })
          .query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(3);
      });
      it('should return with search, 19', async () => {
        const query = qb
          .search({
            $and: [
              { name: { $notnull: true } },
              {
                $not: [{ $and: [{ isActive: false }, { id: { $ne: 3 } }] }],
              },
              { name: { $eq: 'Project3' } },
              {
                $or: [{ isActive: false }, { id: { $eq: 3 } }],
              },
            ],
          })
          .query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(3);
      });
      it('should return with search, 20', async () => {
        const query = qb
          .search({
            $not: [{ id: { $in: [5, 6, 7, 8, 9, 10] } }, { name: { $notnull: true } }],
          })
          .query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(14);
      });
      it('should return with search, 21', async () => {
        const query = qb
          .search({
            name: { $eq: 'Project1' },
            companyId: { $or: { $notnull: true, $eq: 1 } },
          })
          .query();
        const res = await projects2().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(1);
      });
      it('should return with default filter, 1', async () => {
        const query = qb.search({ name: 'Project11' }).query();
        const res = await projects3().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(11);
      });
      it('should return with default filter, 2', async () => {
        const query = qb.search({ name: 'Project1' }).query();
        const res = await projects3().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(0);
      });
      it('should return with default filter, 3', async () => {
        const query = qb.search({ name: 'Project2' }).query();
        const res = await projects4().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].id).toBe(2);
      });
      it('should return with default filter, 4', async () => {
        const query = qb.search({ name: 'Project11' }).query();
        const res = await projects4().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(0);
      });
      it('should return with $eqL search operator', async () => {
        const query = qb.search({ name: { $eqL: 'project1' } }).query();
        const res = await projects4().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
      });
      it('should return with $neL search operator', async () => {
        const query = qb.search({ name: { $neL: 'project1' } }).query();
        const res = await projects4().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(9);
      });
      it('should return with $startsL search operator', async () => {
        const query = qb.search({ email: { $startsL: '2' } }).query();
        const res = await request(server).get('/users').query(query).expect(200);
        expect(res.body).toBeArrayOfSize(3);
      });
      it('should return with $endsL search operator', async () => {
        const query = qb.search({ domain: { $endsL: 'AiN10' } }).query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body).toBeArrayOfSize(1);
        expect(res.body[0].domain).toBe('Domain10');
      });
      it('should return with $contL search operator', async () => {
        const query = qb.search({ email: { $contL: '1@' } }).query();
        const res = await request(server).get('/users').query(query).expect(200);
        expect(res.body).toBeArrayOfSize(3);
      });
      it('should return with $exclL search operator', async () => {
        const query = qb.search({ email: { $exclL: '1@' } }).query();
        const res = await request(server).get('/users').query(query).expect(200);
        expect(res.body).toBeArrayOfSize(18);
      });
      it('should return with $inL search operator', async () => {
        const query = qb.search({ name: { $inL: ['name2', 'name3'] } }).query();
        const res = await request(server).get('/companies').query(query).expect(200);
        expect(res.body).toBeArrayOfSize(2);
      });
      it('should return with $notinL search operator', async () => {
        const query = qb
          .search({ name: { $notinL: ['project7', 'project8', 'project9'] } })
          .query();
        const res = await projects4().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(7);
      });
      it('should return with custom $customEqual search operator', async () => {
        const query = qb.search({ name: { $customEqual: 'Project7' } }).query();
        const res = await projects4().query(query).expect(200);
        expect(res.body[0].id).toBe(7);
      });
      it('should return with custom $customArrayIn search operator', async () => {
        const query = qb
          .search({ name: { $customArrayIn: ['Project7', 'Project8', 'Project9'] } })
          .query();
        const res = await projects4().query(query).expect(200);
        expect(res.body).toBeArrayOfSize(3);
      });
      it("should throw an exception if custom search operator doesn't exist", async () => {
        const query = qb
          .search({ name: { $inexistentOperator: ['project7', 'project8', 'project9'] } })
          .query();
        const res = projects4().query(query).expect(500);
      });
      it('should search by display column name, but use dbName in sql query', async () => {
        const query = qb.search({ revisionId: 2 }).query();
        const res = await request(server).get('/notes').query(query).expect(200);
        expect(res.body).toBeArrayOfSize(2);
        expect(res.body[0].revisionId).toBe(2);
        expect(res.body[1].revisionId).toBe(2);
      });
    });

    describe('#update', () => {
      it('should update company id of project', async () => {
        await request(server).patch('/projects/18').send({ companyId: 10 }).expect(200);

        const modified = await request(server).get('/projects/18').expect(200);

        expect(modified.body.companyId).toBe(10);
      });
    });
  });
});
