import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  Articulo,
  Deposito,
  DetallePedido,
  DimensionBulto,
  EventoAuditoria,
  HojaRuta,
  Institucion,
  ItinerarioParada,
  Pedido,
  RefreshTokenRecord,
  Rol,
  Usuario,
  Vehiculo,
  calcularVolumenM3,
} from '../../../domain/entities';

export interface LocalDbState {
  seq: {
    vehiculos: number;
    bultos: number;
    instituciones: number;
    pedidos: number;
    detalles: number;
    hojasRuta: number;
    paradas: number;
    auditoria: number;
  };
  roles: Rol[];
  usuarios: Usuario[];
  refreshTokens: RefreshTokenRecord[];
  depositos: Deposito[];
  vehiculos: Vehiculo[];
  articulos: Articulo[];
  bultosDimensiones: DimensionBulto[];
  instituciones: Institucion[];
  pedidos: Array<Omit<Pedido, 'detalles' | 'institucion'>>;
  detallePedidos: Array<Omit<DetallePedido, 'articuloNombre' | 'dimensionVigente'>>;
  hojasRuta: Array<Omit<HojaRuta, 'paradas' | 'vehiculo' | 'deposito'>>;
  itinerarioParadas: Array<Omit<ItinerarioParada, 'pedido'>>;
  auditoriaEventos: EventoAuditoria[];
}

export class LocalDatabase {
  public state: LocalDbState;
  private readonly filePath: string;
  private readonly persistToDisk: boolean;

  constructor(filePath?: string, persistToDisk = true) {
    this.filePath = filePath ?? path.resolve(process.cwd(), 'data', 'local-db.json');
    this.persistToDisk = persistToDisk;
    if (persistToDisk && fs.existsSync(this.filePath)) {
      this.state = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as LocalDbState;
    } else {
      this.state = this.createSeedState();
      this.save();
    }
  }

