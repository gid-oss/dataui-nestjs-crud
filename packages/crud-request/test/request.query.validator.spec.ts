import { RequestQueryException } from '@dataui/crud-request';
import {
  validateComparisonOperator,
  validateCondition,
  validateFields,
  validateJoin,
  validateNaturalNumber,
  validateNumeric,
  validateParamOption,
  validateSort,
  validateUUID,
} from '../src/request-query.validator';
import { ParamsOptions } from '../src/interfaces';
import { QueryFilter } from '../src/types';

describe('#request-query', () => {
  describe('#validator', () => {
    describe('#validateUUID', () => {
      const uuid = 'cf0917fc-af7d-11e9-a2a3-2a2ae2dbcce4';
      const uuidV4 = '6650aad9-29bd-4601-b9b1-543a7a2d2d54';
      const invalid = 'invalid-uuid';

      it('should throw an error', () => {
        expect(validateUUID.bind(validateUUID, invalid)).toThrow();
      });
      it('should pass, 1', () => {
        expect(validateUUID(uuid, '')).toBeUndefined();
      });
      it('should pass, 2', () => {
        expect(validateUUID(uuidV4, '')).toBeUndefined();
      });
    });

    describe('#validateComparisonOperator', () => {
      it('should pass with common validator', () => {
        const withCustom = validateComparisonOperator('gt', {});
        const withoutCustom = validateComparisonOperator('gt');
        expect(withCustom).toBeUndefined();
        expect(withoutCustom).toBeUndefined();
      });
      it('should pass with defined custom validator', () => {
        const withCustom = validateComparisonOperator('definedCustom', {
          definedCustom: {},
        });
        expect(withCustom).toBeUndefined();
      });
      it('should not pass with undefined custom validator', () => {
        expect(validateComparisonOperator.bind(this, 'undefinedCustom')).toThrowError(
          RequestQueryException,
        );
      });
    });

    describe('#validateFields', () => {
      it('should throw when fields is not an array of strings', () => {
        expect(() => validateFields('foo' as any)).toThrowError(RequestQueryException);
        expect(() => validateFields([] as any)).toThrowError(RequestQueryException);
        expect(() => validateFields(['foo', 1] as any)).toThrowError(
          RequestQueryException,
        );
      });
      it('should pass with an array of strings', () => {
        expect(validateFields(['foo', 'bar'])).toBeUndefined();
      });
    });

    describe('#validateCondition', () => {
      it('should throw when the condition is not an object', () => {
        expect(() => validateCondition('foo' as any, 'filter', {})).toThrowError(
          'Invalid field type in filter condition. String expected',
        );
      });
      it('should throw when the field is not a full string', () => {
        expect(() =>
          validateCondition({ field: '', operator: '$eq' }, 'or', {}),
        ).toThrowError('Invalid field type in or condition. String expected');
        expect(() =>
          validateCondition({ field: 1, operator: '$eq' } as any, 'search', {}),
        ).toThrowError('Invalid field type in search condition. String expected');
      });
      it('should throw when the operator is unknown', () => {
        expect(() =>
          validateCondition({ field: 'foo', operator: 'unknown' }, 'filter', {}),
        ).toThrowError(RequestQueryException);
      });
      it('should pass with a known operator', () => {
        expect(
          validateCondition({ field: 'foo', operator: '$eq' }, 'filter', {}),
        ).toBeUndefined();
        expect(
          validateCondition({ field: 'foo', operator: 'eq' }, 'filter', {}),
        ).toBeUndefined();
      });
      it('should pass with a custom operator', () => {
        expect(
          validateCondition({ field: 'foo', operator: 'custom' }, 'filter', {
            custom: {},
          }),
        ).toBeUndefined();
      });
    });

    describe('#validateJoin', () => {
      it('should throw when join is not an object', () => {
        expect(() => validateJoin('foo' as any)).toThrowError(
          'Invalid join field. String expected',
        );
      });
      it('should throw when the field is not a full string', () => {
        expect(() => validateJoin({ field: '' })).toThrowError(
          'Invalid join field. String expected',
        );
        expect(() => validateJoin({ field: 1 } as any)).toThrowError(
          'Invalid join field. String expected',
        );
      });
      it('should throw when select is not an array of strings', () => {
        expect(() => validateJoin({ field: 'foo', select: 'bar' as any })).toThrowError(
          'Invalid join select. Array of strings expected',
        );
        expect(() => validateJoin({ field: 'foo', select: [] })).toThrowError(
          'Invalid join select. Array of strings expected',
        );
      });
      it('should pass with a field only', () => {
        expect(validateJoin({ field: 'foo' })).toBeUndefined();
      });
      it('should pass with a field and select', () => {
        expect(validateJoin({ field: 'foo', select: ['bar'] })).toBeUndefined();
      });
      it('should pass with an empty on clause', () => {
        expect(validateJoin({ field: 'foo', on: [] })).toBeUndefined();
      });
      it('should throw when on is not an array', () => {
        expect(() => validateJoin({ field: 'foo', on: 'bar' as any })).toThrowError(
          RequestQueryException,
        );
        expect(() => validateJoin({ field: 'foo', on: {} as any })).toThrowError(
          'Invalid join on. Array of conditions expected',
        );
        expect(() =>
          validateJoin({ field: 'foo', on: null as unknown as QueryFilter[] }),
        ).toThrowError('Invalid join on. Array of conditions expected');
      });
      it('should throw when a condition of the on clause is invalid', () => {
        expect(() =>
          validateJoin({ field: 'foo', on: [{ field: '', operator: '$eq' }] }),
        ).toThrowError('Invalid field type in filter condition. String expected');
        expect(() =>
          validateJoin({
            field: 'foo',
            on: [
              { field: 'foo.bar', operator: '$eq', value: 1 },
              { field: 'foo.baz', operator: 'unknown' },
            ],
          }),
        ).toThrowError(RequestQueryException);
      });
      it('should pass with a valid on clause', () => {
        expect(
          validateJoin({
            field: 'foo',
            on: [{ field: 'foo.bar', operator: '$eq', value: 1 }],
          }),
        ).toBeUndefined();
      });
    });

    describe('#validateSort', () => {
      it('should throw when sort is not an object', () => {
        expect(() => validateSort('foo' as any)).toThrowError(
          'Invalid sort field. String expected',
        );
      });
      it('should throw when the field is not a full string', () => {
        expect(() => validateSort({ field: '', order: 'ASC' })).toThrowError(
          'Invalid sort field. String expected',
        );
      });
      it('should throw when the order is invalid', () => {
        expect(() => validateSort({ field: 'foo', order: 'asc' as any })).toThrowError(
          'Invalid sort order. ASC,DESC expected',
        );
        expect(() => validateSort({ field: 'foo' } as any)).toThrowError(
          'Invalid sort order. ASC,DESC expected',
        );
      });
      it('should pass with ASC and DESC', () => {
        expect(validateSort({ field: 'foo', order: 'ASC' })).toBeUndefined();
        expect(validateSort({ field: 'foo', order: 'DESC' })).toBeUndefined();
      });
    });

    describe('#validateNumeric', () => {
      it('should throw when the value is not a number', () => {
        expect(() => validateNumeric('1' as any, 'limit')).toThrowError(
          'Invalid limit. Number expected',
        );
        expect(() => validateNumeric(NaN, 'page')).toThrowError(
          'Invalid page. Number expected',
        );
        expect(() =>
          validateNumeric(undefined as unknown as number, 'offset'),
        ).toThrowError('Invalid offset. Number expected');
      });
      it('should pass with a number', () => {
        expect(validateNumeric(0, 'offset')).toBeUndefined();
        expect(validateNumeric(10, 'limit')).toBeUndefined();
      });
    });

    describe('#validateNaturalNumber', () => {
      it('should throw when the value is not a number', () => {
        expect(() => validateNaturalNumber('1' as any, 'limit')).toThrowError(
          'Invalid limit. Number expected',
        );
      });
      it.each([-1, -0.5, 1.5, Number.MAX_SAFE_INTEGER + 1])(
        'should throw on %s',
        (value) => {
          expect(() => validateNaturalNumber(value, 'limit')).toThrowError(
            'Invalid limit. Non-negative integer expected',
          );
        },
      );
      it('should pass with zero or a positive integer', () => {
        expect(validateNaturalNumber(0, 'offset')).toBeUndefined();
        expect(validateNaturalNumber(10, 'limit')).toBeUndefined();
        expect(validateNaturalNumber(Number.MAX_SAFE_INTEGER, 'page')).toBeUndefined();
      });
    });

    describe('#validateParamOption', () => {
      it('should throw when options is not an object', () => {
        expect(() =>
          validateParamOption(undefined as unknown as ParamsOptions, 'id'),
        ).toThrowError('Invalid param id. Invalid crud options');
      });
      it('should throw when the option is missing', () => {
        expect(() => validateParamOption({}, 'id')).toThrowError(
          'Invalid param option in Crud',
        );
      });
      it('should throw when the option has no field or no type', () => {
        expect(() => validateParamOption({ id: { type: 'number' } }, 'id')).toThrowError(
          'Invalid param option in Crud',
        );
        expect(() => validateParamOption({ id: { field: 'id' } }, 'id')).toThrowError(
          'Invalid param option in Crud',
        );
      });
      it('should pass when the option is disabled', () => {
        expect(validateParamOption({ id: { disabled: true } }, 'id')).toBeUndefined();
      });
      it('should pass with a field and a type', () => {
        expect(
          validateParamOption({ id: { field: 'id', type: 'number' } }, 'id'),
        ).toBeUndefined();
      });
    });
  });
});
