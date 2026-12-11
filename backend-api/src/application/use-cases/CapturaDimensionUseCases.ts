import { NotFoundError, UnprocessableError } from '../../domain/errors/DomainError';
import {
  IArticuloRepository,
  IAuditoriaRepository,
  IOptimizerGateway,
} from '../ports';

export class CapturaDimensionUseCases {
  constructor(
    private readonly articuloRepo: IArticuloRepository,
    private readonly optimizerGateway: IOptimizerGateway,
    private readonly auditoriaRepo: IAuditoriaRepository
  ) {}

  async listarArticulos() {
    return this.articuloRepo.findAllWithDimensions();
  }

  async historialArticulo(articuloId: string) {
    return this.articuloRepo.getHistory(articuloId);
  }

  async medirConVisionArtificial(params: {
    cenitalBuffer: Buffer;
    cenitalName: string;
    lateralBuffer?: Buffer;
    lateralName?: string;
    arucoMarkerCm: number;
    altoManualCm?: number;
  }) {
    try {
      return await this.optimizerGateway.measureBox(params);
    } catch (err) {
      throw new UnprocessableError(
        (err as Error).message ||
          'Medición no confiable. Reubique el objeto en la zona iluminada o ingrese las dimensiones manualmente.',
        'MEDICION_NO_CONFIABLE',
        { activarContingenciaC01: true }
      );
    }
  }

  async ejecutarPruebaSinteticaCV(params: {
    anchoCm: number;
    profundidadCm: number;
    altoCm: number;
    arucoMarkerCm: number;
  }) {
    return this.optimizerGateway.syntheticMeasureTest(params);
  }

  async obtenerPlantillaArucoPng(arucoCm = 5) {
    return this.optimizerGateway.getArucoTemplatePng(arucoCm);
  }

  async ejecutarBateriaQaVision(actorId: string, ipOrigen: string | null) {
    const res = await this.optimizerGateway.runVisionQaBattery();
    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'BENCHMARK_QA_VISION_CV',
      recursoAfectado: 'vision_artificial',
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Batería QA ejecutada: ${res.aprobados_qa}/${res.total_casos} aprobados (error máx ${res.error_maximo_pct}%)`,
    });
    return res;
  }

  async guardarDimensiones(
    data: {
      articuloId: string;
      altoCm: number;
      anchoCm: number;
      profundidadCm: number;
      pesoUnitarioKg: number;
      errorToleranciaPct: number | null;
      capturaManual: boolean;
      imagenEvidenciaUrl: string | null;
    },
    operadorId: string,
    ipOrigen: string | null
  ) {
    const articulo = await this.articuloRepo.findById(data.articuloId);
    if (!articulo) {
      throw new NotFoundError(`Artículo ${data.articuloId} no encontrado en el catálogo.`);
    }

    if (!data.capturaManual && data.errorToleranciaPct !== null && data.errorToleranciaPct >= 5) {
      throw new UnprocessableError(
        'El margen de error supera el umbral QA del 5%. Utilice ingreso manual (Contingencia C-01).'
      );
    }

    const saved = await this.articuloRepo.saveDimension({
      ...data,
      capturadoPor: operadorId,
    });

    await this.auditoriaRepo.log({
      usuarioId: operadorId,
      tipoOperacion: data.capturaManual ? 'CAPTURA_DIMENSION_MANUAL_C01' : 'CAPTURA_DIMENSION_CV',
      recursoAfectado: 'bultos_dimensiones',
      recursoId: String(saved.id),
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `${articulo.id}: ${saved.anchoCm}x${saved.profundidadCm}x${saved.altoCm} cm, ${saved.pesoUnitarioKg} kg`,
    });

    return saved;
  }
}