  public save() {
    if (!this.persistToDisk) return;
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  private createSeedState(): LocalDbState {
    const now = new Date().toISOString();
    const demoHash = bcrypt.hashSync('Tesis2026!', 10);

    const adminId = crypto.randomUUID();
    const coordId = crypto.randomUUID();
    const opId = crypto.randomUUID();
    const choferId = crypto.randomUUID();

    const roles: Rol[] = [
      { id: 1, nombre: 'ADMINISTRADOR', descripcion: 'Gestión integral del sistema, usuarios y auditoría.' },
      { id: 2, nombre: 'COORDINADOR', descripcion: 'Gestión de flota, pedidos B2G, cubicaje 3D, CVRP y remitos.' },
      { id: 3, nombre: 'OPERADOR', descripcion: 'Estación de captura dimensional por Visión Artificial (OpenCV).' },
      { id: 4, nombre: 'CHOFER', descripcion: 'Consulta de rutas asignadas y confirmación de entrega QR.' },
    ];

    const usuarios: Usuario[] = [
      {
        id: adminId,
        email: 'admin@educacion.sanjuan.gob.ar',
        passwordHash: demoHash,
        nombreCompleto: 'Nahuel Tapia (Administrador)',
        rolId: 1,
        rolNombre: 'ADMINISTRADOR',
        activo: true,
        intentosFallidos: 0,
        bloqueadoHasta: null,
        ultimoAccesoEn: null,
        creadoEn: now,
      },
      {
        id: coordId,
        email: 'coordinador@educacion.sanjuan.gob.ar',
        passwordHash: demoHash,
        nombreCompleto: 'Laura Quiroga (Coordinadora Logística)',
        rolId: 2,
        rolNombre: 'COORDINADOR',
        activo: true,
        intentosFallidos: 0,
        bloqueadoHasta: null,
        ultimoAccesoEn: null,
        creadoEn: now,
      },
      {
        id: opId,
        email: 'operador@educacion.sanjuan.gob.ar',
        passwordHash: demoHash,
        nombreCompleto: 'Martín Sosa (Operador de Depósito)',
        rolId: 3,
        rolNombre: 'OPERADOR',
        activo: true,
        intentosFallidos: 0,
        bloqueadoHasta: null,
        ultimoAccesoEn: null,
        creadoEn: now,
      },
      {
        id: choferId,
        email: 'chofer@educacion.sanjuan.gob.ar',
        passwordHash: demoHash,
        nombreCompleto: 'Carlos Domínguez (Chofer Oficial)',
        rolId: 4,
        rolNombre: 'CHOFER',
        activo: true,
        intentosFallidos: 0,
        bloqueadoHasta: null,
        ultimoAccesoEn: null,
        creadoEn: now,
      },
    ];

    const depositos: Deposito[] = [
      {
        id: 1,
        nombre: 'Depósito Central - Ministerio de Educación de San Juan',
        domicilio: 'Av. Libertador Gral. San Martín 750 Oeste, Centro Cívico',
        departamento: 'Capital',
        lat: -31.5375,
        lng: -68.5364,
        activo: true,
      },
    ];

    const vehiculos: Vehiculo[] = [
      {
        id: 1,
        patente: 'AF412SJ',
        marcaModelo: 'Mercedes-Benz Sprinter 416 Furgón Largo',
        taraKg: 2450,
        cargaUtilMaximaKg: 1650,
        pesoMaximoEjeKg: 2250,
        cantidadEjes: 2,
        largoCajaCm: 430,
        anchoCajaCm: 178,
        altoCajaCm: 194,
        capacidadVolumetricaM3: calcularVolumenM3(430, 178, 194),
        estado: 'OPERATIVO',
        creadoEn: now,
        eliminadoEn: null,
      },
      {
        id: 2,
        patente: 'AG208MN',
        marcaModelo: 'Iveco Daily 70C17 Caja Térmica',
        taraKg: 3200,
        cargaUtilMaximaKg: 3800,
        pesoMaximoEjeKg: 4200,
        cantidadEjes: 2,
        largoCajaCm: 510,
        anchoCajaCm: 215,
        altoCajaCm: 210,
        capacidadVolumetricaM3: calcularVolumenM3(510, 215, 210),
        estado: 'OPERATIVO',
        creadoEn: now,
        eliminadoEn: null,
      },
      {
        id: 3,
        patente: 'AE891KL',
        marcaModelo: 'Ford Cargo 1119 Furgón Cerrado',
        taraKg: 4600,
        cargaUtilMaximaKg: 6400,
        pesoMaximoEjeKg: 6000,
        cantidadEjes: 2,
        largoCajaCm: 620,
        anchoCajaCm: 235,
        altoCajaCm: 230,
        capacidadVolumetricaM3: calcularVolumenM3(620, 235, 230),
        estado: 'OPERATIVO',
        creadoEn: now,
        eliminadoEn: null,
      },
      {
        id: 4,
        patente: 'AD550PQ',
        marcaModelo: 'Renault Master L2H2',
        taraKg: 2100,
        cargaUtilMaximaKg: 1400,
        pesoMaximoEjeKg: 1900,
        cantidadEjes: 2,
        largoCajaCm: 308,
        anchoCajaCm: 176,
        altoCajaCm: 189,
        capacidadVolumetricaM3: calcularVolumenM3(308, 176, 189),
        estado: 'EN_TALLER',
        creadoEn: now,
        eliminadoEn: null,
      },
    ];

    const articulos: Articulo[] = [
      { id: 'KIT-PRIM-01', nombre: 'Caja Kit Escolar Primaria (x20)', descripcion: 'Útiles básicos nivel primario.', activo: true },
      { id: 'GUARD-T10', nombre: 'Bulto Guardapolvos Blancos (x25)', descripcion: 'Guardapolvos escolares talles 6 a 12.', activo: true },
      { id: 'LIMP-INST-01', nombre: 'Pack Insumos de Limpieza Escolar', descripcion: 'Artículos de higiene institucional.', activo: true },
      { id: 'PAPEL-A4-05', nombre: 'Caja Resmas Papel A4 (x10)', descripcion: 'Papel obra 75g administrativo y didáctico.', activo: true },
      { id: 'TECH-NET-10', nombre: 'Estuche Rígido Netbooks (x5)', descripcion: 'Equipos educativos con cargadores.', activo: true },
      { id: 'MOD-ALIM-01', nombre: 'Módulo Alimentario Escolar Seco', descripcion: 'Alimentos no perecederos para comedores.', activo: true },
    ];

    const bultosDimensiones: DimensionBulto[] = [
      { id: 1, articuloId: 'KIT-PRIM-01', anchoCm: 52, profundidadCm: 38, altoCm: 30, volumenCm3: 59280, pesoUnitarioKg: 11.5, errorToleranciaPct: 1.4, capturaManual: false, esVigente: true, imagenEvidenciaUrl: null, capturadoPor: opId, creadoEn: now },
      { id: 2, articuloId: 'GUARD-T10', anchoCm: 60, profundidadCm: 42, altoCm: 35, volumenCm3: 88200, pesoUnitarioKg: 14.0, errorToleranciaPct: 1.7, capturaManual: false, esVigente: true, imagenEvidenciaUrl: null, capturadoPor: opId, creadoEn: now },
      { id: 3, articuloId: 'LIMP-INST-01', anchoCm: 45, profundidadCm: 35, altoCm: 32, volumenCm3: 50400, pesoUnitarioKg: 16.5, errorToleranciaPct: 1.2, capturaManual: false, esVigente: true, imagenEvidenciaUrl: null, capturadoPor: opId, creadoEn: now },
      { id: 4, articuloId: 'PAPEL-A4-05', anchoCm: 44, profundidadCm: 32, altoCm: 28, volumenCm3: 39424, pesoUnitarioKg: 24.0, errorToleranciaPct: 0.9, capturaManual: false, esVigente: true, imagenEvidenciaUrl: null, capturadoPor: opId, creadoEn: now },
      { id: 5, articuloId: 'TECH-NET-10', anchoCm: 55, profundidadCm: 40, altoCm: 26, volumenCm3: 57200, pesoUnitarioKg: 12.8, errorToleranciaPct: 1.1, capturaManual: false, esVigente: true, imagenEvidenciaUrl: null, capturadoPor: opId, creadoEn: now },
      { id: 6, articuloId: 'MOD-ALIM-01', anchoCm: 50, profundidadCm: 40, altoCm: 34, volumenCm3: 68000, pesoUnitarioKg: 18.0, errorToleranciaPct: 1.6, capturaManual: false, esVigente: true, imagenEvidenciaUrl: null, capturadoPor: opId, creadoEn: now },
    ];

    const instituciones: Institucion[] = [
      { id: 1, cue: '700010100', nombre: 'Escuela Normal Superior Sarmiento', domicilio: 'Av. Alem 31 Norte', telefono: '264-4221100', departamento: 'Capital', lat: -31.5352, lng: -68.5295, geolocalizacionVerificada: true },
      { id: 2, cue: '700024500', nombre: 'Escuela Provincia de Santa Fe', domicilio: 'Av. España Sur 1840', telefono: '264-4243310', departamento: 'Rawson', lat: -31.5718, lng: -68.5322, geolocalizacionVerificada: true },
      { id: 3, cue: '700031200', nombre: 'Escuela Técnica Obreros del Porvenir', domicilio: 'Av. Libertador Oeste 4120', telefono: '264-4331290', departamento: 'Rivadavia', lat: -31.5310, lng: -68.5914, geolocalizacionVerificada: true },
      { id: 4, cue: '700040800', nombre: 'Escuela Antonio Torres', domicilio: 'Av. Benavídez 1250 Oeste', telefono: '264-4310980', departamento: 'Chimbas', lat: -31.4985, lng: -68.5448, geolocalizacionVerificada: true },
      { id: 5, cue: '700051900', nombre: 'Escuela Carlos Pellegrini', domicilio: 'Hipólito Yrigoyen 1920 Este', telefono: '264-4251400', departamento: 'Santa Lucía', lat: -31.5398, lng: -68.4892, geolocalizacionVerificada: true },
      { id: 6, cue: '700062300', nombre: 'Escuela Agrotécnica Manuel Belgrano', domicilio: 'Aberastain y Calle 11', telefono: '264-4921050', departamento: 'Pocito', lat: -31.6512, lng: -68.5765, geolocalizacionVerificada: true },
      { id: 7, cue: '700073400', nombre: 'Escuela Normal Gral. Manuel Belgrano', domicilio: 'Diagonal Sarmiento 540', telefono: '264-4961200', departamento: 'Caucete', lat: -31.6528, lng: -68.2815, geolocalizacionVerificada: true },
      { id: 8, cue: '700084100', nombre: 'Escuela Secundaria de Albardón', domicilio: 'Sarmiento 210, Villa Gral. San Martín', telefono: '264-4911340', departamento: 'Albardón', lat: -31.4388, lng: -68.5262, geolocalizacionVerificada: true },
      { id: 9, cue: '700099900', nombre: 'Escuela Albergue Valle Fértil Norte', domicilio: 'Ruta Prov. 510 km 42', telefono: '2646-420110', departamento: 'Valle Fértil', lat: null, lng: null, geolocalizacionVerificada: false },
    ];

    const pedidos = [
      { id: 1, idMinisterioExterno: 'MED-SJ-2026-0101', institucionId: 1, estado: 'PENDIENTE' as const, nivelUrgencia: 'ALTA' as const, fechaPrioritaria: now.slice(0, 10), sincronizadoEn: now },
      { id: 2, idMinisterioExterno: 'MED-SJ-2026-0102', institucionId: 2, estado: 'PENDIENTE' as const, nivelUrgencia: 'ALTA' as const, fechaPrioritaria: now.slice(0, 10), sincronizadoEn: now },
      { id: 3, idMinisterioExterno: 'MED-SJ-2026-0103', institucionId: 3, estado: 'PENDIENTE' as const, nivelUrgencia: 'MEDIA' as const, fechaPrioritaria: now.slice(0, 10), sincronizadoEn: now },
      { id: 4, idMinisterioExterno: 'MED-SJ-2026-0104', institucionId: 4, estado: 'PENDIENTE' as const, nivelUrgencia: 'ALTA' as const, fechaPrioritaria: now.slice(0, 10), sincronizadoEn: now },
      { id: 5, idMinisterioExterno: 'MED-SJ-2026-0105', institucionId: 5, estado: 'PENDIENTE' as const, nivelUrgencia: 'MEDIA' as const, fechaPrioritaria: now.slice(0, 10), sincronizadoEn: now },
      { id: 6, idMinisterioExterno: 'MED-SJ-2026-0106', institucionId: 6, estado: 'PENDIENTE' as const, nivelUrgencia: 'BAJA' as const, fechaPrioritaria: now.slice(0, 10), sincronizadoEn: now },
      { id: 7, idMinisterioExterno: 'MED-SJ-2026-0109', institucionId: 9, estado: 'PENDIENTE' as const, nivelUrgencia: 'ALTA' as const, fechaPrioritaria: now.slice(0, 10), sincronizadoEn: now },
      { id: 8, idMinisterioExterno: 'MED-SJ-2026-0107', institucionId: 7, estado: 'PENDIENTE' as const, nivelUrgencia: 'MEDIA' as const, fechaPrioritaria: now.slice(0, 10), sincronizadoEn: now },
      { id: 9, idMinisterioExterno: 'MED-SJ-2026-0108', institucionId: 8, estado: 'PENDIENTE' as const, nivelUrgencia: 'BAJA' as const, fechaPrioritaria: now.slice(0, 10), sincronizadoEn: now },
    ];

    const detallePedidos = [
      { id: 1, pedidoId: 1, articuloId: 'KIT-PRIM-01', cantidad: 8 },
      { id: 2, pedidoId: 1, articuloId: 'PAPEL-A4-05', cantidad: 4 },
      { id: 3, pedidoId: 2, articuloId: 'GUARD-T10', cantidad: 6 },
      { id: 4, pedidoId: 2, articuloId: 'LIMP-INST-01', cantidad: 5 },
      { id: 5, pedidoId: 3, articuloId: 'TECH-NET-10', cantidad: 5 },
      { id: 6, pedidoId: 3, articuloId: 'PAPEL-A4-05', cantidad: 6 },
      { id: 7, pedidoId: 4, articuloId: 'MOD-ALIM-01', cantidad: 10 },
      { id: 8, pedidoId: 4, articuloId: 'KIT-PRIM-01', cantidad: 6 },
      { id: 9, pedidoId: 5, articuloId: 'LIMP-INST-01', cantidad: 8 },
      { id: 10, pedidoId: 5, articuloId: 'GUARD-T10', cantidad: 4 },
      { id: 11, pedidoId: 6, articuloId: 'MOD-ALIM-01', cantidad: 12 },
      { id: 12, pedidoId: 7, articuloId: 'MOD-ALIM-01', cantidad: 6 },
      { id: 13, pedidoId: 8, articuloId: 'KIT-PRIM-01', cantidad: 10 },
      { id: 14, pedidoId: 8, articuloId: 'TECH-NET-10', cantidad: 3 },
      { id: 15, pedidoId: 9, articuloId: 'GUARD-T10', cantidad: 5 },
      { id: 16, pedidoId: 9, articuloId: 'LIMP-INST-01', cantidad: 4 },
    ];

    return {
      seq: {
        vehiculos: 4,
        bultos: 6,
        instituciones: 9,
        pedidos: 9,
        detalles: 16,
        hojasRuta: 0,
        paradas: 0,
        auditoria: 0,
      },
      roles,
      usuarios,
      refreshTokens: [],
      depositos,
      vehiculos,
      articulos,
      bultosDimensiones,
      instituciones,
      pedidos,
      detallePedidos,
      hojasRuta: [],
      itinerarioParadas: [],
      auditoriaEventos: [],
    };
  }
}
