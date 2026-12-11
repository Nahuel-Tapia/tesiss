import { NextFunction, Request, Response, Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { IAuditoriaRepository, IDepositoRepository, ITokenService } from '../../../application/ports';
import { AuthUseCases } from '../../../application/use-cases/AuthUseCases';
import { CapturaDimensionUseCases } from '../../../application/use-cases/CapturaDimensionUseCases';
import { DespachoEntregaUseCases } from '../../../application/use-cases/DespachoEntregaUseCases';
import { FlotaUseCases } from '../../../application/use-cases/FlotaUseCases';
import { PedidosUseCases } from '../../../application/use-cases/PedidosUseCases';
import { PlanificacionUseCases } from '../../../application/use-cases/PlanificacionUseCases';
import { EstadoPedido, EstadoVehiculo, NivelUrgencia } from '../../../domain/entities';
import { createAuthMiddleware, requireRoles } from '../middlewares/authMiddleware';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB por imagen
});

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export interface AppUseCases {
  auth: AuthUseCases;
  flota: FlotaUseCases;
  pedidos: PedidosUseCases;
  captura: CapturaDimensionUseCases;
  planificacion: PlanificacionUseCases;
  despacho: DespachoEntregaUseCases;
  auditoriaRepo: IAuditoriaRepository;
  depositoRepo: IDepositoRepository;
  tokenService: ITokenService;
}

const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(4, 'Contraseña requerida'),
});

const vehiculoCreateSchema = z.object({
  patente: z.string().min(5).max(20),
  marcaModelo: z.string().min(2).max(120),
  taraKg: z.coerce.number().positive(),
  cargaUtilMaximaKg: z.coerce.number().positive(),
  pesoMaximoEjeKg: z.coerce.number().positive(),
  cantidadEjes: z.coerce.number().int().min(2).max(6).default(2),
  largoCajaCm: z.coerce.number().positive(),
  anchoCajaCm: z.coerce.number().positive(),
  altoCajaCm: z.coerce.number().positive(),
  estado: z.enum(['OPERATIVO', 'EN_TALLER']).optional(),
});

const vehiculoUpdateSchema = vehiculoCreateSchema.partial();

const guardarDimensionSchema = z.object({
  articuloId: z.string().min(1),
  altoCm: z.coerce.number().positive(),
  anchoCm: z.coerce.number().positive(),
  profundidadCm: z.coerce.number().positive(),
  pesoUnitarioKg: z.coerce.number().positive(),
  errorToleranciaPct: z.coerce.number().min(0).max(100).nullable().default(null),
  capturaManual: z.boolean().default(false),
  imagenEvidenciaUrl: z.string().nullable().default(null),
});

const ubicacionSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

const cubicajeSchema = z.object({
  vehiculoId: z.coerce.number().int().positive(),
  pedidoIds: z.array(z.coerce.number().int().positive()).min(1),
  respetarOrdenLifo: z.boolean().optional(),
});

const ruteoSchema = z.object({
  pedidoIds: z.array(z.coerce.number().int().positive()).min(1),
  vehiculoIds: z.array(z.coerce.number().int().positive()).optional(),
  choferNombre: z.string().nullable().optional(),
  fechaProgramada: z.string().optional(),
  usarOsrm: z.boolean().optional(),
});

const confirmarEntregaSchema = z.object({
  nombreReceptor: z.string().min(3, 'Ingrese el nombre completo del director/receptor'),
  dniReceptor: z.string().min(6, 'DNI inválido').max(20),
  observaciones: z.string().max(400).optional(),
});

