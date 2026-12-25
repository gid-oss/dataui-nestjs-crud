import { HttpStatus } from '@nestjs/common';
import { RequestQueryBuilder } from '@dataui/crud-request';
import { isString, objKeys } from '@dataui/crud-util';
import { MergedCrudOptions, ParamsOptions } from '../interfaces';
import { BaseRouteName } from '../types';
import { safeRequire } from '../util';
import { R } from './reflection.helper';
const pluralize = require('pluralize');

export interface SwaggerModels {
  get?: any;
  getMany?: any;
  create?: any;
  update?: any;
  replace?: any;
  delete?: any;
  recover?: any;
}

export const swagger = safeRequire('@nestjs/swagger', () => require('@nestjs/swagger'));
// @nestjs/swagger 11 and later export the constants from the entry point and no longer
// expose `dist/constants`
export const swaggerConst =
  swagger && swagger.DECORATORS
    ? swagger
    : /* istanbul ignore next */ safeRequire('@nestjs/swagger/dist/constants', () =>
        require('@nestjs/swagger/dist/constants'),
      );
export const swaggerPkgJson = safeRequire('@nestjs/swagger/package.json', () =>
  require('@nestjs/swagger/package.json'),
);

export class Swagger {
  /**
   * an object of the operations summaries
   * @param modelName
   * @returns
   */
  static operationsMap(modelName): { [key in BaseRouteName]: string } {
    return {
      getManyBase: `Retrieve multiple ${pluralize(modelName)}`,
      getOneBase: `Retrieve a single ${modelName}`,
      createManyBase: `Create multiple ${pluralize(modelName)}`,
      createOneBase: `Create a single ${modelName}`,
      updateOneBase: `Update a single ${modelName}`,
      replaceOneBase: `Replace a single ${modelName}`,
      deleteOneBase: `Delete a single ${modelName}`,
      recoverOneBase: `Recover one ${modelName}`,
    };
  }

  static setOperation(metadata: any, func: Function) {
    /* istanbul ignore else */
    if (swaggerConst) {
      R.set(swaggerConst.DECORATORS.API_OPERATION, metadata, func);
    }
  }

  static setParams(metadata: any, func: Function) {
    /* istanbul ignore else */
    if (swaggerConst) {
      R.set(swaggerConst.DECORATORS.API_PARAMETERS, metadata, func);
    }
  }

  /**
   * add swaggerModels to swaggerModels.get
   * see `setResponseModels()` for an example of swagger models
   *
   * @param swaggerModels models to be added
   */
  static setExtraModels(swaggerModels: SwaggerModels) {
    /* istanbul ignore else */
    if (swaggerConst) {
      // existing models array
      const meta = Swagger.getExtraModels(swaggerModels.get);
      const models: any[] = [
        ...meta,
        ...objKeys(swaggerModels)
          // values
          // todo: use Object.values(swaggerModels)
          .map((name) => swaggerModels[name])
          .filter((one) => one && one.name !== swaggerModels.get.name),
      ];
      R.set(swaggerConst.DECORATORS.API_EXTRA_MODELS, models, swaggerModels.get);
    }
  }

  static setResponseOk(metadata: any, func: Function) {
    /* istanbul ignore else */
    if (swaggerConst) {
      R.set(swaggerConst.DECORATORS.API_RESPONSE, metadata, func);
    }
  }

  static getOperation(func: Function): any {
    /* istanbul ignore next */
    return swaggerConst ? R.get(swaggerConst.DECORATORS.API_OPERATION, func) || {} : {};
  }

  static getParams(func: Function): any[] {
    /* istanbul ignore next */
    return swaggerConst ? R.get(swaggerConst.DECORATORS.API_PARAMETERS, func) || [] : [];
  }

  static getExtraModels(target: any): any[] {
    /* istanbul ignore next */
    return swaggerConst
      ? R.get(swaggerConst.DECORATORS.API_EXTRA_MODELS, target) || []
      : [];
  }

  static getResponseOk(func: Function): any {
    /* istanbul ignore next */
    return swaggerConst ? R.get(swaggerConst.DECORATORS.API_RESPONSE, func) || {} : {};
  }

