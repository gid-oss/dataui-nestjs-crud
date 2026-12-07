// tslint:disable:max-classes-per-file no-empty
import 'reflect-metadata';

const CONSTANTS_PATH = '@nestjs/common/constants';

const loadHelper = async (constants?: (actual: any) => any) => {
  vi.resetModules();
  if (constants) {
    const actual = await vi.importActual<any>(CONSTANTS_PATH);
    vi.doMock(CONSTANTS_PATH, () => constants({ ...actual }));
  }
  try {
    const { R } = await import('../src/crud/reflection.helper');
    return R as any;
  } finally {
    vi.doUnmock(CONSTANTS_PATH);
  }
};

describe('#crud', () => {
  describe('#reflection helper', () => {
    describe('#set and get', () => {
      let R: any;

      beforeAll(async () => {
        R = await loadHelper();
      });

      it('should set and get metadata on a class', () => {
        class Target {}
        R.set('key', 'value', Target);
        expect(R.get('key', Target)).toBe('value');
      });

      it('should set and get metadata on a property', () => {
        class Target {
          method() {}
        }
        R.set('key', 'value', Target.prototype, 'method');
        expect(R.get('key', Target.prototype, 'method')).toBe('value');
        expect(R.get('key', Target.prototype)).toBeUndefined();
      });
    });

    describe('#createCustomRouteArg', () => {
      it('should build the key with the constant of the installed Nest version', async () => {
        const R = await loadHelper();
        const actual = await vi.importActual<any>(CONSTANTS_PATH);
        const marker =
          actual.CUSTOM_ROUTE_AGRS_METADATA || actual.CUSTOM_ROUTE_ARGS_METADATA;
        const arg = R.createCustomRouteArg('param', 1, [], 'data');
        expect(marker).toBeString();
        expect(arg).toEqual({
          [`param${marker}:1`]: {
            index: 1,
            factory: expect.any(Function),
            data: 'data',
            pipes: [],
          },
        });
      });

      it('should use the misspelled constant of older Nest versions', async () => {
        const R = await loadHelper((actual) => ({
          ...actual,
          CUSTOM_ROUTE_AGRS_METADATA: '__old__',
          CUSTOM_ROUTE_ARGS_METADATA: '__new__',
        }));
        expect(Object.keys(R.createCustomRouteArg('param', 0))).toEqual([
          'param__old__:0',
        ]);
      });

      it('should fall back to the renamed constant of newer Nest versions', async () => {
        const R = await loadHelper((actual) => {
          // a Vitest mock throws on a missing export, so the old name is set to undefined
          return {
            ...actual,
            CUSTOM_ROUTE_AGRS_METADATA: undefined,
            CUSTOM_ROUTE_ARGS_METADATA: '__new__',
          };
        });
        expect(Object.keys(R.createCustomRouteArg('param', 0))).toEqual([
          'param__new__:0',
        ]);
      });

      it('should read the value from the request', async () => {
        const R = await loadHelper();
        const arg = R.createCustomRouteArg('param', 0);
        const { factory } = arg[Object.keys(arg)[0]];
        const req = { param: 'value' };
        const ctx = { switchToHttp: () => ({ getRequest: () => req }) };
        expect(factory(undefined, ctx)).toBe('value');
      });
    });
  });
});
