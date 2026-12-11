import crypto from 'crypto';
import {
  DomainError,
  NotFoundError,
  UnprocessableError,
} from '../../domain/errors/DomainError';
import {
  IAuditoriaRepository,
  IDepositoRepository,
  IHojaRutaRepository,
  IOptimizerGateway,
  IPedidoRepository,
  IVehiculoRepository,
} from '../ports';

export class PlanificacionUseCases {
  constructor(
    private readonly pedidoRepo: IPedidoRepository,
    private readonly vehiculoRepo: IVehiculoRepository,
    private readonly depositoRepo: IDepositoRepository,
    private readonly hojaRutaRepo: IHojaRutaRepository,
    private readonly optimizerGateway: IOptimizerGateway,
    private readonly auditoriaRepo: IAuditoriaRepository
  ) {}

  private buildItemsForBinPacking(
    pedidos: Awaited<ReturnType<IPedidoRepository['findByIds']>>,
    ordenPorPedido?: Map<number, number>
  ) {
    const faltantesDimension: string[] = [];
    const items: Array<{
      pedido_id: number;
      articulo_id: string;
      articulo_nombre: string;
      orden_visita: number;
      urgencia: string;
      ancho_cm: number;
      profundidad_cm: number;
      alto_cm: number;
      peso_kg: number;
      cantidad: number;
    }> = [];

    for (const pedido of pedidos) {
      for (const det of pedido.detalles) {
        if (!det.dimensionVigente) {
          faltantesDimension.push(`${det.articuloId} (Pedido #${pedido.id})`);
          continue;
        }
        items.push({
          pedido_id: pedido.id,
          articulo_id: det.articuloId,
          articulo_nombre: det.articuloNombre ?? det.articuloId,
          orden_visita: ordenPorPedido?.get(pedido.id) ?? 1,
          urgencia: pedido.nivelUrgencia,
          ancho_cm: det.dimensionVigente.anchoCm,
          profundidad_cm: det.dimensionVigente.profundidadCm,
          alto_cm: det.dimensionVigente.altoCm,
          peso_kg: det.dimensionVigente.pesoUnitarioKg,
          cantidad: det.cantidad,
        });
      }
    }

    if (faltantesDimension.length > 0) {
      throw new UnprocessableError(
        `Los siguientes artículos no tienen dimensiones capturadas aún: ${faltantesDimension.join(', ')}. Realice la captura en HU-04.`,
        'MISSING_DIMENSIONS',
        { faltantesDimension }
      );
    }

    return items;
  }

