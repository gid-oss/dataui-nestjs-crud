import { RequestQueryParser } from '@dataui/crud-request';

import { CrudRequestInterceptor } from '../src/interceptors';

describe('#crud', () => {
  describe('#interceptor getAuth', () => {
    let interceptor: CrudRequestInterceptor;
    let parser: RequestQueryParser;

    beforeEach(() => {
      interceptor = new CrudRequestInterceptor();
      parser = RequestQueryParser.create();
    });

    it('should return an empty object without auth options', () => {
      const auth = interceptor.getAuth(parser, {}, { user: { id: 1 } });
      expect(auth).toEqual({});
      expect(parser.authPersist).toBeUndefined();
      expect(parser.classTransformOptions).toBeUndefined();
    });

    describe('#auth object', () => {
      it('should set the auth object from the request property', () => {
        const user = { id: 1 };
        const auth = interceptor.getAuth(
          parser,
          { auth: { property: 'user' } },
          { user },
        );
        expect(auth.auth).toBe(user);
      });

      it('should set a primitive value from the request property', () => {
        const auth = interceptor.getAuth(
          parser,
          { auth: { property: 'user' } },
          { user: 'user-token' },
        );
        expect(auth.auth).toBe('user-token');
      });

      it('should not set an empty object', () => {
        const auth = interceptor.getAuth(
          parser,
          { auth: { property: 'user' } },
          { user: {} },
        );
        expect(auth.auth).toBeUndefined();
      });

      it('should not set a missing request property', () => {
        const auth = interceptor.getAuth(parser, { auth: { property: 'user' } }, {});
        expect(auth.auth).toBeUndefined();
      });

      it('should not set the auth object without a property', () => {
        const auth = interceptor.getAuth(parser, { auth: {} }, { user: { id: 1 } });
        expect(auth.auth).toBeUndefined();
      });
    });

    describe('#filter and or', () => {
      it('should call filter with the request property', () => {
        const user = { id: 1 };
        const filter = jest.fn((u) => ({ userId: u.id }));
        const auth = interceptor.getAuth(
          parser,
          { auth: { property: 'user', filter } },
          { user },
        );
        expect(filter).toHaveBeenCalledWith(user);
        expect(auth.filter).toEqual({ userId: 1 });
        expect(auth.or).toBeUndefined();
      });

      it('should call filter with the request without a property', () => {
        const req = { user: { id: 1 } };
        const filter = jest.fn(() => ({ id: 1 }));
        interceptor.getAuth(parser, { auth: { filter } }, req);
        expect(filter).toHaveBeenCalledWith(req);
      });

      it('should call or with the request property', () => {
        const user = { id: 1 };
        const or = jest.fn((u) => ({ ownerId: u.id }));
        const auth = interceptor.getAuth(
          parser,
          { auth: { property: 'user', or } },
          { user },
        );
        expect(or).toHaveBeenCalledWith(user);
        expect(auth.or).toEqual({ ownerId: 1 });
        expect(auth.filter).toBeUndefined();
      });

      it('should ignore filter when or returns a condition', () => {
        const filter = jest.fn(() => ({ id: 1 }));
        const auth = interceptor.getAuth(
          parser,
          { auth: { or: () => ({ id: 2 }), filter } },
          {},
        );
        expect(filter).not.toHaveBeenCalled();
        expect(auth.or).toEqual({ id: 2 });
        expect(auth.filter).toBeUndefined();
      });

      it('should use filter when or returns nothing', () => {
        const auth = interceptor.getAuth(
          parser,
          { auth: { or: () => undefined, filter: () => ({ id: 1 }) } },
          {},
        );
        expect(auth.or).toBeUndefined();
        expect(auth.filter).toEqual({ id: 1 });
      });

      it('should set an empty filter when filter returns nothing', () => {
        const auth = interceptor.getAuth(
          parser,
          { auth: { filter: () => undefined } },
          {},
        );
        expect(auth.filter).toEqual({});
      });
    });

    describe('#persist', () => {
      it('should set the persisted values on the parser', () => {
        const user = { id: 1 };
        const persist = jest.fn((u) => ({ userId: u.id }));
        interceptor.getAuth(parser, { auth: { property: 'user', persist } }, { user });
        expect(persist).toHaveBeenCalledWith(user);
        expect(parser.authPersist).toEqual({ userId: 1 });
      });

      it('should leave the persisted values unset without a persist function', () => {
        interceptor.getAuth(parser, { auth: { property: 'user' } }, { user: { id: 1 } });
        expect(parser.authPersist).toBeUndefined();
      });
    });

    describe('#class transform options', () => {
      it('should set empty options without functions', () => {
        interceptor.getAuth(parser, { auth: {} }, {});
        expect(parser.classTransformOptions).toEqual({});
      });

      it('should set the options returned by classTransformOptions', () => {
        const user = { id: 1 };
        const classTransformOptions = jest.fn(() => ({
          groups: ['a'],
          excludePrefixes: ['_'],
        }));
        interceptor.getAuth(
          parser,
          { auth: { property: 'user', classTransformOptions } },
          { user },
        );
        expect(classTransformOptions).toHaveBeenCalledWith(user);
        expect(parser.classTransformOptions).toEqual({
          groups: ['a'],
          excludePrefixes: ['_'],
        });
      });

      it('should set the groups returned by groups', () => {
        const req = { user: { id: 1 } };
        const groups = jest.fn(() => ['b']);
        interceptor.getAuth(parser, { auth: { groups } }, req);
        expect(groups).toHaveBeenCalledWith(req);
        expect(parser.classTransformOptions).toEqual({ groups: ['b'] });
      });

      it('should let groups override the groups of classTransformOptions', () => {
        interceptor.getAuth(
          parser,
          {
            auth: {
              classTransformOptions: () => ({ groups: ['a'], excludePrefixes: ['_'] }),
              groups: () => ['b'],
            },
          },
          {},
        );
        expect(parser.classTransformOptions).toEqual({
          groups: ['b'],
          excludePrefixes: ['_'],
        });
      });
    });
  });
});
