import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import {
  getOwnPropNames,
  isArrayFull,
  isEqual,
  isFalse,
  isIn,
  isNil,
  isObjectFull,
  isUndefined,
  objKeys,
} from '@dataui/crud-util';
import deepmerge from 'deepmerge';

import { CrudActions, CrudValidationGroups } from '../enums';
import { CrudRequestInterceptor, CrudResponseInterceptor } from '../interceptors';
import { BaseRoute, CrudOptions, MergedCrudOptions } from '../interfaces';
import { CrudConfigService } from '../module';
import { BaseRouteName } from '../types';
import { R } from './reflection.helper';
import { createRoutesSchema } from './routes-schema';
import { generateRouteMethod } from './route-method-generator';
import { SerializeHelper } from './serialize.helper';
import { Swagger } from './swagger.helper';
import { SwaggerMetadataGenerator } from './swagger-metadata.generator';
import { Validation } from './validation.helper';

export class CrudRoutesFactory {
  protected options: MergedCrudOptions;
  private swaggerGenerator!: SwaggerMetadataGenerator;

  constructor(protected target: any, options: CrudOptions) {
    this.options = options;
    this.create();
  }

  /* istanbul ignore next */
  static create(target: any, options: CrudOptions): CrudRoutesFactory {
    return new CrudRoutesFactory(target, options);
  }

  protected get targetProto(): any {
    return this.target.prototype;
  }

  protected get modelName(): string {
    return this.options.model.type.name;
  }

  protected get modelType(): any {
    return this.options.model.type;
  }

  protected get actionsMap(): { [key in BaseRouteName]: CrudActions } {
    return {
      getManyBase: CrudActions.ReadAll,
      getOneBase: CrudActions.ReadOne,
      createManyBase: CrudActions.CreateMany,
      createOneBase: CrudActions.CreateOne,
      updateOneBase: CrudActions.UpdateOne,
      deleteOneBase: CrudActions.DeleteOne,
      replaceOneBase: CrudActions.ReplaceOne,
      recoverOneBase: CrudActions.RecoverOne,
    };
  }

  protected create() {
    const routesSchema = this.getRoutesSchema();
    this.mergeOptions();
    this.swaggerGenerator = new SwaggerMetadataGenerator(
      this.targetProto,
      this.options,
      this.modelName,
      this.modelType,
    );
    this.setResponseModels();
    this.createRoutes(routesSchema);
    this.overrideRoutes(routesSchema);
    this.enableRoutes(routesSchema);
  }

  /**
   * merge options with global options that provided via CrudConfigService.load()
   */
  protected mergeOptions() {
    // merge auth config
    const authOptions = R.getCrudAuthOptions(this.target);
    this.options.auth = isObjectFull(authOptions) ? authOptions : {};
    if (isUndefined(this.options.auth.property)) {
      this.options.auth.property = CrudConfigService.config.auth!.property;
    }
    if (isUndefined(this.options.auth.groups)) {
      this.options.auth.groups = CrudConfigService.config.auth!.groups;
    }
    if (isUndefined(this.options.auth.classTransformOptions)) {
      this.options.auth.classTransformOptions =
        CrudConfigService.config.auth!.classTransformOptions;
    }

    // merge query config
    const query = isObjectFull(this.options.query) ? this.options.query : {};
    this.options.query = { ...CrudConfigService.config.query, ...query };

    // merge routes config
    const routes = isObjectFull(this.options.routes) ? this.options.routes! : {};
    this.options.routes = deepmerge(CrudConfigService.config.routes!, routes, {
      arrayMerge: (target, source, opts) => source,
    });

    // merge operators config
    const operators = isObjectFull(this.options.operators) ? this.options.operators! : {};
    this.options.operators = deepmerge(CrudConfigService.config.operators!, operators);

    // set params
    this.options.params = isObjectFull(this.options.params)
      ? this.options.params
      : isObjectFull(CrudConfigService.config.params)
      ? CrudConfigService.config.params
      : {};
    const hasPrimary = this.getPrimaryParams().length > 0;
    if (!hasPrimary) {
      this.options.params!.id = {
        field: 'id',
        type: 'number',
        primary: true,
      };
    }

    // set dto
    if (!isObjectFull(this.options.dto)) {
      this.options.dto = {};
    }

    // set serialize
    const serialize = isObjectFull(this.options.serialize) ? this.options.serialize : {};
    this.options.serialize = { ...CrudConfigService.config.serialize, ...serialize };
    this.options.serialize.get = this.resolveSerialize(this.options.serialize.get);
    this.options.serialize.getMany = isFalse(this.options.serialize.getMany)
      ? false
      : this.options.serialize.getMany
      ? this.options.serialize.getMany
      : isFalse(this.options.serialize.get)
      ? /* istanbul ignore next */ false
      : SerializeHelper.createGetManyDto(this.options.serialize.get, this.modelName);
    this.options.serialize.create = this.resolveSerialize(this.options.serialize.create);
    this.options.serialize.update = this.resolveSerialize(this.options.serialize.update);
    this.options.serialize.replace = this.resolveSerialize(
      this.options.serialize.replace,
    );
    this.options.serialize.delete = this.resolveSerialize(
      this.options.serialize.delete,
      !this.options.routes.deleteOneBase!.returnDeleted,
    );

    R.setCrudOptions(this.options, this.target);
  }