  static createResponseMeta(
    name: BaseRouteName,
    options: MergedCrudOptions,
    swaggerModels: any,
  ): any {
    /* istanbul ignore else */
    if (swagger) {
      const { routes, query } = options;
      const oldVersion = Swagger.getSwaggerVersion() < 4;

      switch (name) {
        case 'getOneBase':
          return {
            [HttpStatus.OK]: {
              description: 'Get one base response',
              type: swaggerModels.get,
            },
          };
        case 'getManyBase':
          /* istanbul ignore if */
          if (oldVersion) {
            return {
              [HttpStatus.OK]: {
                type: swaggerModels.getMany,
              },
            };
          }

          return {
            [HttpStatus.OK]: query!.alwaysPaginate
              ? {
                  description: 'Get paginated response',
                  type: swaggerModels.getMany,
                }
              : {
                  description: 'Get many base response',
                  schema: {
                    oneOf: [
                      { $ref: swagger.getSchemaPath(swaggerModels.getMany.name) },
                      {
                        type: 'array',
                        items: { $ref: swagger.getSchemaPath(swaggerModels.get.name) },
                      },
                    ],
                  },
                },
          };
        case 'createOneBase':
          /* istanbul ignore if */
          if (oldVersion) {
            return {
              [HttpStatus.OK]: {
                type: swaggerModels.create,
              },
            };
          }

          return {
            [HttpStatus.CREATED]: {
              description: 'Get create one base response',
              schema: { $ref: swagger.getSchemaPath(swaggerModels.create.name) },
            },
          };
        case 'createManyBase':
          /* istanbul ignore if */
          if (oldVersion) {
            return {
              [HttpStatus.OK]: {
                type: swaggerModels.create,
                isArray: true,
              },
            };
          }

          return {
            [HttpStatus.CREATED]: swaggerModels.createMany
              ? /* istanbul ignore next */ {
                  description: 'Get create many base response',
                  schema: { $ref: swagger.getSchemaPath(swaggerModels.createMany.name) },
                }
              : {
                  description: 'Get create many base response',
                  schema: {
                    type: 'array',
                    items: { $ref: swagger.getSchemaPath(swaggerModels.create.name) },
                  },
                },
          };
        case 'deleteOneBase':
          /* istanbul ignore if */
          if (oldVersion) {
            return {
              [HttpStatus.OK]: routes!.deleteOneBase!.returnDeleted
                ? {
                    type: swaggerModels.delete,
                  }
                : {},
            };
          }
          return {
            [HttpStatus.OK]: routes!.deleteOneBase!.returnDeleted
              ? {
                  description: 'Delete one base response',
                  schema: { $ref: swagger.getSchemaPath(swaggerModels.delete.name) },
                }
              : {
                  description: 'Delete one base response',
                },
          };
        case 'recoverOneBase':
          /* istanbul ignore if */
          if (oldVersion) {
            return {
              [HttpStatus.OK]: routes!.recoverOneBase!.returnRecovered
                ? {
                    type: swaggerModels.delete,
                  }
                : {},
            };
          }
          return {
            [HttpStatus.OK]: routes!.recoverOneBase!.returnRecovered
              ? {
                  description: 'Recover one base response',
                  schema: { $ref: swagger.getSchemaPath(swaggerModels.recover.name) },
                }
              : {
                  description: 'Recover one base response',
                },
          };
        default:
          const dto = swaggerModels[name.split('OneBase')[0]];

          /* istanbul ignore if */
          if (oldVersion) {
            return {
              [HttpStatus.OK]: {
                type: dto,
              },
            };
          }

          return {
            [HttpStatus.OK]: {
              description: 'Response',
              schema: { $ref: swagger.getSchemaPath(dto.name) },
            },
          };
      }
    } else {
      return {};
    }
  }

  /**
   * add metadata for Swagger's docs for path params, such as `users/:userId/posts/:postId` -> ['userId', 'postId']
   * i.e. @ApiParam({name: "id", ...})
   * @param options
   * @returns
   */
  static createPathParamsMeta(options: ParamsOptions): any[] {
    return swaggerConst
      ? objKeys(options).map((param) => ({
          name: param,
          required: true,
          in: 'path',
          type: options[param].type === 'number' ? Number : String,
          enum: options[param].enum ? Object.values(options[param].enum) : undefined,
        }))
      : /* istanbul ignore next */ [];
  }

  /**
   * Creates Swagger metadata for a single query parameter.
   * Handles both legacy (Swagger < 4) and modern (OpenAPI 3) formats.
   *
   * @param name - The query parameter name
   * @param description - The parameter description (with docs link)
   * @param oldVersion - Whether to use legacy Swagger 2.0 format
   * @param type - The schema type preset
   */
  private static createQueryParamMeta(
    name: string,
    description: string,
    oldVersion: boolean,
    type: 'string' | 'array-csv' | 'array-multi' | 'integer' | 'integer-bool',
  ): any {
    const base = { name, description, required: false, in: 'query' };

    if (oldVersion) {
      switch (type) {
        case 'string':
          return { ...base, type: 'string' };
        case 'array-csv':
          return {
            ...base,
            type: 'array',
            items: { type: 'string' },
            collectionFormat: 'csv',
          };
        case 'array-multi':
          return {
            ...base,
            type: 'array',
            items: { type: 'string' },
            collectionFormat: 'multi',
          };
        case 'integer':
          return { ...base, type: 'integer' };
        case 'integer-bool':
          return { ...base, type: 'integer', minimum: 0, maximum: 1 };
      }
    }

    switch (type) {
      case 'string':
        return { ...base, schema: { type: 'string' } };
      case 'array-csv':
        return {
          ...base,
          schema: { type: 'array', items: { type: 'string' } },
          style: 'form',
          explode: false,
        };
      case 'array-multi':
        return {
          ...base,
          schema: { type: 'array', items: { type: 'string' } },
          style: 'form',
          explode: true,
        };
      case 'integer':
        return { ...base, schema: { type: 'integer' } };
      case 'integer-bool':
        return { ...base, schema: { type: 'integer', minimum: 0, maximum: 1 } };
    }
  }

