import { ConflictError, NotFoundError } from '../../domain/errors/DomainError';
import {
  IAuditoriaRepository,
  IHojaRutaRepository,
  IRemitoGenerator,
} from '../ports';

export class DespachoEntregaUseCases {
  constructor(
    private readonly hojaRutaRepo: IHojaRutaRepository,
    private readonly remitoGenerator: IRemitoGenerator,
    private readonly auditoriaRepo: IAuditoriaRepository
  ) {}

  async listarHojasRuta(choferId?: string) {
    return this.hojaRutaRepo.findAll(choferId);
  }

  async obtenerHojaRuta(id: number) {
    const hoja = await this.hojaRutaRepo.findById(id);
    if (!hoja) {
      throw new NotFoundError('Hoja de ruta no encontrada');
    }
    return hoja;
  }

  async despacharHojaRuta(id: number, actorId: string, ipOrigen: string | null) {
    const hoja = await this.hojaRutaRepo.findById(id);
    if (!hoja) {
      throw new NotFoundError('Hoja de ruta no encontrada');
    }
    if (hoja.estado === 'FINALIZADA' || hoja.estado === 'CANCELADA') {
      throw new ConflictError(`No se puede despachar una hoja de ruta en estado ${hoja.estado}.`);
    }

    // Transacción atómica desacoplada de la generación de PDF (Contingencia C-05)
    const actualizada = await this.hojaRutaRepo.markDispatchedAtomic(id);

    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'DESPACHO_HOJA_RUTA',
      recursoAfectado: 'hojas_ruta',
      recursoId: String(id),
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Hoja #${id} (${actualizada.codigoQrSerial}) y ${actualizada.paradas.length} pedido(s) marcados EN_TRANSITO.`,
    });

    return actualizada;
  }

  async emitirRemitoDocumento(
    id: number,
    actorId: string,
    ipOrigen: string | null,
    simularFallaPdf = false
  ): Promise<{ format: 'PDF' | 'CSV'; contentType: string; filename: string; content: Buffer }> {
    const hoja = await this.hojaRutaRepo.findById(id);
    if (!hoja) {
      throw new NotFoundError('Hoja de ruta no encontrada');
    }

    try {
      if (simularFallaPdf) {
        throw new Error('FALLA_SIMULADA_RENDERIZADOR_PDF');
      }
      const pdf = await this.remitoGenerator.generatePdf(hoja);
      await this.auditoriaRepo.log({
        usuarioId: actorId,
        tipoOperacion: 'EMISION_REMITO_PDF',
        recursoAfectado: 'hojas_ruta',
        recursoId: String(id),
        resultado: 'EXITO',
        ipOrigen,
        observaciones: `Remito PDF generado para ${hoja.codigoQrSerial}`,
      });
      return {
        format: 'PDF',
        contentType: 'application/pdf',
        filename: `remito-hoja-${hoja.id}-${hoja.codigoQrSerial}.pdf`,
        content: pdf,
      };
    } catch (err) {
      // Contingencia C-05: respaldo automático en CSV plano para no demorar la salida del camión
      const csv = this.remitoGenerator.generateCsvFallback(hoja);
      await this.auditoriaRepo.log({
        usuarioId: actorId,
        tipoOperacion: 'EMISION_REMITO_CSV_CONTINGENCIA_C05',
        recursoAfectado: 'hojas_ruta',
        recursoId: String(id),
        resultado: 'ERROR',
        ipOrigen,
        observaciones: `Falla en motor PDF (${(err as Error).message}). Entregado CSV de respaldo.`,
      });
      return {
        format: 'CSV',
        contentType: 'text/csv; charset=utf-8',
        filename: `remito-contingencia-hoja-${hoja.id}.csv`,
        content: Buffer.from(csv, 'utf-8'),
      };
    }
  }

  async consultarParadaPorQr(codigoQrParada: string) {
    const found = await this.hojaRutaRepo.findParadaByQr(codigoQrParada.trim());
    if (!found) {
      throw new NotFoundError(`No existe ninguna parada asociada al código QR '${codigoQrParada}'.`);
    }
    return found;
  }

  async confirmarEntregaQr(
    codigoQrParada: string,
    receptor: { nombreReceptor: string; dniReceptor: string; observaciones?: string },
    actorId: string,
    ipOrigen: string | null
  ) {
    const found = await this.hojaRutaRepo.findParadaByQr(codigoQrParada.trim());
    if (!found) {
      throw new NotFoundError(`Código QR de parada '${codigoQrParada}' no encontrado.`);
    }
    if (found.parada.firmaRecibo) {
      throw new ConflictError('Esta entrega ya fue confirmada anteriormente.');
    }

    const res = await this.hojaRutaRepo.confirmParadaDelivery(codigoQrParada.trim(), receptor);

    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'CONFIRMACION_ENTREGA_QR',
      recursoAfectado: 'itinerario_paradas',
      recursoId: String(res.parada.id),
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Entrega confirmada en pedido #${res.parada.pedidoId} por ${receptor.nombreReceptor} (DNI ${receptor.dniReceptor}).`,
    });

    return res;
  }
}
