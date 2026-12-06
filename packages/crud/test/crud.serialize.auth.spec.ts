import {
  CanActivate,
  Controller,
  ExecutionContext,
  INestApplication,
  Injectable,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Expose } from 'class-transformer';
import * as request from 'supertest';

import { Crud, CrudAuth } from '../src/decorators';
import { TestService } from './__fixture__/services';

// tslint:disable:max-classes-per-file
describe('#crud', () => {
  describe('#serialize with auth options', () => {
    let app: INestApplication;
    let server: any;

    const GROUPS_HEADER = 'x-groups';
    const parseGroups = (value: string): string[] => (value ? value.split(',') : []);

    class SecretModel {
      id: number;

      @Expose({ groups: ['admin'] })
      secret: string;

      @Expose({ groups: ['member', 'admin'] })
      nickname: string;
    }

    const createModel = (id: number): SecretModel => {
      const model = new SecretModel();
      model.id = id;
      model.secret = `secret${id}`;
      model.nickname = `nickname${id}`;
      return model;
    };

    @Injectable()
    class SecretService extends TestService<SecretModel> {
      async getOne(): Promise<any> {
        return createModel(1);
      }
      async getMany(): Promise<any> {
        return [createModel(1), createModel(2)];
      }
    }

    @Injectable()
    class AuthGuardMock implements CanActivate {
      canActivate(ctx: ExecutionContext): boolean {
        const req = ctx.switchToHttp().getRequest();
        req.user = { groups: parseGroups(req.headers[GROUPS_HEADER]) };
        return true;
      }
    }

    // options are built from the property of the request
    @Crud({ model: { type: SecretModel } })
    @CrudAuth({
      property: 'user',
      classTransformOptions: (user) => ({ groups: user.groups }),
    })
    @Controller('by-user-options')
    class ByUserOptionsController {
      constructor(public service: SecretService) {}
    }

    // groups are built from the property of the request
    @Crud({ model: { type: SecretModel } })
    @CrudAuth({
      property: 'user',
      groups: (user) => user.groups,
    })
    @Controller('by-user-groups')
    class ByUserGroupsController {
      constructor(public service: SecretService) {}
    }

    // without a property, the functions receive the request itself
    @Crud({ model: { type: SecretModel } })
    @CrudAuth({
      classTransformOptions: (req) => ({
        groups: parseGroups(req.headers[GROUPS_HEADER]),
      }),
    })
    @Controller('by-request-options')
    class ByRequestOptionsController {
      constructor(public service: SecretService) {}
    }

    @Crud({ model: { type: SecretModel } })
    @CrudAuth({
      groups: (req) => parseGroups(req.headers[GROUPS_HEADER]),
    })
    @Controller('by-request-groups')
    class ByRequestGroupsController {
      constructor(public service: SecretService) {}
    }

    // groups takes precedence over the groups of classTransformOptions
    @Crud({ model: { type: SecretModel } })
    @CrudAuth({
      property: 'user',
      classTransformOptions: () => ({ groups: ['admin'] }),
      groups: (user) => user.groups,
    })
    @Controller('groups-override')
    class GroupsOverrideController {
      constructor(public service: SecretService) {}
    }

    // no auth functions: no group is applied
    @Crud({ model: { type: SecretModel } })
    @CrudAuth({ property: 'user' })
    @Controller('no-functions')
    class NoFunctionsController {
      constructor(public service: SecretService) {}
    }

    beforeAll(async () => {
      const fixture = await Test.createTestingModule({
        controllers: [
          ByUserOptionsController,
          ByUserGroupsController,
          ByRequestOptionsController,
          ByRequestGroupsController,
          GroupsOverrideController,
          NoFunctionsController,
        ],
        providers: [{ provide: APP_GUARD, useClass: AuthGuardMock }, SecretService],
      }).compile();

      app = fixture.createNestApplication();

      await app.init();
      server = app.getHttpServer();
    });

    afterAll(async () => {
      await app.close();
    });

    const routes = [
      'by-user-options',
      'by-user-groups',
      'by-request-options',
      'by-request-groups',
    ];

    routes.forEach((route) => {
      describe(`#${route}`, () => {
        it('should expose all the fields of the groups of an admin', async () => {
          const res = await request(server)
            .get(`/${route}/1`)
            .set(GROUPS_HEADER, 'admin')
            .expect(200);
          expect(res.body).toEqual({ id: 1, secret: 'secret1', nickname: 'nickname1' });
        });

        it('should expose only the fields of the groups of a member', async () => {
          const res = await request(server)
            .get(`/${route}/1`)
            .set(GROUPS_HEADER, 'member')
            .expect(200);
          expect(res.body).toEqual({ id: 1, nickname: 'nickname1' });
        });

        it('should hide the grouped fields without a group', async () => {
          const res = await request(server).get(`/${route}/1`).expect(200);
          expect(res.body).toEqual({ id: 1 });
        });

        it('should apply the groups to every item of a list', async () => {
          const res = await request(server)
            .get(`/${route}`)
            .set(GROUPS_HEADER, 'member')
            .expect(200);
          expect(res.body).toEqual([
            { id: 1, nickname: 'nickname1' },
            { id: 2, nickname: 'nickname2' },
          ]);
        });
      });
    });

    describe('#groups-override', () => {
      it('should use groups instead of the groups of classTransformOptions', async () => {
        const res = await request(server)
          .get('/groups-override/1')
          .set(GROUPS_HEADER, 'member')
          .expect(200);
        expect(res.body).toEqual({ id: 1, nickname: 'nickname1' });
      });
    });

    describe('#no-functions', () => {
      it('should hide the grouped fields', async () => {
        const res = await request(server)
          .get('/no-functions/1')
          .set(GROUPS_HEADER, 'admin')
          .expect(200);
        expect(res.body).toEqual({ id: 1 });
      });
    });
  });
});
