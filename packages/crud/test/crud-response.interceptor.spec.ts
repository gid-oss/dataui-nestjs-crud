import { Controller, Get, INestApplication, UseInterceptors } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Exclude } from 'class-transformer';
import * as request from 'supertest';

import { Crud } from '../src/decorators';
import { CrudResponseInterceptor } from '../src/interceptors';
import { TestService } from './__fixture__/services';

// tslint:disable:max-classes-per-file
describe('#crud', () => {
  describe('#response interceptor', () => {
    let app: INestApplication;
    let server: any;

    class Model {
      id: number;

      @Exclude()
      secret: string;
    }

    const createModel = (): Model => {
      const model = new Model();
      model.id = 1;
      model.secret = 'secret';
      return model;
    };

    @UseInterceptors(CrudResponseInterceptor)
    @Controller('plain')
    class PlainController {
      @Get('object')
      object() {
        return { id: 1, name: 'name' };
      }

      @Get('instance')
      instance() {
        return createModel();
      }

      @Get('array')
      array() {
        return [{ id: 1 }, { id: 2 }];
      }

      @Get('string')
      string() {
        return 'value';
      }
    }

    @Crud({ model: { type: Model } })
    @Controller('crud')
    class CrudCtrl {
      constructor(public service: TestService<Model>) {}

      @UseInterceptors(CrudResponseInterceptor)
      @Get('custom/route')
      custom() {
        return createModel();
      }
    }

    beforeAll(async () => {
      const fixture = await Test.createTestingModule({
        controllers: [PlainController, CrudCtrl],
        providers: [TestService],
      }).compile();

      app = fixture.createNestApplication();

      await app.init();
      server = app.getHttpServer();
    });

    afterAll(async () => {
      await app.close();
    });

    describe('#on a controller without @Crud', () => {
      it('should return a plain object as is', async () => {
        const res = await request(server).get('/plain/object').expect(200);
        expect(res.body).toEqual({ id: 1, name: 'name' });
      });

      it('should serialize a class instance', async () => {
        const res = await request(server).get('/plain/instance').expect(200);
        expect(res.body).toEqual({ id: 1 });
      });

      it('should return an array as is', async () => {
        const res = await request(server).get('/plain/array').expect(200);
        expect(res.body).toEqual([{ id: 1 }, { id: 2 }]);
      });

      it('should return a string as is', async () => {
        const res = await request(server).get('/plain/string').expect(200);
        expect(res.text).toBe('value');
      });
    });

    describe('#on a custom route of a @Crud controller', () => {
      it('should serialize a class instance', async () => {
        const res = await request(server).get('/crud/custom/route').expect(200);
        expect(res.body).toEqual({ id: 1 });
      });
    });
  });
});
