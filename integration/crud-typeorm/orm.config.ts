import { tmpdir } from 'os';
import { join } from 'path';
import { DataSourceOptions } from 'typeorm';
import { isNil } from '@dataui/crud-util';
import { Company } from './companies/company.entity';
import { Device } from './devices/device.entity';
import { Note } from './notes/note.entity';
import { Project } from './projects/project.entity';
import { UserProject } from './projects/user-project.entity';
import { License } from './users-licenses/license.entity';
import { UserLicense } from './users-licenses/user-license.entity';
import { UserProfile } from './users-profiles/user-profile.entity';
import { User } from './users/user.entity';

const type = (process.env.TYPEORM_CONNECTION as any) || 'postgres';

// SQLite is a file: no server, and the CLI and the specs must open the same one
export const sqliteFile = join(tmpdir(), 'nestjsx_crud.sqlite');

const connection =
  type === 'better-sqlite3'
    ? { database: sqliteFile }
    : {
        host: '127.0.0.1',
        port: type === 'postgres' ? 5455 : 3316,
        username: type === 'mysql' ? 'nestjsx_crud' : 'root',
        password: type === 'mysql' ? 'nestjsx_crud' : 'root',
        database: 'nestjsx_crud',
      };

export const withCache: DataSourceOptions = {
  type,
  ...connection,
  synchronize: false,
  logging: !isNil(process.env.TYPEORM_LOGGING)
    ? !!parseInt(process.env.TYPEORM_LOGGING, 10)
    : true,
  cache: {
    type: 'redis',
    options: {
      socket: {
        host: '127.0.0.1',
        port: 6399,
      },
    },
  },
  // Listed explicitly: a glob makes TypeORM load the files itself, outside of the
  // test runner, which gives a second copy of every entity class.
  entities: [
    Company,
    Device,
    Note,
    Project,
    UserProject,
    License,
    UserLicense,
    UserProfile,
    User,
  ],
  migrationsTableName: 'orm_migrations',
  migrations: ['./seeds.ts'],
};
