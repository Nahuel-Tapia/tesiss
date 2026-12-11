import {
  BinPackingResult,
  CvrpResult,
  IOptimizerGateway,
  VisionMeasureResult,
} from '../../application/ports';
import { DomainError } from '../../domain/errors/DomainError';

export class HttpOptimizerGateway implements IOptimizerGateway {
  constructor(private readonly baseUrl: string) {}

  async measureBox(params: {
    cenitalBuffer: Buffer;
    cenitalName: string;
    lateralBuffer?: Buffer;
    lateralName?: string;
    arucoMarkerCm: number;
    altoManualCm?: number;
  }): Promise<VisionMeasureResult> {
    const form = new FormData();
    form.append(
      'imagen_cenital',
      new Blob([new Uint8Array(params.cenitalBuffer)]),
      params.cenitalName || 'cenital.jpg'
    );
    if (params.lateralBuffer) {
      form.append(
        'imagen_lateral',
        new Blob([new Uint8Array(params.lateralBuffer)]),
        params.lateralName || 'lateral.jpg'
      );
    }
    form.append('aruco_marker_cm', String(params.arucoMarkerCm));
    if (params.altoManualCm !== undefined) {
      form.append('alto_manual_cm', String(params.altoManualCm));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000); // RNF-01 < 3s
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/vision/measure`, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
      const json = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        const detail = (json.detail as Record<string, string> | undefined)?.mensaje;
        throw new Error(detail ?? 'Medición visual rechazada por el motor OpenCV.');
      }
      return json as unknown as VisionMeasureResult;
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        throw new Error('Timeout de 3 segundos excedido en el servicio de Visión Artificial (RNF-01).');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async syntheticMeasureTest(params: {
    anchoCm: number;
    profundidadCm: number;
    altoCm: number;
    arucoMarkerCm: number;
  }): Promise<VisionMeasureResult> {
    const res = await fetch(`${this.baseUrl}/api/v1/vision/synthetic-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ancho_cm: params.anchoCm,
        profundidad_cm: params.profundidadCm,
        alto_cm: params.altoCm,
        aruco_marker_cm: params.arucoMarkerCm,
      }),
    });
    const json = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new DomainError(
        (json.detail as Record<string, string> | undefined)?.mensaje ?? 'Error en prueba sintética CV',
        res.status
      );
    }
    return json as unknown as VisionMeasureResult;
  }

  async getArucoTemplatePng(arucoCm = 5): Promise<Buffer> {
    const res = await fetch(`${this.baseUrl}/api/v1/vision/aruco-template?aruco_cm=${arucoCm}`);
    if (!res.ok) {
      throw new DomainError('No se pudo generar la plantilla ArUco', res.status);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  async solveBinPacking(payload: unknown): Promise<BinPackingResult> {
    const res = await fetch(`${this.baseUrl}/api/v1/binpacking/solve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new DomainError('Error en el motor de 3D Bin Packing', res.status, 'BINPACKING_ERROR', json);
    }
    return json as BinPackingResult;
  }

  async solveCvrp(payload: unknown): Promise<CvrpResult> {
    const res = await fetch(`${this.baseUrl}/api/v1/routing/cvrp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new DomainError('Error en el motor de ruteo CVRP', res.status, 'CVRP_ERROR', json);
    }
    return json as CvrpResult;
  }

  async runRoutingBenchmark(payload: unknown): Promise<Record<string, unknown>> {
    const res = await fetch(`${this.baseUrl}/api/v1/benchmark/routing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new DomainError('Error ejecutando benchmark de ruteo', res.status, 'BENCHMARK_ERROR', json);
    }
    return json;
  }

  async runVisionQaBattery(): Promise<Record<string, unknown>> {
    const res = await fetch(`${this.baseUrl}/api/v1/benchmark/vision-qa`, {
      method: 'POST',
    });
    const json = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new DomainError('Error ejecutando batería QA de Visión Artificial', res.status, 'VISION_QA_ERROR', json);
    }
    return json;
  }
}
