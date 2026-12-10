import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { EMBEDDED_MIGRATIONS } from './embedded-migrations';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private pool: Pool;

  constructor(private readonly configService: ConfigService) {
    const connectionString = this.configService.get<string>('DATABASE_URL');
    if (connectionString) {
      this.pool = new Pool({ connectionString });
    } else {
      this.pool = new Pool({
        host: this.configService.get<string>('DB_HOST', '127.0.0.1'),
        port: Number(this.configService.get<number>('DB_PORT', 5432)),
        user: this.configService.get<string>('DB_USER', 'postgres'),
        password: this.configService.get<string>('DB_PASSWORD', 'gsign_dev_password'),
        database: this.configService.get<string>('DB_NAME', 'gsign_db'),
        max: Number(this.configService.get<number>('DB_MAX_CONNECTIONS', 20)),
        idleTimeoutMillis: 30000,
      });
    }
  }

  async onModuleInit() {
    try {
      const client = await this.pool.connect();
      try {
        await this.applyPendingVersionedMigrations(client);
      } finally {
        client.release();
      }
      this.logger.log('PostgreSQL database pool connected successfully.');
    } catch (err) {
      this.logger.error('Failed to connect to PostgreSQL database:', err);
      throw err;
    }
  }

  private async applyPendingVersionedMigrations(client: PoolClient): Promise<void> {
    if (process.env.AUTO_MIGRATE_ON_BOOT === 'false') return;
    if (!this.configService.get<string>('DATABASE_URL')) return;

    // Fast single-query check so serverless cold starts don't do 22+ sequential roundtrips
    try {
      const existingRes = await client.query(`SELECT version FROM schema_migrations`);
      const applied = new Set(existingRes.rows.map((r: any) => r.version));
      if (EMBEDDED_MIGRATIONS.every((m) => applied.has(m.version))) {
        return;
      }
    } catch {
      // schema_migrations may not exist yet; fall through to locked initialization
    }

    const adminUrl =
      this.configService.get<string>('ADMIN_DATABASE_URL') ||
      this.configService.get<string>('DIRECT_DATABASE_URL');
    const primaryUrl = this.configService.get<string>('DATABASE_URL');

    let ddlClient: PoolClient | Client = client;
    let ownsDdlClient = false;
    if (adminUrl && adminUrl !== primaryUrl) {
      const adminConn = new Client({ connectionString: adminUrl });
      await adminConn.connect();
      ddlClient = adminConn;
      ownsDdlClient = true;
    }

    const lockId = 94827163;
    try {
      await ddlClient.query('SELECT pg_advisory_lock($1)', [lockId]);
      try {
        await ddlClient.query(`
          CREATE TABLE IF NOT EXISTS schema_migrations (
            version VARCHAR(128) PRIMARY KEY,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `);
        await ddlClient
          .query(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gsign_app') THEN GRANT SELECT ON TABLE schema_migrations TO gsign_app; END IF; END $$;`)
          .catch(() => {});
        const appliedRes = await ddlClient.query(`SELECT version FROM schema_migrations`);
        const appliedSet = new Set(appliedRes.rows.map((r: any) => r.version));

        for (const migration of EMBEDDED_MIGRATIONS) {
          if (appliedSet.has(migration.version)) continue;

          this.logger.log(`Applying pending migration: ${migration.version}`);
          await ddlClient.query('BEGIN');
          try {
            await ddlClient.query(migration.sql);
            await ddlClient.query(`INSERT INTO schema_migrations (version) VALUES ($1)`, [migration.version]);
            await ddlClient.query('COMMIT');
          } catch (err) {
            await ddlClient.query('ROLLBACK').catch(() => {});
            throw err;
          }
        }
      } finally {
        await ddlClient.query('SELECT pg_advisory_unlock($1)', [lockId]).catch(() => {});
      }
    } finally {
      if (ownsDdlClient) {
        await (ddlClient as Client).end().catch(() => {});
      }
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  getPool(): Pool {
    return this.pool;
  }

  /**
   * Executes a standard SQL query on the pool.
   */
  async query<T extends QueryResultRow = any>(text: string, params?: any[]): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, params);
  }

  /**
   * Executes database operations safely within an active Tenant Context
   * enforcing PostgreSQL Row-Level Security (RLS).
   */
  async executeWithTenantContext<T>(
    tenantId: string,
    callback: (client: PoolClient) => Promise<T>
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Set session variables scoped to this transaction
      await client.query("SELECT set_config('app.current_tenant_id', $1, true)", [tenantId]);
      await client.query("SELECT set_config('app.is_super_admin', 'false', true)");

      const result = await callback(client);

      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Executes administrative queries with Super Admin RLS bypass flag safely set.
   */
  async executeAsSuperAdmin<T>(
    callback: (client: PoolClient) => Promise<T>
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.is_super_admin', 'true', true)");
      await client.query("SELECT set_config('app.current_tenant_id', '', true)");

      const result = await callback(client);

      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
