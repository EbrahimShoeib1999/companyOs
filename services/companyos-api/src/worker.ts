/**
 * CompanyOS dedicated workflow worker — standalone process entry point.
 *
 * Bootstraps the full AppModule (Prisma, tool registry, workflow engine) but
 * binds NO HTTP port. With WORKFLOW_WORKER_ONLY=1 the engine scheduler runs
 * in this process only, and API requests still persist plans/tasks transactionally,
 * so the API can be restarted while the worker keeps advancing runs (and vice versa).
 *
 * Safety invariants (identical to in-API scheduling):
 * - PostgreSQL is the single source of truth; no in-memory queues.
 * - Tasks are claimed with SELECT ... FOR UPDATE SKIP LOCKED, so running this
 *   worker alongside API processes (or multiple worker instances) can never
 *   cause the same task to execute twice.
 * - Leases + stale recovery handle crashes; nothing is stranded.
 *
 * Run:  node dist/worker.js          (build first: pnpm exec tsc -p tsconfig.json)
 *       Set WORKFLOW_WORKER_ONLY=1 in the API process to disable its scheduler.
 */
import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';

// Safely load .env into backend environment without exposing secrets
if (typeof (process as unknown as { loadEnvFile?: (path?: string) => void }).loadEnvFile === 'function') {
  for (const envPath of ['.env', path.resolve(__dirname, '../.env'), path.resolve(__dirname, '../../.env')]) {
    try {
      if (fs.existsSync(envPath)) {
        (process as unknown as { loadEnvFile: (path?: string) => void }).loadEnvFile(envPath);
      }
    } catch {
      // ignore
    }
  }
}

// Must be set BEFORE module init so the engine's onModuleInit takes worker mode.
process.env.WORKFLOW_WORKER_ONLY = '1';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('WorkflowWorker');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log', 'warn', 'error'] });
  await app.init(); // triggers OnModuleInit → scheduler timer starts
  logger.log(`Workflow worker active (pid ${process.pid}, tick ${process.env.WORKFLOW_TICK_MS || 5000}ms, concurrency ${process.env.WORKFLOW_MAX_CONCURRENCY || 2}). No HTTP port bound.`);

  const shutdown = async (signal: string) => {
    logger.log(`Received ${signal}; releasing leases and shutting down…`);
    try {
      await app.close();
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  // err.message may embed connection strings — keep them out of stdout.
  Logger.error(`Workflow worker failed to start: ${String(err?.message ?? err).slice(0, 300)}`, 'WorkflowWorker');
  process.exit(1);
});