  /**
   * Resolves a serialize option value.
   * Returns false if explicitly disabled or forceFalse is true,
   * otherwise returns the value or the default model type.
   */
  private resolveSerialize(value: any, forceFalse = false): any {
    return isFalse(value) || forceFalse ? false : value || this.modelType;
  }

  /**
   * an array of routes schema for methods (routes) to be generated for the target controller
   * such as getManyBase, ...
   * @returns
   */
  protected getRoutesSchema(): BaseRoute[] {
    return createRoutesSchema();
  }

  /**
   * check if the route can be created
   * i.e. included in only[] or doesn't included in exclude[] options
   * if only[] has values, exclude[] is ignored
   * @param name
   * @returns
   */
  protected canCreateRoute(name: BaseRouteName) {
    const only = this.options.routes!.only;
    const exclude = this.options.routes!.exclude;

    // include recover route only for models with soft delete option
    if (name === 'recoverOneBase' && this.options.query!.softDelete !== true) {
      return false;
    }

    if (isArrayFull(only)) {
      return only!.some((route) => route === name);
    }

    if (isArrayFull(exclude)) {
      return !exclude!.some((route) => route === name);
    }

    return true;
  }

  /**
   * generate the controller's methods (routers), such as getManyBase(), ...
   * @param routesSchema
   */
  protected createRoutes(routesSchema: BaseRoute[]) {
    // primary keys that are not disabled, i.e. doesn't have `{ disabled: true }`
    const primaryParams = this.getPrimaryParams().filter(
      (param) => !this.options.params![param].disabled,
    );

    routesSchema.forEach((route) => {
      if (this.canCreateRoute(route.name)) {
        // create base method
        generateRouteMethod(this.targetProto, route.name);
        route.enable = true;
        // set metadata
        this.setBaseRouteMeta(route.name);
      }

      if (route.withParams && primaryParams.length > 0) {
        route.path =
          route.path !== '/'
            ? `${primaryParams.map((param) => `/:${param}`).join('')}${route.path}`
            : primaryParams.map((param) => `/:${param}`).join('');
      }
    });
  }

