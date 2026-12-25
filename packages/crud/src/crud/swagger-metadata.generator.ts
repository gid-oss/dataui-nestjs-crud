import { isFunction, isIn, objKeys } from '@dataui/crud-util';
import { MergedCrudOptions } from '../interfaces';
import { BaseRouteName } from '../types';
import { SerializeHelper } from './serialize.helper';
import { Swagger, SwaggerModels } from './swagger.helper';

/**
 * Generates Swagger metadata for CRUD routes.
 * Encapsulates all Swagger-related state and behavior previously
 * handled directly by CrudRoutesFactory.
 */
export class SwaggerMetadataGenerator {
  private swaggerModels: SwaggerModels = {};

  constructor(
    private targetProto: any,
    private options: MergedCrudOptions,
    private modelName: string,
    private modelType: any,
  ) {}

  /**
   * generate Swagger response DTO for each operation
   * it uses options.serialize for each operation, or the model type (i.e. the entity)
   */
  setResponseModels(): void {
    const modelType = isFunction(this.modelType)
      ? this.modelType
      : SerializeHelper.createGetOneResponseDto(this.modelName);

    this.swaggerModels.get = isFunction(this.options.serialize!.get)
      ? this.options.serialize!.get
      : modelType;
    this.swaggerModels.getMany =
      this.options.serialize!.getMany ||
      SerializeHelper.createGetManyDto(this.swaggerModels.get, this.modelName);
    this.swaggerModels.create = isFunction(this.options.serialize!.create)
      ? this.options.serialize!.create
      : modelType;
    this.swaggerModels.update = isFunction(this.options.serialize!.update)
      ? this.options.serialize!.update
      : modelType;
    this.swaggerModels.replace = isFunction(this.options.serialize!.replace)
      ? this.options.serialize!.replace
      : modelType;
    this.swaggerModels.delete = isFunction(this.options.serialize!.delete)
      ? this.options.serialize!.delete
      : modelType;
    this.swaggerModels.recover = isFunction(this.options.serialize!.recover)
      ? this.options.serialize!.recover
      : modelType;

    Swagger.setExtraModels(this.swaggerModels);
  }

  /**
   * add metadata for Swagger's @ApiOperation() to the method
   */
  setOperation(name: BaseRouteName): void {
    const summary = Swagger.operationsMap(this.modelName)[name];
    const operationId = name + this.targetProto.constructor.name + this.modelName;
    Swagger.setOperation({ summary, operationId }, this.targetProto[name]);
  }

  /**
   * add metadata for Swagger's path params to the method
   * i.e. @ApiParam()
   */
  setPathParams(name: BaseRouteName): void {
    const metadata = Swagger.getParams(this.targetProto[name]);
    const withoutPrimary: BaseRouteName[] = [
      'createManyBase',
      'createOneBase',
      'getManyBase',
    ];
    const removePrimary = isIn(name, withoutPrimary);

    const params = objKeys(this.options.params)
      .filter((key) => !this.options.params![key]!.disabled)
      .filter((key) => !(removePrimary && this.options.params![key]!.primary))
      .reduce((a, c) => ({ ...a, [c]: this.options.params![c] }), {});

    const pathParamsMeta = Swagger.createPathParamsMeta(params);
    Swagger.setParams([...metadata, ...pathParamsMeta], this.targetProto[name]);
  }

  /**
   * add metadata for Swagger's @ApiQuery()
   */
  setQueryParams(name: BaseRouteName): void {
    const metadata = Swagger.getParams(this.targetProto[name]);
    const queryParamsMeta = Swagger.createQueryParamsMeta(name, this.options);
    Swagger.setParams([...metadata, ...queryParamsMeta], this.targetProto[name]);
  }

  setResponseOk(name: BaseRouteName): void {
    const metadata = Swagger.getResponseOk(this.targetProto[name]);
    const metadataToAdd =
      Swagger.createResponseMeta(name, this.options, this.swaggerModels) ||
      /* istanbul ignore next */ {};
    Swagger.setResponseOk({ ...metadata, ...metadataToAdd }, this.targetProto[name]);
  }
}
