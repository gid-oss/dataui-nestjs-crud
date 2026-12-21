import {
  isArrayStrings,
  isEqual,
  isNil,
  isNumber,
  isObject,
  isStringFull,
  isUndefined,
  objKeys,
} from '@dataui/crud-util';

import { RequestQueryException } from './exceptions';
import { CustomOperators, ParamOption, ParamsOptions } from './interfaces';
import {
  ComparisonOperator,
  CondOperator,
  QueryFields,
  QueryFilter,
  QueryJoin,
  QuerySort,
} from './types';

export const deprecatedComparisonOperatorsList = [
  'eq',
  'ne',
  'gt',
  'lt',
  'gte',
  'lte',
  'starts',
  'ends',
  'cont',
  'excl',
  'in',
  'notin',
  'isnull',
  'notnull',
  'between',
  'contArr',
  'intersectsArr',
];
export const comparisonOperatorsList = [
  ...deprecatedComparisonOperatorsList,
  ...objKeys(CondOperator).map((n) => CondOperator[n]),
];

export const sortOrdersList = ['ASC', 'DESC'];

const sortOrdersListStr = sortOrdersList.join();

export function validateFields(fields: QueryFields): void {
  if (!isArrayStrings(fields)) {
    throw new RequestQueryException('Invalid fields. Array of strings expected');
  }
}

export function validateCondition(
  val: QueryFilter,
  cond: 'filter' | 'or' | 'search',
  customOperators: CustomOperators,
): void {
  if (!isObject(val) || !isStringFull(val.field)) {
    throw new RequestQueryException(
      `Invalid field type in ${cond} condition. String expected`,
    );
  }
  validateComparisonOperator(val.operator, customOperators);
}

export function validateComparisonOperator(
  operator: ComparisonOperator,
  customOperators: CustomOperators = {},
): void {
  const extendedComparisonOperatorsList = [
    ...comparisonOperatorsList,
    ...Object.keys(customOperators),
  ];
  if (!extendedComparisonOperatorsList.includes(operator)) {
    throw new RequestQueryException(
      `Invalid comparison operator. ${extendedComparisonOperatorsList.join()} expected`,
    );
  }
}

export function validateJoin(join: QueryJoin): void {
  if (!isObject(join) || !isStringFull(join.field)) {
    throw new RequestQueryException('Invalid join field. String expected');
  }
  if (!isUndefined(join.select) && !isArrayStrings(join.select)) {
    throw new RequestQueryException('Invalid join select. Array of strings expected');
  }
  if (!isUndefined(join.on)) {
    if (!Array.isArray(join.on)) {
      throw new RequestQueryException('Invalid join on. Array of conditions expected');
    }
    join.on.forEach((condition) => validateCondition(condition, 'filter', {}));
  }
}

export function validateSort(sort: QuerySort): void {
  if (!isObject(sort) || !isStringFull(sort.field)) {
    throw new RequestQueryException('Invalid sort field. String expected');
  }
  if (
    !isEqual(sort.order, sortOrdersList[0]) &&
    !isEqual(sort.order, sortOrdersList[1])
  ) {
    throw new RequestQueryException(`Invalid sort order. ${sortOrdersListStr} expected`);
  }
}

export function validateNumeric(
  val: number,
  num: 'limit' | 'offset' | 'page' | 'cache' | 'include_deleted' | string,
): void {
  if (!isNumber(val)) {
    throw new RequestQueryException(`Invalid ${num}. Number expected`);
  }
}

/**
 * `limit`, `offset` and `page` count rows or pages: a whole number, zero or more.
 * A negative `limit` is no limit at all for some databases, whatever `maxLimit` says.
 */
export function validateNaturalNumber(
  val: number,
  num: 'limit' | 'offset' | 'page' | string,
): void {
  validateNumeric(val, num);
  if (!Number.isSafeInteger(val) || val < 0) {
    throw new RequestQueryException(`Invalid ${num}. Non-negative integer expected`);
  }
}

export function validateParamOption(options: ParamsOptions, name: string) {
  if (!isObject(options)) {
    throw new RequestQueryException(`Invalid param ${name}. Invalid crud options`);
  }
  const option = options[name];
  if (option && option.disabled) {
    return;
  }
  if (!isObject(option) || isNil(option.field) || isNil(option.type)) {
    throw new RequestQueryException(`Invalid param option in Crud`);
  }
}

export function validateUUID(str: string, name: string) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidV4.test(str) && !uuid.test(str)) {
    throw new RequestQueryException(`Invalid param ${name}. UUID string expected`);
  }
}
