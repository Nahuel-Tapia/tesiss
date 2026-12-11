import { AuthUseCases } from './application/use-cases/AuthUseCases';
import { CapturaDimensionUseCases } from './application/use-cases/CapturaDimensionUseCases';
import { DespachoEntregaUseCases } from './application/use-cases/DespachoEntregaUseCases';
import { FlotaUseCases } from './application/use-cases/FlotaUseCases';
import { PedidosUseCases } from './application/use-cases/PedidosUseCases';
import { PlanificacionUseCases } from './application/use-cases/PlanificacionUseCases';
import { env } from './config/env';
import { PdfKitRemitoGenerator } from './infrastructure/documents/PdfKitRemitoGenerator';
import { HttpOptimizerGateway } from './infrastructure/gateways/HttpOptimizerGateway';
import { MockMinisterioB2GGateway } from './infrastructure/gateways/MockMinisterioB2GGateway';
import { LocalDatabase } from './infrastructure/persistence/local/LocalDatabase';
import {
  LocalArticuloRepository,
  LocalAuditoriaRepository,
  LocalDepositoRepository,
  LocalHojaRutaRepository,
  LocalInstitucionRepository,
  LocalPedidoRepository,
  LocalUsuarioRepository,
  LocalVehiculoRepository,
} from './infrastructure/persistence/local/LocalRepositories';
import {
  PostgresArticuloRepository,
  PostgresAuditoriaRepository,
  PostgresDepositoRepository,
  PostgresHojaRutaRepository,
  PostgresInstitucionRepository,
  PostgresPedidoRepository,
  PostgresUsuarioRepository,
  PostgresVehiculoRepository,
  createPostgresPool,
} from './infrastructure/persistence/postgres/PostgresRepositories';
import { BcryptPasswordHasher, JwtTokenService } from './infrastructure/security/SecurityAdapters';
import { createApp } from './interfaces/http/app';

function buildContainer() {
  const hasher = new BcryptPasswordHasher();
  const tokenService = new JwtTokenService(env.jwtSecret);
  const optimizerGateway = new HttpOptimizerGateway(env.optimizerServiceUrl);
  const b2gGateway = new MockMinisterioB2GGateway();
  const remitoGenerator = new PdfKitRemitoGenerator();

  if (env.dbDriver === 'postgres' && env.databaseUrl) {
    console.log('[DB] Conectando con adaptador PostgreSQL + PostGIS...');
    const pool = createPostgresPool(env.databaseUrl);
    const usuarioRepo = new PostgresUsuarioRepository(pool);
    const vehiculoRepo = new PostgresVehiculoRepository(pool);
    const depositoRepo = new PostgresDepositoRepository(pool);
    const articuloRepo = new PostgresArticuloRepository(pool);
    const institucionRepo = new PostgresInstitucionRepository(pool);
    const pedidoRepo = new PostgresPedidoRepository(pool, institucionRepo, articuloRepo);
    const hojaRutaRepo = new PostgresHojaRutaRepository(pool, vehiculoRepo, depositoRepo, pedidoRepo);
    const auditoriaRepo = new PostgresAuditoriaRepository(pool);

    return {
      auth: new AuthUseCases(usuarioRepo, auditoriaRepo, hasher, tokenService, env.inactivityMinutes, env.maxFailedLoginAttempts),
      flota: new FlotaUseCases(vehiculoRepo, auditoriaRepo),
      pedidos: new PedidosUseCases(pedidoRepo, institucionRepo, b2gGateway, auditoriaRepo),
      captura: new CapturaDimensionUseCases(articuloRepo, optimizerGateway, auditoriaRepo),
      planificacion: new PlanificacionUseCases(pedidoRepo, vehiculoRepo, depositoRepo, hojaRutaRepo, optimizerGateway, auditoriaRepo),
      despacho: new DespachoEntregaUseCases(hojaRutaRepo, remitoGenerator, auditoriaRepo),
      auditoriaRepo,
      depositoRepo,
      tokenService,
    };
  }

  console.log('[DB] Usando adaptador Local JSON (Clean Architecture DIP) con seed de San Juan.');
  const localDb = new LocalDatabase();
  const usuarioRepo = new LocalUsuarioRepository(localDb);
  const vehiculoRepo = new LocalVehiculoRepository(localDb);
  const depositoRepo = new LocalDepositoRepository(localDb);
  const articuloRepo = new LocalArticuloRepository(localDb);
  const institucionRepo = new LocalInstitucionRepository(localDb);
  const pedidoRepo = new LocalPedidoRepository(localDb);
  const hojaRutaRepo = new LocalHojaRutaRepository(localDb, pedidoRepo);
  const auditoriaRepo = new LocalAuditoriaRepository(localDb);

  return {
    auth: new AuthUseCases(usuarioRepo, auditoriaRepo, hasher, tokenService, env.inactivityMinutes, env.maxFailedLoginAttempts),
    flota: new FlotaUseCases(vehiculoRepo, auditoriaRepo),
    pedidos: new PedidosUseCases(pedidoRepo, institucionRepo, b2gGateway, auditoriaRepo),
    captura: new CapturaDimensionUseCases(articuloRepo, optimizerGateway, auditoriaRepo),
    planificacion: new PlanificacionUseCases(pedidoRepo, vehiculoRepo, depositoRepo, hojaRutaRepo, optimizerGateway, auditoriaRepo),
    despacho: new DespachoEntregaUseCases(hojaRutaRepo, remitoGenerator, auditoriaRepo),
    auditoriaRepo,
    depositoRepo,
    tokenService,
  };
}

const useCases = buildContainer();
const app = createApp(useCases, env.corsOrigin);

app.listen(env.port, () => {
  console.log(`[API] Backend Clean Architecture escuchando en http://localhost:${env.port}/api/v1`);
});
