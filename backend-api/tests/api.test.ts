import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { IOptimizerGateway } from '../src/application/ports';
import { AuthUseCases } from '../src/application/use-cases/AuthUseCases';
import { CapturaDimensionUseCases } from '../src/application/use-cases/CapturaDimensionUseCases';
import { DespachoEntregaUseCases } from '../src/application/use-cases/DespachoEntregaUseCases';
import { FlotaUseCases } from '../src/application/use-cases/FlotaUseCases';
import { PedidosUseCases } from '../src/application/use-cases/PedidosUseCases';
import { PlanificacionUseCases } from '../src/application/use-cases/PlanificacionUseCases';
import { PdfKitRemitoGenerator } from '../src/infrastructure/documents/PdfKitRemitoGenerator';
import { MockMinisterioB2GGateway } from '../src/infrastructure/gateways/MockMinisterioB2GGateway';
import { LocalDatabase } from '../src/infrastructure/persistence/local/LocalDatabase';
import {
  LocalArticuloRepository,
  LocalAuditoriaRepository,
  LocalDepositoRepository,
  LocalHojaRutaRepository,
  LocalInstitucionRepository,
  LocalPedidoRepository,
  LocalUsuarioRepository,
  LocalVehiculoRepository,
} from '../src/infrastructure/persistence/local/LocalRepositories';
import { BcryptPasswordHasher, JwtTokenService } from '../src/infrastructure/security/SecurityAdapters';
import { createApp } from '../src/interfaces/http/app';

function createTestApp() {
  const db = new LocalDatabase(undefined, false);
  const hasher = new BcryptPasswordHasher();
  const tokenService = new JwtTokenService('test-secret');
  const b2g = new MockMinisterioB2GGateway();
  const pdfGen = new PdfKitRemitoGenerator();

  const stubOptimizer: IOptimizerGateway = {
    measureBox: async () => ({
      ok: true,
      dimensiones_cm: { ancho_cm: 45, profundidad_cm: 35, alto_cm: 25 },
      calibracion: {
        aruco_detectado_cenital: true,
        aruco_detectado_lateral: true,
        px_por_cm_cenital: 10,
        px_por_cm_lateral: 10,
        confianza_contorno: 0.98,
        error_estimado_pct: 1.2,
      },
      tiempo_procesamiento_ms: 120,
      imagen_evidencia_base64: 'data:image/jpeg;base64,AAAA',
    }),
    syntheticMeasureTest: async () => ({
      ok: true,
      dimensiones_cm: { ancho_cm: 46, profundidad_cm: 34, alto_cm: 26 },
      calibracion: {
        aruco_detectado_cenital: true,
        aruco_detectado_lateral: true,
        px_por_cm_cenital: 8,
        px_por_cm_lateral: 8,
        confianza_contorno: 0.99,
        error_estimado_pct: 0.8,
      },
      tiempo_procesamiento_ms: 90,
      imagen_evidencia_base64: 'data:image/jpeg;base64,AAAA',
    }),
    getArucoTemplatePng: async () => Buffer.from([137, 80, 78, 71]),
    runRoutingBenchmark: async () => ({ ok: true }),
    runVisionQaBattery: async () => ({ total_casos: 10, aprobados_qa: 10, error_maximo_pct: 2.1 }),
    solveBinPacking: async () => ({
      aprobado: true,
      alerta_preventiva_90: false,
      peso_total_kg: 188,
      peso_maximo_kg: 1650,
      porcentaje_ocupacion_peso: 11.4,
      volumen_ocupado_m3: 0.632,
      volumen_maximo_m3: 14.85,
      porcentaje_ocupacion_volumen: 4.25,
      excedente_peso_pct: 0,
      excedente_volumen_pct: 0,
      total_bultos: 12,
      bultos_ubicados: [
        {
          pedido_id: 1,
          articulo_id: 'KIT-PRIM-01',
          articulo_nombre: 'Kit Escolar',
          orden_visita: 1,
          indice: 1,
          x: 0,
          y: 0,
          z: 0,
          dx: 52,
          dy: 38,
          dz: 30,
          peso_kg: 11.5,
          rotacion: 'XYZ',
        },
      ],
      bultos_rechazados: [],
      sugerencia: null,
      pedidos_sugeridos_desmarcar: [],
      tiempo_procesamiento_ms: 22,
    }),
    solveCvrp: async () => ({
      fuente_matriz: 'HAVERSINE',
      rutas: [
        {
          vehiculo_id: 1,
          distancia_total_km: 14.5,
          tiempo_estimado_mins: 25,
          peso_asignado_kg: 188,
          volumen_asignado_m3: 0.632,
          paradas: [{ orden_visita: 1, pedido_id: 1, institucion_id: 1, km_parcial: 4.2, tiempo_parcial_min: 9 }],
          geometria_geojson: { type: 'LineString', coordinates: [[-68.5364, -31.5375], [-68.5295, -31.5352]] },
        },
      ],
      pedidos_no_asignados: [],
      distancia_total_flota_km: 14.5,
      tiempo_procesamiento_ms: 40,
    }),
  };

  const usuarioRepo = new LocalUsuarioRepository(db);
  const vehiculoRepo = new LocalVehiculoRepository(db);
  const depositoRepo = new LocalDepositoRepository(db);
  const articuloRepo = new LocalArticuloRepository(db);
  const institucionRepo = new LocalInstitucionRepository(db);
  const pedidoRepo = new LocalPedidoRepository(db);
  const hojaRutaRepo = new LocalHojaRutaRepository(db, pedidoRepo);
  const auditoriaRepo = new LocalAuditoriaRepository(db);

  return createApp({
    auth: new AuthUseCases(usuarioRepo, auditoriaRepo, hasher, tokenService, 60, 5),
    flota: new FlotaUseCases(vehiculoRepo, auditoriaRepo),
    pedidos: new PedidosUseCases(pedidoRepo, institucionRepo, b2g, auditoriaRepo),
    captura: new CapturaDimensionUseCases(articuloRepo, stubOptimizer, auditoriaRepo),
    planificacion: new PlanificacionUseCases(pedidoRepo, vehiculoRepo, depositoRepo, hojaRutaRepo, stubOptimizer, auditoriaRepo),
    despacho: new DespachoEntregaUseCases(hojaRutaRepo, pdfGen, auditoriaRepo),
    auditoriaRepo,
    depositoRepo,
    tokenService,
  });
}

