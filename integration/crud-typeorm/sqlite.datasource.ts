import { DataSource, DataSourceOptions } from 'typeorm';
import { sqliteFile, withCache } from './orm.config';

const SqliteDataSource = new DataSource({
  entities: withCache.entities,
  migrations: withCache.migrations,
  migrationsTableName: withCache.migrationsTableName,
  type: 'better-sqlite3',
  database: sqliteFile,
} as DataSourceOptions);
export default SqliteDataSource;
