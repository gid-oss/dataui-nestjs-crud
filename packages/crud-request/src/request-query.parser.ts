import {
  hasLength,
  hasValue,
  isArrayFull,
  isArrayStrings,
  isDate,
  isDateString,
  isNil,
  isObject,
  isString,
  isStringFull,
  ObjectLiteral,
  objKeys,
} from '@dataui/crud-util';
import { ClassTransformOptions } from 'class-transformer';

import { RequestQueryException } from './exceptions';
import {
  CustomOperators,
  ParamsOptions,
  ParsedRequestParams,
  RequestQueryBuilderOptions,
} from './interfaces';
import { RequestQueryBuilder } from './request-query.builder';
import {
  validateCondition,
  validateJoin,
  validateNaturalNumber,
  validateNumeric,
  validateParamOption,
  validateSort,
  validateUUID,
} from './request-query.validator';
import {
  ComparisonOperator,
  QueryExtra,
  QueryFields,
  QueryFilter,
  QueryJoin,
  QuerySort,
  SCondition,
  SConditionAND,
  SFields,
} from './types';
import { IParseOptions, parse } from 'qs';

// tslint:disable:variable-name ban-types
export class RequestQueryParser implements ParsedRequestParams {
  public fields: QueryFields = [];
  public paramsFilter: QueryFilter[] = [];
  public authPersist: ObjectLiteral = undefined as unknown as ObjectLiteral;

  public classTransformOptions: ClassTransformOptions =
    undefined as unknown as ClassTransformOptions;

  public search!: SCondition;
  public filter: QueryFilter[] = [];
  public or: QueryFilter[] = [];
  public join: QueryJoin[] = [];
  public sort: QuerySort[] = [];
  public limit!: number;
  public offset!: number;
  public page!: number;
  public cache!: number;
  public includeDeleted!: number;
  public extra?: QueryExtra;

  private _params: any;
  private _query: any;
  private _paramNames!: string[];
  private _paramsOptions!: ParamsOptions;

  // Conditions are separated by `delimStr`, which also separates the values of
  // `in`, `between` and the like: only split where a new `on` key starts.
  private _joinConditionParseOptions: IParseOptions = {
    delimiter: new RegExp(
      this._options.delimStr!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
        '(?=on(?:\\[\\d*\\])?=)',
    ),
  };

  private get _options(): RequestQueryBuilderOptions {
    return RequestQueryBuilder.getOptions();
  }

  static create(): RequestQueryParser {
    return new RequestQueryParser();
  }

  getParsed(): ParsedRequestParams {
    return {
      fields: this.fields,
      paramsFilter: this.paramsFilter,
      authPersist: this.authPersist,
      classTransformOptions: this.classTransformOptions,
      search: this.search,
      filter: this.filter,
      or: this.or,
      join: this.join,
      sort: this.sort,
      limit: this.limit,
      offset: this.offset,
      page: this.page,
      cache: this.cache,
      includeDeleted: this.includeDeleted,
      extra: this.extra,
    };
  }

  parseQuery(query: any, customOperators: CustomOperators = {}): this {
    if (isObject(query)) {
      const normalized = this.foldIndexedParams(query);
      const paramNames = objKeys(normalized);

      if (hasLength(paramNames)) {
        this._query = normalized;
        this._paramNames = paramNames;
        const searchData = this._query[this.getParamNames('search')[0]];
        this.search = this.parseSearchQueryParam(searchData) as any;
        if (isNil(this.search)) {
          this.filter = this.parseQueryParam(
            'filter',
            this.conditionParser.bind(this, 'filter', customOperators),
          );
          this.or = this.parseQueryParam(
            'or',
            this.conditionParser.bind(this, 'or', customOperators),
          );
        }
        this.fields =
          this.parseQueryParam('fields', this.fieldsParser.bind(this))[0] || [];
        this.join = this.parseQueryParam('join', this.joinParser.bind(this));
        this.sort = this.parseQueryParam('sort', this.sortParser.bind(this));
        this.limit = this.parseQueryParam(
          'limit',
          this.numericParser.bind(this, 'limit'),
        )[0];
        this.offset = this.parseQueryParam(
          'offset',
          this.numericParser.bind(this, 'offset'),
        )[0];
        this.page = this.parseQueryParam(
          'page',
          this.numericParser.bind(this, 'page'),
        )[0];
        this.cache = this.parseQueryParam(
          'cache',
          this.numericParser.bind(this, 'cache'),
        )[0];
        this.includeDeleted = this.parseQueryParam(
          'includeDeleted',
          this.numericParser.bind(this, 'includeDeleted'),
        )[0];

        this.extra = this.parseExtraFromQueryParam();
      }
    }

    return this;
  }