describe('Backend Clean Architecture API (HU-01..HU-08)', () => {
  it('HU-01 + RBAC: autentica coordinador y bloquea rutas exclusivas de operador/admin', async () => {
    const app = createTestApp();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'coordinador@educacion.sanjuan.gob.ar', password: 'Tesis2026!' });

    expect(login.status).toBe(200);
    expect(login.body.usuario.rol).toBe('COORDINADOR');
    const token = login.body.accessToken as string;

    // Coordinador no puede listar usuarios (solo ADMINISTRADOR)
    const forbidden = await request(app)
      .get('/api/v1/usuarios')
      .set('Authorization', `Bearer ${token}`);
    expect(forbidden.status).toBe(403);
  });

  it('HU-02: crea vehículo con dimensiones 3D y rechaza patente duplicada con 409', async () => {
    const app = createTestApp();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'coordinador@educacion.sanjuan.gob.ar', password: 'Tesis2026!' });
    const token = login.body.accessToken as string;

    const create = await request(app)
      .post('/api/v1/vehiculos')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patente: 'AH123ZZ',
        marcaModelo: 'Volkswagen Delivery 9.170',
        taraKg: 3100,
        cargaUtilMaximaKg: 5400,
        pesoMaximoEjeKg: 5000,
        cantidadEjes: 2,
        largoCajaCm: 550,
        anchoCajaCm: 220,
        altoCajaCm: 215,
      });
    expect(create.status).toBe(201);
    expect(create.body.capacidadVolumetricaM3).toBeCloseTo(26.015, 2);

    const dup = await request(app)
      .post('/api/v1/vehiculos')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patente: 'AH123ZZ',
        marcaModelo: 'Duplicado',
        taraKg: 3000,
        cargaUtilMaximaKg: 5000,
        pesoMaximoEjeKg: 4500,
        cantidadEjes: 2,
        largoCajaCm: 500,
        anchoCajaCm: 200,
        altoCajaCm: 200,
      });
    expect(dup.status).toBe(409);
  });

  it('HU-03 + C-02 + HU-06 + HU-07 (PDF y CSV C-05) + HU-08 (QR entrega)', async () => {
    const app = createTestApp();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'coordinador@educacion.sanjuan.gob.ar', password: 'Tesis2026!' });
    const token = login.body.accessToken as string;

    // Contingencia C-02: caída B2G -> modo offline con caché local
    const offline = await request(app)
      .post('/api/v1/pedidos/sincronizar')
      .set('Authorization', `Bearer ${token}`)
      .send({ simularCaida: true });
    expect(offline.status).toBe(200);
    expect(offline.body.modoOffline).toBe(true);

    // Planificación con 1 pedido válido (#1) + 1 pedido sin geolocalización (#7 -> aislado C-04)
    const plan = await request(app)
      .post('/api/v1/planificacion/ruteo')
      .set('Authorization', `Bearer ${token}`)
      .send({ pedidoIds: [1, 7], vehiculoIds: [1] });

    expect(plan.status).toBe(201);
    expect(plan.body.pedidosAislados.length).toBe(1);
    expect(plan.body.hojasRuta.length).toBe(1);

    const hoja = plan.body.hojasRuta[0];
    const qrParada = hoja.paradas[0].codigoQrParada as string;

    // Despacho atómico (HU-07)
    const desp = await request(app)
      .post(`/api/v1/hojas-ruta/${hoja.id}/despachar`)
      .set('Authorization', `Bearer ${token}`);
    expect(desp.status).toBe(200);
    expect(desp.body.estado).toBe('EN_TRANSITO');

    // Remito PDF real
    const pdfRes = await request(app)
      .get(`/api/v1/hojas-ruta/${hoja.id}/remito`)
      .set('Authorization', `Bearer ${token}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    // Contingencia C-05: fallback automático a CSV
    const csvRes = await request(app)
      .get(`/api/v1/hojas-ruta/${hoja.id}/remito?simularFallaPdf=true`)
      .set('Authorization', `Bearer ${token}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['x-fallback-format']).toBe('CSV');

    // HU-08: Confirmación digital de entrega vía QR
    const confirm = await request(app)
      .post(`/api/v1/entregas/qr/${qrParada}/confirmar`)
      .set('Authorization', `Bearer ${token}`)
      .send({ nombreReceptor: 'Prof. Elena Castro', dniReceptor: '27889123' });
    expect(confirm.status).toBe(200);
    expect(confirm.body.parada.firmaRecibo).toBe(true);
    expect(confirm.body.hojaRuta.estado).toBe('FINALIZADA');
  });
});
