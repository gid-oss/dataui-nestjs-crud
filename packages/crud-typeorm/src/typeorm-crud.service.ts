import {
  CreateManyDto,
  CrudRequest,
  CrudRequestOptions,
  CrudService,
  CustomOperators,
  GetManyDefaultResponse,
  JoinOption,
  JoinOptions,
  QueryOptions,
} from '@dataui/crud';
import {
  ComparisonOperator,
  ParsedRequestParams,
  QueryFilter,
  QueryJoin,
  QuerySort,
  SCondition,
  SConditionKey,
} from '@dataui/crud-request';
import {
  ClassType,
  getDateString,
  hasLength,
  isArrayFull,
  isDate,
  isNil,
  isNull,
  isObject,
  isUndefined,
  objKeys,
} from '@dataui/crud-util';
import { oO } from '@zmotivat0r/o0';
import { plainToClass } from 'class-transformer';
import {
  Brackets,
  ColumnType,
  DataSourceOptions,
  DeepPartial,
  EntityMetadata,
  NotBrackets,
  ObjectLiteral,
  Repository,
  SelectQueryBuilder,
  WhereExpressionBuilder,
} from 'typeorm';

interface IAllowedRelation {
  alias?: string;
  nested: boolean;
  name: string;
  path: string;
  columns: string[];
  primaryColumns: string[];
  allowedColumns: string[];
}

/** A json/jsonb column and the path of a value inside it (empty for the column itself). */
interface IJsonField {
  alias: string;
  column: string;
  path: string[];
}