  parseParams(params: any, options: ParamsOptions): this {
    if (isObject(params)) {
      const paramNames = objKeys(params);

      if (hasLength(paramNames)) {
        this._params = params;
        this._paramsOptions = options;
        this.paramsFilter = paramNames
          .map((name) => this.paramParser(name))
          .filter((filter) => filter) as QueryFilter[];
      }
    }

    return this;
  }

  setAuthPersist(persist: ObjectLiteral = {}) {
    this.authPersist = persist || /* istanbul ignore next */ {};
  }

  setClassTransformOptions(options: ClassTransformOptions = {}) {
    this.classTransformOptions = options || /* istanbul ignore next */ {};
  }

  convertFilterToSearch(filter: QueryFilter): SFields | SConditionAND {
    const isEmptyValue = {
      isnull: true,
      notnull: true,
    };

    return filter
      ? {
          [filter.field]: {
            [filter.operator]: isEmptyValue[filter.operator]
              ? isEmptyValue[filter.operator]
              : filter.value,
          },
        }
      : /* istanbul ignore next */ {};
  }

  /**
   * Fold `filter[0]=a&filter[1]=b` and `filter[]=a&filter[]=b` into `filter: [a, b]`.
   *
   * A query string parser that does not understand brackets, such as the default one
   * of Express 5, leaves them in the name of the param: `{ 'filter[0]': a }`.
   * Only the query params of the library are folded.
   *
   * @param query parsed query string
   * @private
   */
  private foldIndexedParams(query: ObjectLiteral): ObjectLiteral {
    const { extra, ...paramNamesMap } = this._options.paramNamesMap!;
    const known: string[] = [].concat(
      ...objKeys(paramNamesMap).map((k) => paramNamesMap[k]),
    );
    const indexed = /^(.+)\[(\d*)\]$/;
    const names = objKeys(query);
    const isIndexed = (name: string) => {
      const match = indexed.exec(name);
      return !!match && known.includes(match[1]);
    };

    if (!names.some(isIndexed)) {
      return query;
    }

    const result: ObjectLiteral = {};
    const folded: { [name: string]: Array<{ index: number; value: any }> } = {};

    for (const name of names) {
      if (!isIndexed(name)) {
        result[name] = query[name];
        continue;
      }
      const [, param, position] = indexed.exec(name)!;
      // `[]` has no position: it goes after the indexed values, in the order received
      const index = position === '' ? Number.MAX_SAFE_INTEGER : parseInt(position, 10);
      folded[param] = [
        ...(folded[param] || []),
        ...[].concat(query[name]).map((value) => ({ index, value })),
      ];
    }

    for (const param of objKeys(folded)) {
      const plain = isNil(result[param]) ? [] : [].concat(result[param]);
      result[param] = [
        ...plain,
        ...folded[param].sort((a, b) => a.index - b.index).map((one) => one.value),
      ];
    }

    return result;
  }

  private getParamNames(
    type: keyof NonNullable<RequestQueryBuilderOptions['paramNamesMap']>,
  ): string[] {
    return this._paramNames.filter((p) => {
      const name = this._options.paramNamesMap![type];
      return isString(name) ? name === p : (name as string[]).some((m) => m === p);
    });
  }

  private getParamValues<T>(value: string | string[], parser: (data: string) => T): T[] {
    if (isStringFull(value)) {
      return [parser.call(this, value as string)];
    }

    if (isArrayFull(value)) {
      return (value as string[]).map((val) => parser(val));
    }

    return [];
  }

  private parseQueryParam<T>(
    type: keyof NonNullable<RequestQueryBuilderOptions['paramNamesMap']>,
    parser: (data: string) => T,
  ): T[] {
    const param = this.getParamNames(type);

    if (isArrayFull(param)) {
      return param.reduce<T[]>(
        (a, name) => [...a, ...this.getParamValues(this._query[name], parser)],
        [],
      );
    }

    return [];
  }

  private parseExtraFromQueryParam(): QueryExtra {
    const params = Array.isArray(this._options.paramNamesMap!.extra)
      ? this._options.paramNamesMap!.extra
      : [this._options.paramNamesMap!.extra!];
    const extraKeys = Object.keys(this._query || {})
      .filter((k) => params.find((p) => k?.startsWith(p)))
      .reduce((o, k) => {
        const prefix = params.find((p) => k.startsWith(p))!;
        const key = k.slice(prefix.length);
        this.parseDotChainToObject(this._query[k], key, o);
        return o;
      }, {});
    return Object.keys(extraKeys).length > 0 ? extraKeys : undefined;
  }

  /**
   * Build an object from data and composite key.
   *
   * @param data to used on parse workflow
   * @param key composite key as 'foo.bar.hero'
   * @param result object with parsed "data" and "key" structure
   * @private
   */
  private parseDotChainToObject(data: any, key: string, result = {}): QueryExtra {
    if (key.includes('.')) {
      const keys = key.split('.');
      const firstKey = keys.shift()!;
      // keep the object built by a previous key sharing the same parent
      const hasOwnObject =
        Object.prototype.hasOwnProperty.call(result, firstKey) &&
        isObject(result[firstKey]) &&
        !Array.isArray(result[firstKey]);
      if (!hasOwnObject) {
        result[firstKey] = {};
      }
      this.parseDotChainToObject(data, keys.join('.'), result[firstKey]);
    } else {
      result[key] = this.parseValue(data);
    }
  }