  async simularCubicaje3D(
    params: { vehiculoId: number; pedidoIds: number[]; respetarOrdenLifo?: boolean },
    actorId: string,
    ipOrigen: string | null
  ) {
    const vehiculo = await this.vehiculoRepo.findById(params.vehiculoId);
    if (!vehiculo || vehiculo.estado !== 'OPERATIVO') {
      throw new NotFoundError('Vehículo no encontrado o no se encuentra en estado OPERATIVO.');
    }

    const pedidos = await this.pedidoRepo.findByIds(params.pedidoIds);
    if (pedidos.length === 0) {
      throw new DomainError('Debe seleccionar al menos un pedido válido.');
    }

    const items = this.buildItemsForBinPacking(pedidos);

    const resultado = await this.optimizerGateway.solveBinPacking({
      vehiculo: {
        id: vehiculo.id,
        largo_caja_cm: vehiculo.largoCajaCm,
        ancho_caja_cm: vehiculo.anchoCajaCm,
        alto_caja_cm: vehiculo.altoCajaCm,
        carga_util_maxima_kg: vehiculo.cargaUtilMaximaKg,
      },
      items,
      respetar_orden_lifo: params.respetarOrdenLifo ?? true,
    });

    if (resultado.aprobado) {
      await this.pedidoRepo.updateEstadoMany(
        pedidos.map((p) => p.id),
        'CUBICAJE_APROBADO'
      );
    }

    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'SIMULACION_BIN_PACKING_3D',
      recursoAfectado: 'vehiculos',
      recursoId: String(vehiculo.id),
      resultado: resultado.aprobado ? 'EXITO' : 'ERROR',
      ipOrigen,
      observaciones: resultado.aprobado
        ? `Cubicaje aprobado para ${pedidos.length} pedidos (${resultado.porcentaje_ocupacion_volumen}% vol, ${resultado.porcentaje_ocupacion_peso}% peso)`
        : `Desborde volumétrico/peso: ${resultado.sugerencia}`,
    });

    return { vehiculo, resultado };
  }

  async generarPlanificacionOptima(
    params: {
      pedidoIds: number[];
      vehiculoIds?: number[]; // Si viene 1 -> modo asistido TSP; si vienen varios o vacío -> CVRP flota operativa
      choferNombre?: string | null;
      fechaProgramada?: string;
      usarOsrm?: boolean;
    },
    actorId: string,
    ipOrigen: string | null
  ) {
    const deposito = await this.depositoRepo.findDefault();
    const pedidos = await this.pedidoRepo.findByIds(params.pedidoIds);
    if (pedidos.length === 0) {
      throw new DomainError('No se encontraron pedidos para planificar.');
    }

    // Contingencia C-04: aislar escuelas sin geolocalización verificada sin abortar el cálculo
    const pedidosValidos: typeof pedidos = [];
    const pedidosAislados: Array<{
      pedidoId: number;
      institucionId: number;
      institucionNombre: string;
      cue: string;
      motivo: string;
    }> = [];

    for (const p of pedidos) {
      if (
        !p.institucion ||
        !p.institucion.geolocalizacionVerificada ||
        p.institucion.lat === null ||
        p.institucion.lng === null
      ) {
        pedidosAislados.push({
          pedidoId: p.id,
          institucionId: p.institucionId,
          institucionNombre: p.institucion?.nombre ?? 'Institución desconocida',
          cue: p.institucion?.cue ?? 'S/D',
          motivo: 'Institución sin coordenadas geoespaciales verificadas (Contingencia C-04).',
        });
      } else {
        pedidosValidos.push(p);
      }
    }

    if (pedidosValidos.length === 0) {
      throw new UnprocessableError(
        'Ninguno de los pedidos seleccionados cuenta con geolocalización verificada.',
        'ALL_NODES_UNVERIFIED',
        { pedidosAislados }
      );
    }

    // Validar que todos los artículos tengan dimensiones vigentes
    this.buildItemsForBinPacking(pedidosValidos);

    // Determinar flota disponible
    const operativos = await this.vehiculoRepo.findAll('OPERATIVO');
    const vehiculosElegidos =
      params.vehiculoIds && params.vehiculoIds.length > 0
        ? operativos.filter((v) => params.vehiculoIds!.includes(v.id))
        : operativos;

    if (vehiculosElegidos.length === 0) {
      throw new DomainError('No hay vehículos operativos disponibles para asignar rutas.');
    }

    // Armar demanda agregada por pedido para CVRP
    const nodos = pedidosValidos.map((p) => {
      let peso = 0;
      let volM3 = 0;
      for (const det of p.detalles) {
        const d = det.dimensionVigente!;
        peso += d.pesoUnitarioKg * det.cantidad;
        volM3 += (d.volumenCm3 * det.cantidad) / 1_000_000;
      }
      return {
        pedido_id: p.id,
        institucion_id: p.institucionId,
        institucion_nombre: p.institucion!.nombre,
        lat: p.institucion!.lat!,
        lng: p.institucion!.lng!,
        peso_kg: Number(peso.toFixed(2)),
        volumen_m3: Number(volM3.toFixed(4)),
        urgencia: p.nivelUrgencia,
      };
    });

    // 1. Ejecutar motor CVRP / TSP en Python OR-Tools + OSRM/Haversine
    const cvrp = await this.optimizerGateway.solveCvrp({
      deposito: { lat: deposito.lat, lng: deposito.lng },
      vehiculos: vehiculosElegidos.map((v) => ({
        id: v.id,
        patente: v.patente,
        carga_util_maxima_kg: v.cargaUtilMaximaKg,
        volumen_max_m3: v.capacidadVolumetricaM3,
      })),
      nodos,
      usar_osrm: params.usarOsrm ?? true,
    });

    const fecha = params.fechaProgramada ?? new Date().toISOString().slice(0, 10);
    const hojasCreadas = [];
    const alertasCubicaje = [];

    // 2. Para cada ruta generada, correr 3D Bin Packing en orden LIFO exacto de las paradas y persistir
    for (const ruta of cvrp.rutas) {
      const vehiculo = vehiculosElegidos.find((v) => v.id === ruta.vehiculo_id)!;
      const ordenMap = new Map<number, number>();
      const pedidosDeRuta = [];
      for (const parada of ruta.paradas) {
        ordenMap.set(parada.pedido_id, parada.orden_visita);
        const found = pedidosValidos.find((p) => p.id === parada.pedido_id);
        if (found) pedidosDeRuta.push(found);
      }

      const itemsBp = this.buildItemsForBinPacking(pedidosDeRuta, ordenMap);
      const bp = await this.optimizerGateway.solveBinPacking({
        vehiculo: {
          id: vehiculo.id,
          largo_caja_cm: vehiculo.largoCajaCm,
          ancho_caja_cm: vehiculo.anchoCajaCm,
          alto_caja_cm: vehiculo.altoCajaCm,
          carga_util_maxima_kg: vehiculo.cargaUtilMaximaKg,
        },
        items: itemsBp,
        respetar_orden_lifo: true,
      });

      if (!bp.aprobado) {
        alertasCubicaje.push({
          vehiculoId: vehiculo.id,
          patente: vehiculo.patente,
          sugerencia: bp.sugerencia,
        });
      }

      const codigoQrSerial = `HR-SJ-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;

      const hoja = await this.hojaRutaRepo.createWithParadas({
        depositoOrigenId: deposito.id,
        vehiculoId: vehiculo.id,
        coordinadorId: actorId,
        choferId: null,
        choferNombre: params.choferNombre ?? 'Carlos Domínguez (Chofer Oficial)',
        fechaProgramada: fecha,
        distanciaTotalKm: ruta.distancia_total_km,
        tiempoEstimadoMins: ruta.tiempo_estimado_mins,
        pesoTotalKg: bp.peso_total_kg,
        volumenOcupadoM3: bp.volumen_ocupado_m3,
        porcentajeOcupacion: Math.min(100, bp.porcentaje_ocupacion_volumen),
        planEstibaJson: bp.bultos_ubicados,
        geometriaGeoJson: ruta.geometria_geojson,
        fuenteMatriz: cvrp.fuente_matriz,
        codigoQrSerial,
        paradas: ruta.paradas.map((par) => ({
          pedidoId: par.pedido_id,
          ordenVisita: par.orden_visita,
          kmParcial: par.km_parcial,
          tiempoParcialMin: par.tiempo_parcial_min,
          codigoQrParada: `PAR-SJ-${par.pedido_id}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        })),
      });

      hojasCreadas.push(hoja);
    }

    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'GENERACION_RUTA_CVRP',
      recursoAfectado: 'hojas_ruta',
      recursoId: hojasCreadas.map((h) => h.id).join(','),
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Generadas ${hojasCreadas.length} hoja(s) de ruta (${cvrp.distancia_total_flota_km} km, fuente ${cvrp.fuente_matriz}). Aislados: ${pedidosAislados.length}`,
    });

    return {
      fuenteMatriz: cvrp.fuente_matriz,
      distanciaTotalFlotaKm: cvrp.distancia_total_flota_km,
      distanciaManualReferenciaKm: cvrp.distancia_manual_referencia_km ?? cvrp.distancia_total_flota_km,
      ahorroKmPct: cvrp.ahorro_km_pct ?? 0,
      geometriaManualGeoJson: cvrp.geometria_manual_geojson ?? null,
      tiempoProcesamientoMs: cvrp.tiempo_procesamiento_ms,
      hojasRuta: hojasCreadas,
      pedidosAislados,
      pedidosNoAsignados: cvrp.pedidos_no_asignados,
      alertasCubicaje,
    };
  }

  async ejecutarBenchmarkRoi(
    params: {
      precioCombustibleArs: number;
      consumoLitros100km: number;
      viajesMensualesEstimados: number;
      costoVpsMensualArs: number;
      usarOsrm: boolean;
    },
    actorId: string,
    ipOrigen: string | null
  ) {
    const deposito = await this.depositoRepo.findDefault();
    const operativos = await this.vehiculoRepo.findAll('OPERATIVO');
    const todosPedidos = await this.pedidoRepo.findAll();

    const nodos = todosPedidos
      .filter((p) => p.institucion?.geolocalizacionVerificada && p.institucion.lat !== null && p.institucion.lng !== null)
      .map((p) => {
        let peso = 0;
        let volM3 = 0;
        for (const det of p.detalles) {
          if (det.dimensionVigente) {
            peso += det.dimensionVigente.pesoUnitarioKg * det.cantidad;
            volM3 += (det.dimensionVigente.volumenCm3 * det.cantidad) / 1_000_000;
          }
        }
        return {
          pedido_id: p.id,
          institucion_id: p.institucionId,
          institucion_nombre: p.institucion!.nombre,
          lat: p.institucion!.lat!,
          lng: p.institucion!.lng!,
          peso_kg: Math.max(10, Number(peso.toFixed(2))),
          volumen_m3: Math.max(0.1, Number(volM3.toFixed(4))),
          urgencia: p.nivelUrgencia,
        };
      });

    if (nodos.length < 2 || operativos.length === 0) {
      throw new DomainError('Se requieren al menos 2 pedidos con geolocalización verificada y 1 vehículo operativo.');
    }

    const res = await this.optimizerGateway.runRoutingBenchmark({
      deposito: { lat: deposito.lat, lng: deposito.lng },
      vehiculos: operativos.map((v) => ({
        id: v.id,
        patente: v.patente,
        carga_util_maxima_kg: v.cargaUtilMaximaKg,
        volumen_max_m3: v.capacidadVolumetricaM3,
      })),
      nodos,
      precio_combustible_ars: params.precioCombustibleArs,
      consumo_litros_100km: params.consumoLitros100km,
      viajes_mensuales_estimados: params.viajesMensualesEstimados,
      costo_vps_mensual_ars: params.costoVpsMensualArs,
      usar_osrm: params.usarOsrm,
    });

    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'BENCHMARK_ROI_CVRP',
      recursoAfectado: 'planificacion',
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Benchmark ROI ejecutado sobre ${nodos.length} escuelas de San Juan.`,
    });

    return { deposito, nodos, ...res };
  }
}
