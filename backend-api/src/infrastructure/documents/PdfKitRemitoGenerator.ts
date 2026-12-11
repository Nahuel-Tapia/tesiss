import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { IRemitoGenerator } from '../../application/ports';
import { HojaRuta } from '../../domain/entities';

export class PdfKitRemitoGenerator implements IRemitoGenerator {
  async generatePdf(hojaRuta: HojaRuta): Promise<Buffer> {
    const qrMasterBuf = await QRCode.toBuffer(hojaRuta.codigoQrSerial, {
      width: 96,
      margin: 1,
    });

    const paradaQrBuffers = await Promise.all(
      hojaRuta.paradas.map((p) =>
        QRCode.toBuffer(p.codigoQrParada, { width: 58, margin: 1 })
      )
    );

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 42 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Membrete institucional
      doc.rect(42, 36, 511, 74).fill('#0F2A4A');
      doc.fillColor('#FFFFFF').fontSize(14).font('Helvetica-Bold')
        .text('MINISTERIO DE EDUCACIÓN — PROVINCIA DE SAN JUAN', 56, 48);
      doc.fontSize(10).font('Helvetica')
        .text('REMITO OFICIAL DE DESPACHO Y TRAZABILIDAD LOGÍSTICA (B2G)', 56, 68)
        .text(`Hoja de Ruta #${hojaRuta.id}   |   Serial: ${hojaRuta.codigoQrSerial}`, 56, 84);

      doc.image(qrMasterBuf, 474, 41, { width: 64, height: 64 });

      // Metadatos del viaje
      doc.fillColor('#111827').moveDown(3.2);
      const yMeta = 126;
      doc.fontSize(9.5).font('Helvetica-Bold').text('DATOS DEL TRANSPORTE Y PLANIFICACIÓN', 42, yMeta);
      doc.moveTo(42, yMeta + 13).lineTo(553, yMeta + 13).strokeColor('#CBD5E1').stroke();

      doc.font('Helvetica').fontSize(9);
      const patente = hojaRuta.vehiculo?.patente ?? `Vehículo #${hojaRuta.vehiculoId}`;
      const modelo = hojaRuta.vehiculo?.marcaModelo ?? '';
      doc.text(`Patente / Unidad: ${patente} ${modelo}`, 42, yMeta + 20);
      doc.text(`Chofer Asignado: ${hojaRuta.choferNombre ?? 'A designar'}`, 42, yMeta + 34);
      doc.text(`Fecha Programada: ${hojaRuta.fechaProgramada}`, 42, yMeta + 48);
      doc.text(`Estado: ${hojaRuta.estado}`, 42, yMeta + 62);

      doc.text(`Distancia Total: ${hojaRuta.distanciaTotalKm} km`, 330, yMeta + 20);
      doc.text(`Tiempo Estimado: ${hojaRuta.tiempoEstimadoMins} min`, 330, yMeta + 34);
      doc.text(`Carga Total: ${hojaRuta.pesoTotalKg} kg  (${hojaRuta.volumenOcupadoM3} m³)`, 330, yMeta + 48);
      doc.text(`Ocupación 3D: ${hojaRuta.porcentajeOcupacion}%`, 330, yMeta + 62);

      // Tabla de paradas correlativa con km parciales y columna de firma/sello (HU-07 CA-3)
      let y = 216;
      doc.rect(42, y, 511, 22).fill('#E2E8F0');
      doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8.5);
      doc.text('#', 48, y + 7, { width: 18 });
      doc.text('INSTITUCIÓN / CUE / PEDIDO', 68, y + 7, { width: 205 });
      doc.text('KM', 278, y + 7, { width: 35 });
      doc.text('QR PARADA', 318, y + 7, { width: 70 });
      doc.text('FIRMA Y SELLO RECTOR / FECHA', 396, y + 7, { width: 152 });
      y += 24;

      hojaRuta.paradas.forEach((parada, idx) => {
        if (y > 700) {
          doc.addPage();
          y = 50;
        }
        const rowH = 66;
        doc.rect(42, y, 511, rowH).strokeColor('#CBD5E1').stroke();

        const inst = parada.pedido?.institucion;
        const articulosResumen = (parada.pedido?.detalles ?? [])
          .map((d) => `${d.cantidad}x ${d.articuloNombre ?? d.articuloId}`)
          .join(', ');

        doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(10)
          .text(String(parada.ordenVisita), 48, y + 10, { width: 18 });

        doc.font('Helvetica-Bold').fontSize(8.5)
          .text(inst?.nombre ?? `Pedido #${parada.pedidoId}`, 68, y + 6, { width: 205 });
        doc.font('Helvetica').fontSize(7.5).fillColor('#334155')
          .text(`CUE: ${inst?.cue ?? 'S/D'} | ${inst?.departamento ?? ''}`, 68, y + 19, { width: 205 })
          .text(articulosResumen.slice(0, 95), 68, y + 31, { width: 205 });

        doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8.5)
          .text(`${parada.kmParcial}`, 278, y + 14, { width: 35 });

        doc.image(paradaQrBuffers[idx], 324, y + 4, { width: 46, height: 46 });
        doc.font('Helvetica').fontSize(6.2).fillColor('#475569')
          .text(parada.codigoQrParada, 314, y + 52, { width: 76, align: 'center' });

        // Columna de firma/sello escolar
        doc.moveTo(400, y + 42).lineTo(544, y + 42).strokeColor('#94A3B8').stroke();
        doc.fontSize(7).fillColor('#64748B')
          .text(
            parada.firmaRecibo
              ? `RECIBIDO: ${parada.nombreReceptor ?? ''} (DNI ${parada.dniReceptor ?? ''})`
              : 'Firma, aclaración, DNI y sello escolar',
            398,
            y + 46,
            { width: 148 }
          );

        y += rowH;
      });

      doc.fontSize(7.5).fillColor('#64748B')
        .text(
          'Documento generado por el Sistema Inteligente de Optimización Logística (San Juan). Válido para auditoría del Tribunal de Cuentas.',
          42,
          780,
          { align: 'center', width: 511 }
        );

      doc.end();
    });
  }

  generateCsvFallback(hojaRuta: HojaRuta): string {
    const header = [
      'orden_visita',
      'hoja_ruta_id',
      'patente',
      'codigo_qr_parada',
      'cue',
      'institucion',
      'departamento',
      'km_parcial',
      'nombre_receptor',
      'firma_sello',
    ].join(',');

    const escapeCsv = (val: string | number | null | undefined) => {
      const str = String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };

    const rows = hojaRuta.paradas.map((p) => {
      const inst = p.pedido?.institucion;
      return [
        p.ordenVisita,
        hojaRuta.id,
        escapeCsv(hojaRuta.vehiculo?.patente ?? hojaRuta.vehiculoId),
        escapeCsv(p.codigoQrParada),
        escapeCsv(inst?.cue ?? ''),
        escapeCsv(inst?.nombre ?? `Pedido #${p.pedidoId}`),
        escapeCsv(inst?.departamento ?? ''),
        p.kmParcial,
        escapeCsv(p.nombreReceptor ?? ''),
        escapeCsv(p.firmaRecibo ? 'CONFIRMADO' : 'PENDIENTE_FIRMA'),
      ].join(',');
    });

    return [header, ...rows].join('\n');
  }
}