  private parseValue(val: any) {
    try {
      const parsed = JSON.parse(val);

      if (!isDate(parsed) && isObject(parsed)) {
        // throw new Error('Don\'t support object now');
        return val;
      } else if (
        typeof parsed === 'number' &&
        parsed.toLocaleString('fullwide', { useGrouping: false }) !== val
      ) {
        // JS cannot handle big numbers. Leave it as a string to prevent data loss
        return val;
      }

      return parsed;
    } catch (ignored) {
      if (isDateString(val)) {
        return new Date(val);
      }

      return val;
    }
  }

  private parseValues(vals: any) {
    if (isArrayFull(vals)) {
      return vals.map((v: any) => this.parseValue(v));
    } else {
      return this.parseValue(vals);
    }
  }

  private fieldsParser(data: string): QueryFields {
    return data.split(this._options.delimStr!);
  }

  private parseSearchQueryParam(d: any): SCondition | undefined {
    try {
      if (isNil(d)) {
        return undefined;
      }

      const data = JSON.parse(d);

      if (!isObject(data)) {
        throw new Error();
      }

      return data;
    } catch (_) {
      throw new RequestQueryException('Invalid search param. JSON expected');
    }
  }

  private conditionParser(
    cond: 'filter' | 'or' | 'search',
    customOperators: CustomOperators,
    data: string,
  ): QueryFilter {
    const isArrayValue = [
      'in',
      'notin',
      'between',
      '$in',
      '$notin',
      '$between',
      '$inL',
      '$notinL',
      '$contArr',
      '$intersectsArr',
    ].concat(Object.keys(customOperators).filter((op) => customOperators[op].isArray));
    const isEmptyValue = ['isnull', 'notnull', '$isnull', '$notnull'];
    const param = data.split(this._options.delim!);
    const field = param[0];
    const operator = param[1] as ComparisonOperator;
    let value = param[2] || '';

    if (isArrayValue.some((name) => name === operator)) {
      value = value.split(this._options.delimStr!) as any;
    }

    value = this.parseValues(value);

    if (!isEmptyValue.some((name) => name === operator) && !hasValue(value)) {
      throw new RequestQueryException(`Invalid ${cond} value`);
    }

    const condition: QueryFilter = { field, operator, value };
    validateCondition(condition, cond, customOperators);

    return condition;
  }

  private parseJoinConditions(conditionsString: string): QueryFilter[] {
    const conditions = parse(conditionsString, this._joinConditionParseOptions)[
      'on'
    ] as string[];

    if (!isArrayStrings(conditions)) {
      throw new RequestQueryException('Invalid join on. Array of conditions expected');
    }

    return conditions.map((cond: string) => this.conditionParser('filter', {}, cond));
  }

  private joinParser(data: string): QueryJoin {
    const param = data.split(this._options.delim!);
    const field = param[0];
    // the fields can be left out: `relation||on[0]=...`
    const hasSelect = !/^on(?:\[\d*\])?=/.test(param[1]);
    const selectString = hasSelect ? param[1] : undefined;
    const conditions = param.slice(hasSelect ? 2 : 1).join(this._options.delim);

    const join: QueryJoin = {
      field,
      select: selectString ? selectString.split(this._options.delimStr!) : undefined,
      on: isStringFull(conditions) ? this.parseJoinConditions(conditions) : undefined,
    };

    validateJoin(join);

    return join;
  }

  private sortParser(data: string): QuerySort {
    const param = data.split(this._options.delimStr!);
    const sort: QuerySort = {
      field: param[0],
      order: param[1] as any,
    };
    validateSort(sort);

    return sort;
  }

  private numericParser(
    num: 'limit' | 'offset' | 'page' | 'cache' | 'includeDeleted',
    data: string,
  ): number {
    const val = this.parseValue(data);

    if (num === 'limit' || num === 'offset' || num === 'page') {
      validateNaturalNumber(val, num);
    } else {
      validateNumeric(val, num);
    }

    return val;
  }

  private paramParser(name: string): QueryFilter | undefined {
    validateParamOption(this._paramsOptions, name);
    const option = this._paramsOptions[name];

    if (option.disabled) {
      return undefined;
    }

    let value = this._params[name];

    switch (option.type) {
      case 'number':
        value = this.parseValue(value);
        validateNumeric(value, `param ${name}`);
        break;
      case 'uuid':
        validateUUID(value, name);
        break;
      default:
        break;
    }

    return { field: option.field!, operator: '$eq', value };
  }
}
