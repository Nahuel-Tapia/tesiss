import { IMinisterioB2GGateway, UpsertPedidoB2GDTO } from '../../application/ports';

/**
 * Adaptador B2G intercambiable que simula el servicio central del Ministerio de Educación de San Juan.
 * En producción se reemplaza por un HttpMinisterioB2GGateway apuntando al endpoint ministerial real
 * sin modificar los casos de uso (Principio OCP / DIP de Clean Architecture).
 */
export class MockMinisterioB2GGateway implements IMinisterioB2GGateway {
  async fetchPendingApprovedOrders(simularCaida = false): Promise<UpsertPedidoB2GDTO[]> {
    if (simularCaida) {
      throw new Error('HTTP 503 Service Unavailable — Servidor Ministerial en mantenimiento');
    }

    const hoy = new Date();
    const plusDays = (n: number) => new Date(hoy.getTime() + n * 86400000).toISOString().slice(0, 10);

    return [
      {
        idMinisterioExterno: 'MED-SJ-2026-0101',
        institucionCue: '700010100', // Escuela Normal Sarmiento (Capital)
        nivelUrgencia: 'ALTA',
        fechaPrioritaria: plusDays(1),
        detalles: [
          { articuloId: 'KIT-PRIM-01', cantidad: 8 },
          { articuloId: 'PAPEL-A4-05', cantidad: 4 },
        ],
      },
      {
        idMinisterioExterno: 'MED-SJ-2026-0102',
        institucionCue: '700024500', // Esc. Prov. Santa Fe (Rawson)
        nivelUrgencia: 'ALTA',
        fechaPrioritaria: plusDays(1),
        detalles: [
          { articuloId: 'GUARD-T10', cantidad: 6 },
          { articuloId: 'LIMP-INST-01', cantidad: 5 },
        ],
      },
      {
        idMinisterioExterno: 'MED-SJ-2026-0103',
        institucionCue: '700031200', // Esc. Técnica Obreros del Porvenir (Rivadavia)
        nivelUrgencia: 'MEDIA',
        fechaPrioritaria: plusDays(2),
        detalles: [
          { articuloId: 'TECH-NET-10', cantidad: 5 },
          { articuloId: 'PAPEL-A4-05', cantidad: 6 },
        ],
      },
      {
        idMinisterioExterno: 'MED-SJ-2026-0104',
        institucionCue: '700040800', // Esc. Antonio Torres (Chimbas)
        nivelUrgencia: 'ALTA',
        fechaPrioritaria: plusDays(1),
        detalles: [
          { articuloId: 'MOD-ALIM-01', cantidad: 10 },
          { articuloId: 'KIT-PRIM-01', cantidad: 6 },
        ],
      },
      {
        idMinisterioExterno: 'MED-SJ-2026-0105',
        institucionCue: '700051900', // Esc. Carlos Pellegrini (Santa Lucía)
        nivelUrgencia: 'MEDIA',
        fechaPrioritaria: plusDays(3),
        detalles: [
          { articuloId: 'LIMP-INST-01', cantidad: 8 },
          { articuloId: 'GUARD-T10', cantidad: 4 },
        ],
      },
      {
        idMinisterioExterno: 'MED-SJ-2026-0106',
        institucionCue: '700062300', // Esc. Agrotécnica Manuel Belgrano (Pocito)
        nivelUrgencia: 'BAJA',
        fechaPrioritaria: plusDays(4),
        detalles: [
          { articuloId: 'MOD-ALIM-01', cantidad: 12 },
          { articuloId: 'PAPEL-A4-05', cantidad: 3 },
        ],
      },
      {
        idMinisterioExterno: 'MED-SJ-2026-0107',
        institucionCue: '700073400', // Esc. Normal Caucete
        nivelUrgencia: 'MEDIA',
        fechaPrioritaria: plusDays(2),
        detalles: [
          { articuloId: 'KIT-PRIM-01', cantidad: 10 },
          { articuloId: 'TECH-NET-10', cantidad: 3 },
        ],
      },
      {
        idMinisterioExterno: 'MED-SJ-2026-0108',
        institucionCue: '700084100', // Esc. Secundaria de Albardón
        nivelUrgencia: 'BAJA',
        fechaPrioritaria: plusDays(5),
        detalles: [
          { articuloId: 'GUARD-T10', cantidad: 5 },
          { articuloId: 'LIMP-INST-01', cantidad: 4 },
        ],
      },
      {
        idMinisterioExterno: 'MED-SJ-2026-0109',
        institucionCue: '700099900', // Esc. Albergue Valle Fértil Norte (Sin Geo -> Prueba C-04!)
        nivelUrgencia: 'ALTA',
        fechaPrioritaria: plusDays(1),
        detalles: [
          { articuloId: 'MOD-ALIM-01', cantidad: 6 },
        ],
      },
    ];
  }
}