export function buildApiRouter(uc: AppUseCases): Router {
  const router = Router();
  const authenticate = createAuthMiddleware(uc.tokenService);

  // ==================== HEALTH ====================
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'tesis-backend-api', version: '2.0.0' });
  });

  // ==================== HU-01: AUTH & USUARIOS ====================
  router.post(
    '/auth/login',
    asyncHandler(async (req, res) => {
      const { email, password } = loginSchema.parse(req.body);
      const result = await uc.auth.login(email, password, req.ip ?? null);
      res.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        maxAge: 24 * 60 * 60 * 1000,
      });
      res.json({ accessToken: result.accessToken, usuario: result.usuario });
    })
  );

  router.post(
    '/auth/refresh',
    asyncHandler(async (req, res) => {
      const raw = (req.cookies?.refreshToken as string | undefined) ?? (req.body?.refreshToken as string | undefined);
      if (!raw) {
        return res.status(401).json({ error: 'NO_REFRESH_TOKEN', mensaje: 'Sesión no encontrada.' });
      }
      const result = await uc.auth.refresh(raw, req.ip ?? null);
      return res.json(result);
    })
  );

  router.post(
    '/auth/logout',
    asyncHandler(async (req, res) => {
      const raw = req.cookies?.refreshToken as string | undefined;
      await uc.auth.logout(raw, req.user?.sub ?? null, req.ip ?? null);
      res.clearCookie('refreshToken');
      res.json({ ok: true });
    })
  );

  router.get(
    '/auth/me',
    authenticate,
    asyncHandler(async (req, res) => {
      res.json({ usuario: req.user });
    })
  );

  router.get(
    '/usuarios',
    authenticate,
    requireRoles(['ADMINISTRADOR'], uc.auditoriaRepo),
    asyncHandler(async (_req, res) => {
      res.json(await uc.auth.listarUsuarios());
    })
  );

  router.patch(
    '/usuarios/:id/desbloquear',
    authenticate,
    requireRoles(['ADMINISTRADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const result = await uc.auth.desbloquearUsuario(String(req.params.id), req.user!.sub, req.ip ?? null);
      res.json(result);
    })
  );

  // ==================== DEPÓSITOS ====================
  router.get(
    '/depositos',
    authenticate,
    asyncHandler(async (_req, res) => {
      res.json(await uc.depositoRepo.findAll());
    })
  );

  // ==================== HU-02: FLOTA VEHICULAR ====================
  router.get(
    '/vehiculos',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR', 'OPERADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const estado = req.query.estado as EstadoVehiculo | undefined;
      res.json(await uc.flota.listar(estado));
    })
  );

  router.post(
    '/vehiculos',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const data = vehiculoCreateSchema.parse(req.body);
      const creado = await uc.flota.crear(data, req.user!.sub, req.ip ?? null);
      res.status(201).json(creado);
    })
  );

  router.put(
    '/vehiculos/:id',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const data = vehiculoUpdateSchema.parse(req.body);
      const act = await uc.flota.actualizar(Number(req.params.id), data, req.user!.sub, req.ip ?? null);
      res.json(act);
    })
  );

  router.patch(
    '/vehiculos/:id/estado',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const { estado } = z.object({ estado: z.enum(['OPERATIVO', 'EN_TALLER']) }).parse(req.body);
      res.json(await uc.flota.cambiarEstado(Number(req.params.id), estado, req.user!.sub, req.ip ?? null));
    })
  );

  router.delete(
    '/vehiculos/:id',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      await uc.flota.eliminar(Number(req.params.id), req.user!.sub, req.ip ?? null);
      res.status(204).send();
    })
  );

  // ==================== HU-03: PEDIDOS B2G & INSTITUCIONES ====================
  router.post(
    '/pedidos/sincronizar',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const simularCaida = Boolean(req.body?.simularCaida);
      const result = await uc.pedidos.sincronizarDesdeMinisterio(req.user!.sub, req.ip ?? null, simularCaida);
      res.json(result);
    })
  );

  router.get(
    '/pedidos',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR', 'OPERADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const estado = req.query.estado as EstadoPedido | undefined;
      const urgencia = req.query.urgencia as NivelUrgencia | undefined;
      res.json(await uc.pedidos.listarPedidos({ estado, urgencia }));
    })
  );

  router.post(
    '/pedidos',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const schema = z.object({
        institucionCue: z.string().min(4),
        nivelUrgencia: z.enum(['ALTA', 'MEDIA', 'BAJA']).default('MEDIA'),
        fechaPrioritaria: z.string().nullable().optional().default(null),
        detalles: z
          .array(
            z.object({
              articuloId: z.string().min(1),
              cantidad: z.coerce.number().int().min(1).max(500),
            })
          )
          .min(1),
      });
      const body = schema.parse(req.body);
      const created = await uc.pedidos.crearPedidoManual(body, req.user!.sub, req.ip ?? null);
      res.status(201).json(created);
    })
  );

  router.get(
    '/instituciones',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (_req, res) => {
      res.json(await uc.pedidos.listarInstituciones());
    })
  );

  router.patch(
    '/instituciones/:id/ubicacion',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const { lat, lng } = ubicacionSchema.parse(req.body);
      res.json(
        await uc.pedidos.corregirUbicacionInstitucion(Number(req.params.id), lat, lng, req.user!.sub, req.ip ?? null)
      );
    })
  );

  // ==================== HU-04: CAPTURA DIMENSIONAL CV ====================
  router.get(
    '/articulos',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR', 'OPERADOR'], uc.auditoriaRepo),
    asyncHandler(async (_req, res) => {
      res.json(await uc.captura.listarArticulos());
    })
  );

  router.get(
    '/articulos/:id/historial',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR', 'OPERADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      res.json(await uc.captura.historialArticulo(String(req.params.id)));
    })
  );

  router.post(
    '/bultos/capturar-cv',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'OPERADOR'], uc.auditoriaRepo),
    upload.fields([
      { name: 'imagen_cenital', maxCount: 1 },
      { name: 'imagen_lateral', maxCount: 1 },
    ]),
    asyncHandler(async (req, res) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const cenital = files?.imagen_cenital?.[0];
      const lateral = files?.imagen_lateral?.[0];
      if (!cenital) {
        return res.status(400).json({ error: 'MISSING_IMAGE', mensaje: 'Debe adjuntar imagen_cenital.' });
      }
      const arucoMarkerCm = Number(req.body?.aruco_marker_cm ?? 5.0);
      const altoManualCm = req.body?.alto_manual_cm ? Number(req.body.alto_manual_cm) : undefined;
      const result = await uc.captura.medirConVisionArtificial({
        cenitalBuffer: cenital.buffer,
        cenitalName: cenital.originalname,
        lateralBuffer: lateral?.buffer,
        lateralName: lateral?.originalname,
        arucoMarkerCm,
        altoManualCm,
      });
      return res.json(result);
    })
  );

  router.post(
    '/bultos/prueba-sintetica-cv',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'OPERADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          anchoCm: z.coerce.number().min(10).max(120).default(46),
          profundidadCm: z.coerce.number().min(10).max(120).default(34),
          altoCm: z.coerce.number().min(10).max(120).default(26),
          arucoMarkerCm: z.coerce.number().min(3).max(15).default(5),
        })
        .parse(req.body ?? {});
      res.json(await uc.captura.ejecutarPruebaSinteticaCV(body));
    })
  );

  router.post(
    '/bultos/dimensiones',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'OPERADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const data = guardarDimensionSchema.parse(req.body);
      const saved = await uc.captura.guardarDimensiones(data, req.user!.sub, req.ip ?? null);
      res.status(201).json(saved);
    })
  );

  router.get(
    '/bultos/aruco-template',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'OPERADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const cm = Number(req.query.arucoCm ?? 5);
      const png = await uc.captura.obtenerPlantillaArucoPng(cm);
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Content-Disposition', `attachment; filename="plantilla-aruco-${cm}cm.png"`);
      res.send(png);
    })
  );

  // ==================== BENCHMARK EMPÍRICO & QA (VALIDACIÓN TESIS) ====================
  router.post(
    '/benchmark/routing',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          precioCombustibleArs: z.coerce.number().positive().default(1350),
          consumoLitros100km: z.coerce.number().positive().default(14.5),
          viajesMensualesEstimados: z.coerce.number().int().min(1).max(300).default(44),
          costoVpsMensualArs: z.coerce.number().min(0).default(75000),
          usarOsrm: z.boolean().default(false),
        })
        .parse(req.body ?? {});
      res.json(await uc.planificacion.ejecutarBenchmarkRoi(body, req.user!.sub, req.ip ?? null));
    })
  );

  router.post(
    '/benchmark/vision-qa',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR', 'OPERADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      res.json(await uc.captura.ejecutarBateriaQaVision(req.user!.sub, req.ip ?? null));
    })
  );

  // ==================== HU-05 & HU-06: CUBICAJE 3D & RUTEO CVRP ====================
  router.post(
    '/planificacion/cubicaje',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const data = cubicajeSchema.parse(req.body);
      res.json(await uc.planificacion.simularCubicaje3D(data, req.user!.sub, req.ip ?? null));
    })
  );

  router.post(
    '/planificacion/ruteo',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const data = ruteoSchema.parse(req.body);
      const result = await uc.planificacion.generarPlanificacionOptima(data, req.user!.sub, req.ip ?? null);
      res.status(201).json(result);
    })
  );

  // ==================== HU-07 & HU-08: HOJAS DE RUTA, REMITO PDF/CSV & QR ====================
  router.get(
    '/hojas-ruta',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR', 'CHOFER'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const choferId = req.user!.rol === 'CHOFER' ? req.user!.sub : undefined;
      res.json(await uc.despacho.listarHojasRuta(choferId));
    })
  );

  router.get(
    '/hojas-ruta/:id',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR', 'CHOFER'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      res.json(await uc.despacho.obtenerHojaRuta(Number(req.params.id)));
    })
  );

  router.post(
    '/hojas-ruta/:id/despachar',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      res.json(await uc.despacho.despacharHojaRuta(Number(req.params.id), req.user!.sub, req.ip ?? null));
    })
  );

  router.get(
    '/hojas-ruta/:id/remito',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR', 'CHOFER'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const simularFallaPdf = req.query.simularFallaPdf === 'true';
      const doc = await uc.despacho.emitirRemitoDocumento(
        Number(req.params.id),
        req.user!.sub,
        req.ip ?? null,
        simularFallaPdf
      );
      res.setHeader('Content-Type', doc.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${doc.filename}"`);
      if (doc.format === 'CSV') {
        res.setHeader('X-Fallback-Format', 'CSV');
      }
      res.send(doc.content);
    })
  );

  router.get(
    '/entregas/qr/:codigoQr',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR', 'CHOFER'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      res.json(await uc.despacho.consultarParadaPorQr(String(req.params.codigoQr)));
    })
  );

  router.post(
    '/entregas/qr/:codigoQr/confirmar',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR', 'CHOFER'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const data = confirmarEntregaSchema.parse(req.body);
      res.json(
        await uc.despacho.confirmarEntregaQr(String(req.params.codigoQr), data, req.user!.sub, req.ip ?? null)
      );
    })
  );

  // ==================== AUDITORÍA ====================
  router.get(
    '/auditoria',
    authenticate,
    requireRoles(['ADMINISTRADOR', 'COORDINADOR'], uc.auditoriaRepo),
    asyncHandler(async (req, res) => {
      const limit = Math.min(300, Number(req.query.limit ?? 100));
      const all = await uc.auditoriaRepo.findRecent(limit);
      const filtered =
        req.user!.rol === 'ADMINISTRADOR' ? all : all.filter((e) => e.usuarioId === req.user!.sub);
      res.json(filtered);
    })
  );

  return router;
}