  /**
   * generate metadata for Swagger's \@ApiQuery()
   * @param name
   * @param options
   * @returns
   */
  static createQueryParamsMeta(name: BaseRouteName, options: MergedCrudOptions) {
    /* istanbul ignore if */
    if (!swaggerConst) {
      return [];
    }

    const {
      fields,
      search,
      filter,
      or,
      join,
      sort,
      limit,
      offset,
      page,
      cache,
      includeDeleted,
    } = Swagger.getQueryParamsNames();
    const oldVersion = Swagger.getSwaggerVersion() < 4;
    const docsLink = (a: string) =>
      `<a href="https://github.com/nestjsx/crud/wiki/Requests#${a}" target="_blank">Docs</a>`;

    const fieldsMeta = Swagger.createQueryParamMeta(
      fields,
      `Selects resource fields. ${docsLink('select')}`,
      oldVersion,
      'array-csv',
    );
    const searchMeta = Swagger.createQueryParamMeta(
      search,
      `Adds search condition. ${docsLink('search')}`,
      oldVersion,
      'string',
    );
    const filterMeta = Swagger.createQueryParamMeta(
      filter,
      `Adds filter condition. ${docsLink('filter')}`,
      oldVersion,
      'array-multi',
    );
    const orMeta = Swagger.createQueryParamMeta(
      or,
      `Adds OR condition. ${docsLink('or')}`,
      oldVersion,
      'array-multi',
    );
    const sortMeta = Swagger.createQueryParamMeta(
      sort,
      `Adds sort by field. ${docsLink('sort')}`,
      oldVersion,
      'array-multi',
    );
    const joinMeta = Swagger.createQueryParamMeta(
      join,
      `Adds relational resources. ${docsLink('join')}`,
      oldVersion,
      'array-multi',
    );
    const limitMeta = Swagger.createQueryParamMeta(
      limit,
      `Limit amount of resources. ${docsLink('limit')}`,
      oldVersion,
      'integer',
    );
    const offsetMeta = Swagger.createQueryParamMeta(
      offset,
      `Offset amount of resources. ${docsLink('offset')}`,
      oldVersion,
      'integer',
    );
    const pageMeta = Swagger.createQueryParamMeta(
      page,
      `Page portion of resources. ${docsLink('page')}`,
      oldVersion,
      'integer',
    );
    const cacheMeta = Swagger.createQueryParamMeta(
      cache,
      `Reset cache (if was enabled). ${docsLink('cache')}`,
      oldVersion,
      'integer-bool',
    );
    const includeDeletedMeta = Swagger.createQueryParamMeta(
      includeDeleted,
      `Include deleted. ${docsLink('includeDeleted')}`,
      oldVersion,
      'integer-bool',
    );

    switch (name) {
      case 'getManyBase':
        return options.query!.softDelete
          ? [
              fieldsMeta,
              searchMeta,
              filterMeta,
              orMeta,
              sortMeta,
              joinMeta,
              limitMeta,
              offsetMeta,
              pageMeta,
              cacheMeta,
              includeDeletedMeta,
            ]
          : [
              fieldsMeta,
              searchMeta,
              filterMeta,
              orMeta,
              sortMeta,
              joinMeta,
              limitMeta,
              offsetMeta,
              pageMeta,
              cacheMeta,
            ];
      case 'getOneBase':
        return options.query!.softDelete
          ? [fieldsMeta, joinMeta, cacheMeta, includeDeletedMeta]
          : [fieldsMeta, joinMeta, cacheMeta];
      default:
        return [];
    }
  }

  /**
   * get the query param names from queryBuilder options
   * for example the query param `?fields=` can be `fields` or `select`
   * @returns
   */
  static getQueryParamsNames() {
    const qbOptions = RequestQueryBuilder.getOptions();

    // get the default name for the query param
    const name = (n) => {
      const selected = qbOptions.paramNamesMap![n];
      return isString(selected) ? selected : selected[0];
    };

    return {
      delim: qbOptions.delim!,
      delimStr: qbOptions.delimStr!,
      fields: name('fields'),
      search: name('search'),
      filter: name('filter'),
      or: name('or'),
      join: name('join'),
      sort: name('sort'),
      limit: name('limit'),
      offset: name('offset'),
      page: name('page'),
      cache: name('cache'),
      includeDeleted: name('includeDeleted'),
    };
  }

  private static getSwaggerVersion(): number {
    return swaggerPkgJson
      ? parseInt(swaggerPkgJson.version.split('.')[0], 10)
      : /* istanbul ignore next */ 3;
  }
}

// tslint:disable-next-line:ban-types
export function ApiProperty(options?: any): PropertyDecorator {
  return (target: object, propertyKey: string | symbol) => {
    /* istanbul ignore else */
    if (swagger) {
      // tslint:disable-next-line
      const ApiPropertyDecorator =
        swagger.ApiProperty || /* istanbul ignore next */ swagger.ApiModelProperty;
      // tslint:disable-next-line
      ApiPropertyDecorator(options)(target, propertyKey);
    }
  };
}