  protected overrideRoutes(routesSchema: BaseRoute[]) {
    getOwnPropNames(this.targetProto).forEach((name) => {
      const override = R.getOverrideRoute(this.targetProto[name]);
      const route = routesSchema.find((r) => isEqual(r.name, override));

      if (override && route && route.enable) {
        // get metadata
        const interceptors = R.getInterceptors(this.targetProto[name]);
        const baseInterceptors = R.getInterceptors(this.targetProto[override]);
        const baseAction = R.getAction(this.targetProto[override]);
        const operation = Swagger.getOperation(this.targetProto[name]);
        const baseOperation = Swagger.getOperation(this.targetProto[override]);
        const swaggerParams = Swagger.getParams(this.targetProto[name]);
        const baseSwaggerParams = Swagger.getParams(this.targetProto[override]);
        const responseOk = Swagger.getResponseOk(this.targetProto[name]);
        const baseResponseOk = Swagger.getResponseOk(this.targetProto[override]);
        // set metadata
        R.setInterceptors([...baseInterceptors, ...interceptors], this.targetProto[name]);
        R.setAction(baseAction, this.targetProto[name]);
        Swagger.setOperation({ ...baseOperation, ...operation }, this.targetProto[name]);
        Swagger.setParams(
          [...baseSwaggerParams, ...swaggerParams],
          this.targetProto[name],
        );
        Swagger.setResponseOk(
          { ...baseResponseOk, ...responseOk },
          this.targetProto[name],
        );
        this.overrideParsedBodyDecorator(override, name);
        // enable route
        R.setRoute(route, this.targetProto[name]);
        route.override = true;
      }
    });
  }

  protected enableRoutes(routesSchema: BaseRoute[]) {
    routesSchema.forEach((route) => {
      if (!route.override && route.enable) {
        R.setRoute(route, this.targetProto[route.name]);
      }
    });
  }

  protected overrideParsedBodyDecorator(override: BaseRouteName, name: string) {
    const allowed = [
      'createManyBase',
      'createOneBase',
      'updateOneBase',
      'replaceOneBase',
    ] as BaseRouteName[];
    const withBody = isIn(override, allowed);
    const parsedBody = R.getParsedBody(this.targetProto[name]);

    if (withBody && parsedBody) {
      const baseKey = `${RouteParamtypes.BODY}:1`;
      const key = `${RouteParamtypes.BODY}:${parsedBody.index}`;
      const baseRouteArgs = R.getRouteArgs(this.target, override);
      const routeArgs = R.getRouteArgs(this.target, name);
      const baseBodyArg = baseRouteArgs[baseKey];
      R.setRouteArgs(
        {
          ...routeArgs,
          [key]: {
            ...baseBodyArg,
            index: parsedBody.index,
          },
        },
        this.target,
        name,
      );

      /* istanbul ignore else */
      if (isEqual(override, 'createManyBase')) {
        const paramTypes = R.getRouteArgsTypes(this.targetProto, name);
        const metatype = paramTypes[parsedBody.index];
        const types = [String, Boolean, Number, Array, Object];
        const toCopy =
          isIn(metatype, types) || /* istanbul ignore next */ isNil(metatype);

        /* istanbul ignore else */
        if (toCopy) {
          const baseParamTypes = R.getRouteArgsTypes(this.targetProto, override);
          const baseMetatype = baseParamTypes[1];
          paramTypes.splice(parsedBody.index, 1, baseMetatype);
          R.setRouteArgsTypes(paramTypes, this.targetProto, name);
        }
      }
    }
  }

  /**
   * get the params that has `primary: true`
   * @returns
   */
  protected getPrimaryParams(): string[] {
    return objKeys(this.options.params).filter(
      (param) => this.options.params![param] && this.options.params![param].primary,
    );
  }

  protected setBaseRouteMeta(name: BaseRouteName) {
    this.setRouteArgs(name);
    this.setRouteArgsTypes(name);
    this.setInterceptors(name);
    this.setAction(name);
    this.setSwaggerOperation(name);
    this.setSwaggerPathParams(name);
    this.setSwaggerQueryParams(name);
    this.setSwaggerResponseOk(name);
    // set decorators after Swagger so metadata can be overwritten
    this.setDecorators(name);
  }