export class TypeOrmCrudService<T> extends CrudService<T, DeepPartial<T>> {
  protected dbName: DataSourceOptions['type'];
  protected entityColumns: string[];
  protected entityPrimaryColumns: string[];
  protected entityHasDeleteColumn: boolean = false;
  protected entityColumnsHash: ObjectLiteral = {};
  protected joinAliasesMetadata: Map<string, EntityMetadata> = new Map();
  protected joinRelationsAliases: Map<string, string> = new Map();
  protected joinAliasesRelations: Map<string, string> = new Map();
  protected entityRelationsHash: Map<string, IAllowedRelation> = new Map();
  protected sqlInjectionRegEx: RegExp[] = [
    /(%27)|(\')|(--)|(%23)|(#)/gi,
    /((%3D)|(=))[^\n]*((%27)|(\')|(--)|(%3B)|(;))/gi,
    /w*((%27)|(\'))((%6F)|o|(%4F))((%72)|r|(%52))/gi,
    /((%27)|(\'))union/gi,
  ];

  constructor(protected repo: Repository<T>) {
    super();

    this.dbName = this.repo.metadata.connection.options.type;
    this.onInitMapEntityColumns();
  }

  public get findOne(): Repository<T>['findOne'] {
    return this.repo.findOne.bind(this.repo);
  }

  public get findOneBy(): Repository<T>['findOneBy'] {
    return this.repo.findOneBy.bind(this.repo);
  }

  public get find(): Repository<T>['find'] {
    return this.repo.find.bind(this.repo);
  }

  public get count(): Repository<T>['count'] {
    return this.repo.count.bind(this.repo);
  }

  protected get entityType(): ClassType<T> {
    return this.repo.target as ClassType<T>;
  }

  protected get alias(): string {
    return this.repo.metadata.targetName;
  }

  /**
   * Get many
   * @param req
   */
  public async getMany(req: CrudRequest): Promise<GetManyDefaultResponse<T> | T[]> {
    const { parsed, options } = req;
    const builder = await this.createBuilder(parsed, options);
    return this.doGetMany(builder, parsed, options);
  }

  /**
   * Get one
   * @param req
   */
  public async getOne(req: CrudRequest): Promise<T> {
    return this.getOneOrFail(req);
  }

  /**
   * Create one
   * @param req
   * @param dto
   */
  public async createOne(req: CrudRequest, dto: DeepPartial<T>): Promise<T> {
    const { returnShallow } = req.options.routes.createOneBase;
    const entity = this.prepareEntityBeforeSave(dto, req.parsed);

    /* istanbul ignore if */
    if (!entity) {
      this.throwBadRequestException(`Empty data. Nothing to save.`);
    }

    const saved = await this.repo.save<any>(entity);

    if (returnShallow) {
      return saved;
    } else {
      const primaryParams = this.getPrimaryParams(req.options);

      /* istanbul ignore next */
      if (!primaryParams.length && primaryParams.some((p) => isNil(saved[p]))) {
        return saved;
      } else {
        req.parsed.search = primaryParams.reduce(
          (acc, p) => ({ ...acc, [p]: saved[p] }),
          {},
        );
        return this.getOneOrFail(req);
      }
    }
  }

  /**
   * Create many
   * @param req
   * @param dto
   */
  public async createMany(
    req: CrudRequest,
    dto: CreateManyDto<DeepPartial<T>>,
  ): Promise<T[]> {
    /* istanbul ignore if */
    if (!isObject(dto) || !isArrayFull(dto.bulk)) {
      this.throwBadRequestException(`Empty data. Nothing to save.`);
    }

    const bulk = dto.bulk
      .map((one) => this.prepareEntityBeforeSave(one, req.parsed))
      .filter((d) => !isUndefined(d));

    /* istanbul ignore if */
    if (!hasLength(bulk)) {
      this.throwBadRequestException(`Empty data. Nothing to save.`);
    }

    return this.repo.save<any>(bulk, { chunk: 50 });
  }

  /**
   * Update one
   * @param req
   * @param dto
   */
  public async updateOne(req: CrudRequest, dto: DeepPartial<T>): Promise<T> {
    const { allowParamsOverride, returnShallow } = req.options.routes.updateOneBase;
    const paramsFilters = this.getParamFilters(req.parsed);
    // disable cache while updating
    req.options.query.cache = false;
    const found = await this.getOneOrFail(req, returnShallow);

    const toSave = !allowParamsOverride
      ? { ...found, ...dto, ...paramsFilters, ...req.parsed.authPersist }
      : { ...found, ...dto, ...req.parsed.authPersist };
    const updated = await this.repo.save(
      plainToClass(
        this.entityType,
        toSave,
        req.parsed.classTransformOptions,
      ) as unknown as DeepPartial<T>,
    );

    if (returnShallow) {
      return updated;
    } else {
      req.parsed.paramsFilter.forEach((filter) => {
        filter.value = updated[filter.field];
      });

      return this.getOneOrFail(req);
    }
  }

  /**
   * Recover one
   * @param req
   * @param dto
   */
  public async recoverOne(req: CrudRequest): Promise<T> {
    // disable cache while recovering
    req.options.query.cache = false;
    const found = await this.getOneOrFail(req, false, true);
    return this.repo.recover(found as DeepPartial<T>);
  }

  /**
   * Replace one
   * @param req
   * @param dto
   */
  public async replaceOne(req: CrudRequest, dto: DeepPartial<T>): Promise<T> {
    const { allowParamsOverride, returnShallow } = req.options.routes.replaceOneBase;
    const paramsFilters = this.getParamFilters(req.parsed);
    // disable cache while replacing
    req.options.query.cache = false;
    const [_, found] = await oO(this.getOneOrFail(req, returnShallow));
    const toSave = !allowParamsOverride
      ? { ...(found || {}), ...dto, ...paramsFilters, ...req.parsed.authPersist }
      : {
          ...(found || /* istanbul ignore next */ {}),
          ...paramsFilters,
          ...dto,
          ...req.parsed.authPersist,
        };
    const replaced = await this.repo.save(
      plainToClass(
        this.entityType,
        toSave,
        req.parsed.classTransformOptions,
      ) as unknown as DeepPartial<T>,
    );

    if (returnShallow) {
      return replaced;
    } else {
      const primaryParams = this.getPrimaryParams(req.options);

      /* istanbul ignore if */
      if (!primaryParams.length) {
        return replaced;
      }

      req.parsed.search = primaryParams.reduce(
        (acc, p) => ({ ...acc, [p]: replaced[p] }),
        {},
      );
      return this.getOneOrFail(req);
    }
  }

  /**
   * Delete one
   * @param req
   */
  public async deleteOne(req: CrudRequest): Promise<void | T> {
    const { returnDeleted } = req.options.routes.deleteOneBase;
    // disable cache while deleting
    req.options.query.cache = false;
    const found = await this.getOneOrFail(req, returnDeleted);
    const toReturn = returnDeleted
      ? plainToClass(this.entityType, { ...found }, req.parsed.classTransformOptions)
      : undefined;
    const deleted =
      req.options.query.softDelete === true
        ? await this.repo.softRemove(found as DeepPartial<T>)
        : await this.repo.remove(found);
    return toReturn;
  }

  public getParamFilters(parsed: CrudRequest['parsed']): ObjectLiteral {
    const filters = {};

    /* istanbul ignore else */
    if (hasLength(parsed.paramsFilter)) {
      for (const filter of parsed.paramsFilter) {
        filters[filter.field] = filter.value;
      }
    }

    return filters;
  }

  /**
   * Create TypeOrm QueryBuilder
   * @param parsed
   * @param options
   * @param many
   */
  public async createBuilder(
    parsed: ParsedRequestParams,
    options: CrudRequestOptions,
    many = true,
    withDeleted = false,
  ): Promise<SelectQueryBuilder<T>> {
    // create query builder
    const builder = this.repo.createQueryBuilder(this.alias);
    // get select fields
    const select = this.getSelect(parsed, options.query);
    // select fields
    builder.select(select);

    // if soft deleted is enabled add where statement to filter deleted records
    if (this.entityHasDeleteColumn && options.query.softDelete) {
      if (parsed.includeDeleted === 1 || withDeleted) {
        builder.withDeleted();
      }
    }

    const joinOptions = options.query?.join || {};
    // the search runs before the joins and may use the alias of a joined relation
    this.setJoinAliasesMetadata(joinOptions);

    // search
    this.setSearchCondition(builder, parsed.search, options.operators?.custom);

    // set joins
    const allowedJoins = objKeys(joinOptions);

    if (hasLength(allowedJoins)) {
      const eagerJoins: any = {};

      for (let i = 0; i < allowedJoins.length; i++) {
        /* istanbul ignore else */
        if (joinOptions[allowedJoins[i]].eager) {
          const cond = parsed.join.find((j) => j && j.field === allowedJoins[i]) || {
            field: allowedJoins[i],
          };
          this.setJoin(cond, joinOptions, builder);
          eagerJoins[allowedJoins[i]] = true;
        }
      }

      if (isArrayFull(parsed.join)) {
        for (let i = 0; i < parsed.join.length; i++) {
          /* istanbul ignore else */
          if (!eagerJoins[parsed.join[i].field]) {
            this.setJoin(parsed.join[i], joinOptions, builder);
          }
        }
      }
    }

    /* istanbul ignore else */
    if (many) {
      // set sort (order by)
      const sort = this.getSort(parsed, options.query);
      builder.orderBy(this.selectSortExpressions(builder, sort));

      // set take
      const take = this.getTake(parsed, options.query);
      /* istanbul ignore else */
      if (isFinite(take)) {
        builder.take(take);
      }

      // set skip
      const skip = this.getSkip(parsed, take);
      /* istanbul ignore else */
      if (isFinite(skip)) {
        builder.skip(skip);
      }
    }

    // set cache
    /* istanbul ignore else */
    if (options.query.cache && parsed.cache !== 0) {
      builder.cache(options.query.cache);
    }

    return builder;
  }

  /**
   * depends on paging call `SelectQueryBuilder#getMany` or `SelectQueryBuilder#getManyAndCount`
   * helpful for overriding `TypeOrmCrudService#getMany`
   * @see getMany
   * @see SelectQueryBuilder#getMany
   * @see SelectQueryBuilder#getManyAndCount
   * @param builder
   * @param query
   * @param options
   */
  protected async doGetMany(
    builder: SelectQueryBuilder<T>,
    query: ParsedRequestParams,
    options: CrudRequestOptions,
  ): Promise<GetManyDefaultResponse<T> | T[]> {
    if (this.decidePagination(query, options)) {
      const [data, total] = await builder.getManyAndCount();
      const limit = builder.expressionMap.take;
      const offset = builder.expressionMap.skip;

      return this.createPageInfo(data, total, limit || total, offset || 0);
    }

    return builder.getMany();
  }

  protected onInitMapEntityColumns() {
    this.entityColumns = this.repo.metadata.columns.map((prop) => {
      // In case column is an embedded, use the propertyPath to get complete path
      if (prop.embeddedMetadata) {
        this.entityColumnsHash[prop.propertyPath] = prop.databasePath;
        return prop.propertyPath;
      }
      this.entityColumnsHash[prop.propertyName] = prop.databasePath;
      return prop.propertyName;
    });
    this.entityPrimaryColumns = this.repo.metadata.columns
      .filter((prop) => prop.isPrimary)
      .map((prop) => prop.propertyName);
    this.entityHasDeleteColumn =
      this.repo.metadata.columns.filter((prop) => prop.isDeleteDate).length > 0;
  }

  protected async getOneOrFail(
    req: CrudRequest,
    shallow = false,
    withDeleted = false,
  ): Promise<T> {
    const { parsed, options } = req;
    const builder = shallow
      ? this.repo.createQueryBuilder(this.alias)
      : await this.createBuilder(parsed, options, true, withDeleted);

    if (shallow) {
      this.setJoinAliasesMetadata(options.query?.join || {});
      this.setSearchCondition(builder, parsed.search, options.operators?.custom);
    }

    const found = withDeleted
      ? await builder.withDeleted().getOne()
      : await builder.getOne();

    if (!found) {
      this.throwNotFoundException(this.alias);
    }

    return found;
  }

  protected prepareEntityBeforeSave(
    dto: DeepPartial<T>,
    parsed: CrudRequest['parsed'],
  ): T {
    /* istanbul ignore if */
    if (!isObject(dto)) {
      return undefined;
    }

    if (hasLength(parsed.paramsFilter)) {
      for (const filter of parsed.paramsFilter) {
        dto[filter.field] = filter.value;
      }
    }

    /* istanbul ignore if */
    if (!hasLength(objKeys(dto))) {
      return undefined;
    }

    return dto instanceof this.entityType
      ? Object.assign(dto, parsed.authPersist)
      : plainToClass(
          this.entityType,
          { ...dto, ...parsed.authPersist },
          parsed.classTransformOptions,
        );
  }

  protected getAllowedColumns(columns: string[], options: QueryOptions): string[] {
    return (!options.exclude || !options.exclude.length) &&
      (!options.allow || /* istanbul ignore next */ !options.allow.length)
      ? columns
      : columns.filter(
          (column) =>
            (options.exclude && options.exclude.length
              ? !options.exclude.some((col) => col === column)
              : /* istanbul ignore next */ true) &&
            (options.allow && options.allow.length
              ? options.allow.some((col) => col === column)
              : /* istanbul ignore next */ true),
        );
  }

  protected getEntityColumns(entityMetadata: EntityMetadata): {
    columns: string[];
    primaryColumns: string[];
  } {
    const columns =
      entityMetadata.columns.map((prop) => prop.propertyPath) ||
      /* istanbul ignore next */ [];
    const primaryColumns =
      entityMetadata.primaryColumns.map((prop) => prop.propertyPath) ||
      /* istanbul ignore next */ [];

    return { columns, primaryColumns };
  }

  protected getRelationMetadata(field: string, options: JoinOption): IAllowedRelation {
    try {
      let allowedRelation;
      let nested = false;

      if (this.entityRelationsHash.has(field)) {
        allowedRelation = this.entityRelationsHash.get(field);
      } else {
        const fields = field.split('.');
        let relationMetadata: EntityMetadata;
        let name: string;
        let path: string;
        let parentPath: string;

        if (fields.length === 1) {
          const found = this.repo.metadata.relations.find(
            (one) => one.propertyName === fields[0],
          );

          if (found) {
            name = fields[0];
            path = `${this.alias}.${fields[0]}`;
            relationMetadata = found.inverseEntityMetadata;
          }
        } else {
          nested = true;
          parentPath = '';

          const reduced = fields.reduce(
            (res, propertyName: string, i) => {
              const found = res.relations.length
                ? res.relations.find((one) => one.propertyName === propertyName)
                : null;
              relationMetadata = found ? found.inverseEntityMetadata : null;
              const relations = relationMetadata ? relationMetadata.relations : [];
              name = propertyName;

              if (i !== fields.length - 1) {
                parentPath = !parentPath
                  ? propertyName
                  : /* istanbul ignore next */ `${parentPath}.${propertyName}`;
              }

              return {
                relations,
                relationMetadata,
              };
            },
            {
              relations: this.repo.metadata.relations,
              relationMetadata: null,
            },
          );

          relationMetadata = reduced.relationMetadata;
        }

        if (relationMetadata) {
          const { columns, primaryColumns } = this.getEntityColumns(relationMetadata);

          if (!path && parentPath) {
            const parentAllowedRelation = this.entityRelationsHash.get(parentPath);

            /* istanbul ignore next */
            if (parentAllowedRelation) {
              path = parentAllowedRelation.alias
                ? `${parentAllowedRelation.alias}.${name}`
                : field;
            }
          }

          allowedRelation = {
            alias: options.alias,
            name,
            path,
            columns,
            nested,
            primaryColumns,
          };
        }
      }

      if (allowedRelation) {
        const allowedColumns = this.getAllowedColumns(allowedRelation.columns, options);
        const toSave: IAllowedRelation = { ...allowedRelation, allowedColumns };

        this.entityRelationsHash.set(field, toSave);

        if (options.alias) {
          this.entityRelationsHash.set(options.alias, toSave);
        }

        return toSave;
      }
    } catch (_) {
      /* istanbul ignore next */
      return null;
    }
  }

  private convertArrayToQuery(data: { str: string; params: { [key: string]: any } }[]): {
    str: string;
    params: { [key: string]: any };
  } {
    const queryStringParts: string[] = [];
    const params: { [key: string]: any } = {};

    for (const item of data) {
      const { str, params: itemParams } = item;
      queryStringParts.push(str);
      Object.assign(params, itemParams);
    }

    const combinedString = queryStringParts.join(' AND ');

    return { str: combinedString, params };
  }

  protected setJoin(
    cond: QueryJoin,
    joinOptions: JoinOptions,
    builder: SelectQueryBuilder<T>,
  ) {
    const options = joinOptions[cond.field];

    if (!options) {
      console.warn(
        'relation "' +
          cond.field +
          '" not found in allowed relations in the controller. Did you mean to use one of these? [' +
          Object.keys(joinOptions).join(', ') +
          ']',
      );
      return true;
    }

    const allowedRelation = this.getRelationMetadata(cond.field, options);

    if (!allowedRelation) {
      return true;
    }

    const relationType = options.required ? 'innerJoin' : 'leftJoin';
    const alias = options.alias ? options.alias : allowedRelation.name;

    if (cond.on) {
      const conds = cond.on.map((condition, i) =>
        this.mapOperatorsToQuery(condition, `andCondition${i}`, {}),
      );
      const { str, params } = this.convertArrayToQuery(conds);
      builder[relationType](allowedRelation.path, alias, str, params);
    } else {
      builder[relationType](allowedRelation.path, alias);
    }

    if (options.select !== false) {
      const columns = isArrayFull(cond.select)
        ? cond.select.filter((column) =>
            allowedRelation.allowedColumns.some((allowed) => allowed === column),
          )
        : allowedRelation.allowedColumns;

      const select = [
        ...new Set([
          ...allowedRelation.primaryColumns,
          ...(isArrayFull(options.persist) ? options.persist : []),
          ...columns,
        ]),
      ].map((col) => `${alias}.${col}`);

      builder.addSelect(Array.from(new Set(select)));
    }
  }

  protected setAndWhere(
    cond: QueryFilter,
    i: any,
    builder: SelectQueryBuilder<T> | WhereExpressionBuilder,
    customOperators: CustomOperators,
  ) {
    const { str, params } = this.mapOperatorsToQuery(
      cond,
      `andWhere${i}`,
      customOperators,
    );
    builder.andWhere(str, params);
  }

  protected setOrWhere(
    cond: QueryFilter,
    i: any,
    builder: SelectQueryBuilder<T> | WhereExpressionBuilder,
    customOperators: CustomOperators,
  ) {
    const { str, params } = this.mapOperatorsToQuery(
      cond,
      `orWhere${i}`,
      customOperators,
    );
    builder.orWhere(str, params);
  }

  protected setSearchCondition(
    builder: SelectQueryBuilder<T>,
    search: SCondition,
    customOperators: CustomOperators,
    condition: SConditionKey = '$and',
  ) {
    /* istanbul ignore else */
    if (isObject(search)) {
      const keys = objKeys(search);
      /* istanbul ignore else */
      if (keys.length) {
        // search: {$not: [...]}
        if (isArrayFull(search.$not)) {
          this.builderAddBrackets(
            builder,
            condition,
            new Brackets((qb: any) => {
              search.$not.forEach((item: any) => {
                this.setSearchCondition(qb, item, customOperators, '$and');
              });
            }),
            true,
          );
        }
        // search: {$and: [...], ...}
        else if (isArrayFull(search.$and)) {
          // search: {$and: [{}]}
          if (search.$and.length === 1) {
            this.setSearchCondition(builder, search.$and[0], customOperators, condition);
          }
          // search: {$and: [{}, {}, ...]}
          else {
            this.builderAddBrackets(
              builder,
              condition,
              new Brackets((qb: any) => {
                search.$and.forEach((item: any) => {
                  this.setSearchCondition(qb, item, customOperators, '$and');
                });
              }),
            );
          }
        }
        // search: {$or: [...], ...}
        else if (isArrayFull(search.$or)) {
          // search: {$or: [...]}
          if (keys.length === 1) {
            // search: {$or: [{}]}
            if (search.$or.length === 1) {
              this.setSearchCondition(builder, search.$or[0], customOperators, condition);
            }
            // search: {$or: [{}, {}, ...]}
            else {
              this.builderAddBrackets(
                builder,
                condition,
                new Brackets((qb: any) => {
                  search.$or.forEach((item: any) => {
                    this.setSearchCondition(qb, item, customOperators, '$or');
                  });
                }),
              );
            }
          }
          // search: {$or: [...], foo, ...}
          else {
            this.builderAddBrackets(
              builder,
              condition,
              new Brackets((qb: any) => {
                keys.forEach((field: string) => {
                  if (field !== '$or') {
                    const value = search[field];
                    if (!isObject(value)) {
                      this.builderSetWhere(qb, '$and', field, value, customOperators);
                    } else {
                      this.setSearchFieldObjectCondition(
                        qb,
                        '$and',
                        field,
                        value,
                        customOperators,
                      );
                    }
                  } else {
                    if (search.$or.length === 1) {
                      this.setSearchCondition(
                        builder,
                        search.$or[0],
                        customOperators,
                        '$and',
                      );
                    } else {
                      this.builderAddBrackets(
                        qb,
                        '$and',
                        new Brackets((qb2: any) => {
                          search.$or.forEach((item: any) => {
                            this.setSearchCondition(qb2, item, customOperators, '$or');
                          });
                        }),
                      );
                    }
                  }
                });
              }),
            );
          }
        }
        // search: {...}
        else {
          // search: {foo}
          if (keys.length === 1) {
            const field = keys[0];
            const value = search[field];
            if (!isObject(value)) {
              this.builderSetWhere(builder, condition, field, value, customOperators);
            } else {
              this.setSearchFieldObjectCondition(
                builder,
                condition,
                field,
                value,
                customOperators,
              );
            }
          }
          // search: {foo, ...}
          else {
            this.builderAddBrackets(
              builder,
              condition,
              new Brackets((qb: any) => {
                keys.forEach((field: string) => {
                  const value = search[field];
                  if (!isObject(value)) {
                    this.builderSetWhere(qb, '$and', field, value, customOperators);
                  } else {
                    this.setSearchFieldObjectCondition(
                      qb,
                      '$and',
                      field,
                      value,
                      customOperators,
                    );
                  }
                });
              }),
            );
          }
        }
      }
    }
  }

  protected builderAddBrackets(
    builder: SelectQueryBuilder<T>,
    condition: SConditionKey,
    brackets: Brackets,
    negated: boolean = false,
  ) {
    const where = negated ? new NotBrackets(brackets.whereFactory) : brackets;

    if (condition === '$and') {
      builder.andWhere(where);
    } else {
      builder.orWhere(where);
    }
  }

  protected builderSetWhere(
    builder: SelectQueryBuilder<T>,
    condition: SConditionKey,
    field: string,
    value: any,
    customOperators: CustomOperators,
    operator: ComparisonOperator = '$eq',
  ) {
    const time = process.hrtime();
    // const index = `${field}${time[0]}${time[1]}`;
    /**
     * Correcting the Error [Invalid Column Name] or [ syntax error at or near \":\".]
     * When using filter or search in relational/nested entities.
     */
    const safeFieldName = field.replace(/./g, '_');
    const index = `${safeFieldName}${time[0]}${time[1]}`;

    const args = [
      { field, operator: isNull(value) ? '$isnull' : operator, value },
      index,
      builder,
      customOperators,
    ];
    const fn = condition === '$and' ? this.setAndWhere : this.setOrWhere;
    fn.apply(this, args);
  }

  protected setSearchFieldObjectCondition(
    builder: SelectQueryBuilder<T>,
    condition: SConditionKey,
    field: string,
    object: any,
    customOperators: CustomOperators,
  ) {
    /* istanbul ignore else */
    if (isObject(object)) {
      const operators = objKeys(object);

      if (operators.length === 1 && operators[0] !== '$or') {
        const operator = operators[0] as ComparisonOperator;
        const value = object[operator];
        this.builderSetWhere(builder, condition, field, value, customOperators, operator);
      } else {
        this.builderAddBrackets(
          builder,
          condition,
          new Brackets((qb: any) => {
            operators.forEach((operator: ComparisonOperator) => {
              const value = object[operator];

              if (operator !== '$or') {
                this.builderSetWhere(
                  qb,
                  condition,
                  field,
                  value,
                  customOperators,
                  operator,
                );
              } else {
                const orKeys = objKeys(object.$or);

                if (orKeys.length === 1) {
                  this.setSearchFieldObjectCondition(
                    qb,
                    condition,
                    field,
                    object.$or,
                    customOperators,
                  );
                } else {
                  this.builderAddBrackets(
                    qb,
                    condition,
                    new Brackets((qb2: any) => {
                      this.setSearchFieldObjectCondition(
                        qb2,
                        '$or',
                        field,
                        object.$or,
                        customOperators,
                      );
                    }),
                  );
                }
              }
            });
          }),
        );
      }
    }
  }

  protected getSelect(query: ParsedRequestParams, options: QueryOptions): string[] {
    const allowed = this.getAllowedColumns(this.entityColumns, options);

    const columns =
      query.fields && query.fields.length
        ? query.fields.filter((field) => allowed.some((col) => field === col))
        : allowed;

    const select = [
      ...new Set([
        ...(options.persist && options.persist.length ? options.persist : []),
        ...columns,
        ...this.entityPrimaryColumns,
      ]),
    ].map((col) => `${this.alias}.${col}`);

    return Array.from(new Set(select));
  }

  protected getSort(query: ParsedRequestParams, options: QueryOptions) {
    return query.sort && query.sort.length
      ? this.mapSort(query.sort)
      : options.sort && options.sort.length
      ? this.mapSort(options.sort)
      : {};
  }

  protected getFieldWithAlias(field: string, sort: boolean = false) {
    // Cases 2 and `default` below return the field unquoted, so an unchecked
    // field name reaches the SQL verbatim and can inject.
    if (!this.isValidFieldName(field)) {
      this.throwBadRequestException(`Invalid field name: "${field}"`);
    }

    /* istanbul ignore next */
    const i = ['mysql', 'mariadb'].includes(this.dbName) ? '`' : '"';
    const cols = field.split('.');

    // json column with a dotted path, e.g. `metadata.address.city`
    const json = this.getJsonField(field);
    if (json && json.path.length) {
      return sort ? this.getJsonSortExpression(json) : this.getJsonTextExpression(json);
    }

    // json column of a joined relation: the relation may be joined under an alias
    if (json && cols.length > 1) {
      return sort ? `${json.alias}.${cols[cols.length - 1]}` : this.getJsonColumn(json);
    }

    switch (cols.length) {
      case 1:
        if (sort) {
          return `${this.alias}.${field}`;
        }

        const dbColName =
          this.entityColumnsHash[field] !== field ? this.entityColumnsHash[field] : field;

        return `${i}${this.alias}${i}.${i}${dbColName}${i}`;
      case 2:
        return field;
      default:
        return cols.slice(cols.length - 2, cols.length).join('.');
    }
  }

  // A plain identifier or dot-separated identifiers, e.g. `name`, `relation.name`.
  protected isValidFieldName(field: string): boolean {
    return /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/.test(field);
  }

  protected isMysql(): boolean {
    return ['mysql', 'mariadb'].includes(this.dbName);
  }

  /**
   * Remembers, for the join options of the current request, the entity behind
   * each `alias` and the alias of each relation that has one. Controllers that
   * share a service may give the same alias to different relations, so nothing
   * is kept from one request to the next.
   */
  protected setJoinAliasesMetadata(joinOptions: JoinOptions) {
    this.joinAliasesMetadata = new Map();
    this.joinRelationsAliases = new Map();
    this.joinAliasesRelations = new Map();

    for (const field of objKeys(joinOptions)) {
      const alias = joinOptions[field] && joinOptions[field].alias;

      if (alias) {
        let metadata = this.repo.metadata;

        for (const relationName of field.split('.')) {
          const relation =
            metadata &&
            metadata.relations.find((rel) => rel.propertyName === relationName);
          metadata = relation ? relation.inverseEntityMetadata : undefined;
        }

        if (metadata) {
          this.joinAliasesMetadata.set(alias, metadata);
          this.joinRelationsAliases.set(field, alias);
          this.joinAliasesRelations.set(alias, field);
        }
      }
    }
  }

  /**
   * Resolves a field that is a json/jsonb column (`metadata`,
   * `relation.metadata`) or a path inside one (`metadata.address.city`,
   * `relation.metadata.country`). Returns `undefined` for any other field.
   */
  protected getJsonField(field: string): IJsonField {
    const cols = field.split('.');
    let metadata = this.repo.metadata;
    let alias = this.alias;
    // the relations followed so far, as the join options name them
    let relationPath = '';

    for (let i = 0; i < cols.length; i++) {
      // the relation first: a relation with no foreign key property has a join
      // column of its own name
      const relation = metadata.relations.find((rel) => rel.propertyName === cols[i]);

      if (relation) {
        metadata = relation.inverseEntityMetadata;
        relationPath = relationPath ? `${relationPath}.${cols[i]}` : cols[i];
        // a joined relation is aliased by its `alias` option or by its own name
        alias = this.joinRelationsAliases.get(relationPath) || cols[i];
        continue;
      }

      const column = metadata.ownColumns.find(
        (col) => col.propertyName === cols[i] && !col.embeddedMetadata,
      );

      if (column) {
        return ['json', 'jsonb'].includes(String(column.type))
          ? { alias, column: column.databaseName, path: cols.slice(i + 1) }
          : undefined;
      }

      // then the alias of a join: a column of the entity with the same name wins
      if (i === 0 && this.joinAliasesMetadata.has(cols[i])) {
        metadata = this.joinAliasesMetadata.get(cols[i]);
        relationPath = this.joinAliasesRelations.get(cols[i]);
        alias = cols[i];
        continue;
      }

      return undefined;
    }

    return undefined;
  }

  protected getJsonColumn(json: IJsonField): string {
    const q = this.isMysql() ? '`' : '"';
    return `${q}${json.alias}${q}.${q}${json.column}${q}`;
  }

  /**
   * SQL expression of the text at a path inside a json column, e.g. on PostgreSQL
   * `metadata.country` -> `"alias"."metadata"->>'country'`
   * `metadata.address.city` -> `"alias"."metadata"#>>'{address,city}'`
   * and on MySQL `JSON_UNQUOTE(JSON_EXTRACT(`alias`.`metadata`, '$.address.city'))`,
   * inside a `CASE` that turns a json `null` into `NULL`, as `->>` does:
   * `JSON_UNQUOTE` alone gives the text `null`.
   * The path segments are identifiers: `isValidFieldName` has checked the field.
   */
  protected getJsonTextExpression(json: IJsonField): string {
    const col = this.getJsonColumn(json);

    if (this.isMysql()) {
      const value = `JSON_EXTRACT(${col}, '$.${json.path.join('.')}')`;
      return `(CASE WHEN JSON_TYPE(${value}) = 'NULL' THEN NULL ELSE JSON_UNQUOTE(${value}) END)`;
    }

    return json.path.length === 1
      ? `${col}->>'${json.path[0]}'`
      : `${col}#>>'{${json.path.join(',')}}'`;
  }

  /**
   * SQL expression of the json value at a path inside a json column. Sorting on
   * it keeps the type of the values: numbers are sorted as numbers, not as text.
   */
  protected getJsonSortExpression(json: IJsonField): string {
    const col = this.getJsonColumn(json);

    // a json `null` is sorted as `NULL`, like a missing key
    if (this.isMysql()) {
      const value = `JSON_EXTRACT(${col}, '$.${json.path.join('.')}')`;
      return `(CASE WHEN JSON_TYPE(${value}) = 'NULL' THEN NULL ELSE ${value} END)`;
    }

    return `NULLIF((${col})::jsonb#>'{${json.path.join(',')}}', 'null'::jsonb)`;
  }

  /**
   * Number held by the text expression of a json path, `NULL` when the text is
   * not a number: a row with another kind of value must not fail the query.
   * No `?` in the pattern: the MySQL driver would take it for a parameter.
   */
  protected getJsonNumericExpression(field: string): string {
    // with an optional exponent: json writes large numbers as `1e+21`. The
    // exponent has 3 digits at most: a larger one would overflow the cast
    const pattern = `'^-{0,1}[0-9]+([.][0-9]+){0,1}([eE][+-]{0,1}[0-9]{1,3}){0,1}$'`;

    return this.isMysql()
      ? `(CASE WHEN ${field} REGEXP ${pattern} THEN ${field} + 0 END)`
      : `(CASE WHEN ${field} ~ ${pattern} THEN (${field})::numeric END)`;
  }

  /**
   * TypeORM reads a sort key as `alias.property`, so an expression has to be
   * selected under an alias to be sorted on (a paginated query with joins fails
   * otherwise).
   */
  protected selectSortExpressions(
    builder: SelectQueryBuilder<T>,
    sort: ObjectLiteral,
  ): ObjectLiteral {
    const orderBy: ObjectLiteral = {};

    objKeys(sort).forEach((key, i) => {
      if (this.isValidFieldName(key)) {
        orderBy[key] = sort[key];
      } else {
        const alias = `sort_expression_${i}`;
        builder.addSelect(key, alias);
        orderBy[alias] = sort[key];
      }
    });

    return orderBy;
  }

  protected mapSort(sort: QuerySort[]) {
    const params: ObjectLiteral = {};

    for (let i = 0; i < sort.length; i++) {
      // check the raw field name: the expression built for a json path has
      // quotes of its own, e.g. "alias"."col"->>'key'
      const checkedFiled = this.checkSqlInjection(sort[i].field);
      const field = this.getFieldWithAlias(checkedFiled, true);
      params[field] = sort[i].order;
    }

    return params;
  }

  protected mapOperatorsToQuery(
    cond: QueryFilter,
    param: any,
    customOperators: CustomOperators = {},
  ): { str: string; params: ObjectLiteral } {
    let field = this.getFieldWithAlias(cond.field);
    const likeOperator =
      this.dbName === 'postgres' ? 'ILIKE' : /* istanbul ignore next */ 'LIKE';
    let str: string;
    // NOTE: may be overridden by specific operators
    let params: ObjectLiteral = { [param]: cond.value };

    if (cond.operator[0] !== '$') {
      cond.operator = ('$' + cond.operator) as ComparisonOperator;
    }

    const json = this.getJsonField(cond.field);

    if (json && json.path.length) {
      const values: any[] = Array.isArray(cond.value) ? cond.value : [cond.value];

      // the value at a json path is extracted as text: compare it as a number
      // when the filter gives numbers, as text otherwise. The request parser
      // leaves some numbers as strings (`9.0`, `1e21`).
      const numeric =
        ['$gt', '$lt', '$gte', '$lte', '$between'].includes(cond.operator) &&
        values.every((value) => this.isJsonNumber(value));

      if (numeric) {
        field = this.getJsonNumericExpression(field);
      }

      // MySQL would compare a number or a boolean parameter with the number the
      // text converts to, so every value of a text comparison is given as text
      const toParam = (value: any) =>
        numeric
          ? this.isMysql()
            ? Number(value)
            : value
          : typeof value === 'number' || typeof value === 'boolean' || isDate(value)
          ? this.getJsonText(value)
          : value;

      if (values.some((value) => toParam(value) !== value)) {
        cond = {
          ...cond,
          value: Array.isArray(cond.value)
            ? cond.value.map(toParam)
            : toParam(cond.value),
        };
        params = { [param]: cond.value };
      }
    }

    switch (cond.operator) {
      case '$eq':
        str = `${field} = :${param}`;
        break;

      case '$ne':
        str = `${field} != :${param}`;
        break;

      case '$gt':
        str = `${field} > :${param}`;
        break;

      case '$lt':
        str = `${field} < :${param}`;
        break;

      case '$gte':
        str = `${field} >= :${param}`;
        break;

      case '$lte':
        str = `${field} <= :${param}`;
        break;

      case '$starts':
        str = `${field} LIKE :${param}`;
        params = { [param]: `${cond.value}%` };
        break;

      case '$ends':
        str = `${field} LIKE :${param}`;
        params = { [param]: `%${cond.value}` };
        break;

      case '$cont':
        str = `${field} LIKE :${param}`;
        params = { [param]: `%${cond.value}%` };
        break;

      case '$excl':
        str = `${field} NOT LIKE :${param}`;
        params = { [param]: `%${cond.value}%` };
        break;

      case '$in':
        this.checkFilterIsArray(cond);
        str = `${field} IN (:...${param})`;
        break;

      case '$notin':
        this.checkFilterIsArray(cond);
        str = `${field} NOT IN (:...${param})`;
        break;

      case '$isnull':
        str = `${field} IS NULL`;
        params = {};
        break;

      case '$notnull':
        str = `${field} IS NOT NULL`;
        params = {};
        break;

      case '$between':
        this.checkFilterIsArray(cond, cond.value.length !== 2);
        str = `${field} BETWEEN :${param}0 AND :${param}1`;
        params = {
          [`${param}0`]: cond.value[0],
          [`${param}1`]: cond.value[1],
        };
        break;

      // case insensitive
      case '$eqL':
        str = `LOWER(${field}) = :${param}`;
        break;

      case '$neL':
        str = `LOWER(${field}) != :${param}`;
        break;

      case '$startsL':
        str = `LOWER(${field}) ${likeOperator} :${param}`;
        params = { [param]: `${cond.value}%` };
        break;

      case '$endsL':
        str = `LOWER(${field}) ${likeOperator} :${param}`;
        params = { [param]: `%${cond.value}` };
        break;

      case '$contL':
        str = `LOWER(${field}) ${likeOperator} :${param}`;
        params = { [param]: `%${cond.value}%` };
        break;

      case '$exclL':
        str = `LOWER(${field}) NOT ${likeOperator} :${param}`;
        params = { [param]: `%${cond.value}%` };
        break;

      case '$inL':
        this.checkFilterIsArray(cond);
        str = `LOWER(${field}) IN (:...${param})`;
        break;

      case '$notinL':
        this.checkFilterIsArray(cond);
        str = `LOWER(${field}) NOT IN (:...${param})`;
        break;

      case '$contArr':
        this.checkFilterIsArray(cond);
        str = `${field} @> ARRAY[:...${param}]${this.getArrayTypeCast(cond.field)}`;
        break;

      case '$intersectsArr':
        this.checkFilterIsArray(cond);
        str = `${field} && ARRAY[:...${param}]${this.getArrayTypeCast(cond.field)}`;
        break;

      case '$jsonbCont':
        // field is a whole json/jsonb column, value is an object (or its JSON
        // string, as the query-string parser leaves it)
        // the column is quoted here: TypeORM does not recognize `relation.column`
        // when `::jsonb` follows it
        this.checkFilterIsJsonColumn(cond, json);
        field = this.getJsonColumn(json);
        str = this.isMysql()
          ? `JSON_CONTAINS(${field}, :${param})`
          : `${field}::jsonb @> :${param}::jsonb`;
        params = { [param]: this.getJsonFilterValue(cond) };
        break;

      case '$jsonbHasKey':
        // field is a whole json/jsonb column, value is the name of a key
        this.checkFilterIsJsonColumn(cond, json);
        field = this.getJsonColumn(json);
        if (this.isMysql()) {
          str = `JSON_CONTAINS_PATH(${field}, 'one', :${param})`;
          params = { [param]: `$.${JSON.stringify(this.getJsonText(cond.value))}` };
        } else {
          str = `${field}::jsonb ? :${param}`;
          params = { [param]: this.getJsonText(cond.value) };
        }
        break;

      /* istanbul ignore next */
      default:
        const customOperator = customOperators[cond.operator];
        if (!customOperator) {
          str = `${field} = :${param}`;
          break;
        }

        try {
          if (customOperator.isArray) {
            this.checkFilterIsArray(cond);
          }
          str = customOperator.query(field, param);
          if (customOperator.params) {
            params = customOperator.params;
          }
        } catch (error) {
          this.throwBadRequestException(`Invalid custom operator '${field}' query`);
        }
        break;
    }

    return { str, params };
  }

  protected checkFilterIsArray(cond: QueryFilter, withLength?: boolean) {
    /* istanbul ignore if */
    if (
      !Array.isArray(cond.value) ||
      !cond.value.length ||
      (!isNil(withLength) ? withLength : false)
    ) {
      this.throwBadRequestException(`Invalid column '${cond.field}' value`);
    }
  }

  /**
   * The text a filter value is compared with in json. A date read from the
   * request is the string that was sent: json holds dates as text, in a form
   * only the client knows. Any other `Date` is its ISO 8601 form.
   */
  protected getJsonText(value: any): string {
    return isDate(value) ? getDateString(value) || value.toISOString() : String(value);
  }

  protected isJsonNumber(value: any): boolean {
    return (
      typeof value === 'number' ||
      (typeof value === 'string' &&
        /^-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]{1,3})?$/.test(value))
    );
  }

  protected checkFilterIsJsonColumn(cond: QueryFilter, json: IJsonField) {
    if (!json || json.path.length) {
      this.throwBadRequestException(
        `Invalid column '${cond.field}': ${cond.operator} expects a json column`,
      );
    }
  }

  /** The JSON text of the value given to `$jsonbCont`. */
  protected getJsonFilterValue(cond: QueryFilter): string {
    if (typeof cond.value !== 'string') {
      return JSON.stringify(cond.value);
    }

    try {
      JSON.parse(cond.value);
    } catch (_) {
      this.throwBadRequestException(
        `Invalid column '${cond.field}' value: JSON expected`,
      );
    }

    return cond.value;
  }

  protected checkSqlInjection(field: string): string {
    /* istanbul ignore else */
    if (this.sqlInjectionRegEx.length) {
      for (let i = 0; i < this.sqlInjectionRegEx.length; i++) {
        const regex = this.sqlInjectionRegEx[i];
        // an expression with the global flag keeps its position between calls
        regex.lastIndex = 0;
        /* istanbul ignore else */
        if (regex.test(field)) {
          this.throwBadRequestException(`SQL injection detected: "${field}"`);
        }
      }
    }

    return field;
  }

  /**
   * Type of a column, given as `column` or as `relation.column`.
   * Returns `undefined` when the column or one of the relations is unknown.
   */
  protected getColumnType(field: string): ColumnType {
    const path = field.split('.');
    const propertyName = path.pop();
    let metadata = this.repo.metadata;

    for (const relationName of path) {
      const relation = metadata.relations.find(
        (rel) => rel.propertyName === relationName,
      );
      if (!relation) {
        return undefined;
      }
      metadata = relation.inverseEntityMetadata;
    }

    const column = metadata.ownColumns.find((col) => col.propertyName === propertyName);
    return column ? column.type : undefined;
  }

  /**
   * Cast of the array given to `$contArr` and `$intersectsArr`.
   * Empty when the type of the column is not known as a database type name.
   */
  protected getArrayTypeCast(field: string): string {
    const type = this.getColumnType(field);
    return typeof type === 'string' ? `::${type}[]` : '';
  }
}