  /**
   * generate body DTO
   * and add the NestJs ValidationPipe to create, update and replace operations
   * ValidationPipe.group option is used to distinguish between the DTO for creating and the DTO for updating
   * for example each prop in body is optional in "update", but required in "create" operation
   * https://gid-oss.github.io/dataui-nestjs-crud/controllers/#request-validation
   *
   * ```
   * class UserEntity{
   *   @IsOptional({ groups: [UPDATE] })
   *   @IsNotEmpty({ groups: [CREATE] })
   *   @Column({ ...})
   *   name: string;
   * }
   * ```
   * @param name
   */
  protected setRouteArgs(name: BaseRouteName) {
    let rest = {};
    const routes: BaseRouteName[] = [
      'createManyBase',
      'createOneBase',
      'updateOneBase',
      'replaceOneBase',
    ];

    //  add ValidationPipe to create, update and replace operations
    if (isIn(name, routes)) {
      const action = this.routeNameAction(name);
      const hasDto = !isNil(this.options.dto![action]);
      const { UPDATE, CREATE } = CrudValidationGroups;
      const groupEnum = isIn(name, ['updateOneBase', 'replaceOneBase']) ? UPDATE : CREATE;
      const group = !hasDto ? groupEnum : undefined;

      rest = R.setBodyArg(1, [Validation.getValidationPipe(this.options, group)]);
    }

    R.setRouteArgs({ ...R.setParsedRequestArg(0), ...rest }, this.target, name);
  }

  protected setRouteArgsTypes(name: BaseRouteName) {
    if (isEqual(name, 'createManyBase')) {
      const bulkDto = Validation.createBulkDto(this.options);
      R.setRouteArgsTypes([Object, bulkDto], this.targetProto, name);
    } else if (isIn(name, ['createOneBase', 'updateOneBase', 'replaceOneBase'])) {
      const action = this.routeNameAction(name);
      const dto = this.options.dto![action] || this.modelType;
      R.setRouteArgsTypes([Object, dto], this.targetProto, name);
    } else {
      R.setRouteArgsTypes([Object], this.targetProto, name);
    }
  }

  /**
   * add metadata for interceptors to the routes
   * including the built-in CrudRequestInterceptor, CrudResponseInterceptor
   * and the interceptors provided by the user via options
   * @param name
   */
  protected setInterceptors(name: BaseRouteName) {
    const interceptors = this.options.routes![name]!.interceptors;
    R.setInterceptors(
      [
        CrudRequestInterceptor,
        CrudResponseInterceptor,
        ...(isArrayFull(interceptors) ? /* istanbul ignore next */ interceptors! : []),
      ],
      this.targetProto[name],
    );
  }

  protected setDecorators(name: BaseRouteName) {
    const decorators = this.options.routes![name]!.decorators;
    R.setDecorators(
      isArrayFull(decorators) ? /* istanbul ignore next */ decorators! : [],
      this.targetProto,
      name,
    );
  }

  /**
   * add metadata for the action's name of the operation to the route method
   * @param name
   */
  protected setAction(name: BaseRouteName) {
    R.setAction(this.actionsMap[name], this.targetProto[name]);
  }

  /**
   * generate Swagger response DTO for each operation
   * delegates to SwaggerMetadataGenerator
   */
  protected setResponseModels(): void {
    this.swaggerGenerator.setResponseModels();
  }

  /**
   * add metadata for Swagger's @ApiOperation() to the method
   * delegates to SwaggerMetadataGenerator
   */
  protected setSwaggerOperation(name: BaseRouteName): void {
    this.swaggerGenerator.setOperation(name);
  }

  /**
   * add metadata for Swagger's path params to the method
   * delegates to SwaggerMetadataGenerator
   */
  protected setSwaggerPathParams(name: BaseRouteName): void {
    this.swaggerGenerator.setPathParams(name);
  }

  /**
   * add metadata for Swagger's @ApiQuery()
   * delegates to SwaggerMetadataGenerator
   */
  protected setSwaggerQueryParams(name: BaseRouteName): void {
    this.swaggerGenerator.setQueryParams(name);
  }

  /**
   * add metadata for Swagger's response
   * delegates to SwaggerMetadataGenerator
   */
  protected setSwaggerResponseOk(name: BaseRouteName): void {
    this.swaggerGenerator.setResponseOk(name);
  }

  /**
   * get the Action's name
   * @param name the route's name, such as getManyBase, createOneBase, ...
   * @returns
   * @example getOneBase -> get
   * @example createOneBase -> create
   */
  protected routeNameAction(name: BaseRouteName): string {
    return (
      name.split('OneBase')[0] || /* istanbul ignore next */ name.split('ManyBase')[0]
    );
  }
}
