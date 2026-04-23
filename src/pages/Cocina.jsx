import { useEffect, useState, useRef, useCallback } from 'react';
import { supabase } from '../supabase';
import './Mesero.css'; 

function Cocina() {
  const [ordenesCocina, setOrdenesCocina] = useState([]);
  const debounceTimer = useRef(null);

  const cargarOrdenes = async () => {
    const { data, error } = await supabase
      .from('ordenes')
      .select(`
        id, mesa, creado_en, cocina_lista,
        platos (
          id,
          orden_detalles (
            id,
            cantidad,
            parent_id,
            nota,
            termino,
            con_comida,
            productos ( nombre, categoria )
          )
        )
      `)
      .eq('estatus', 'activa')
      .eq('cocina_lista', false) 
      .order('creado_en', { ascending: true }); 

    if (!error && data) {
      const ordenesLimpias = data.filter(orden => orden.platos && orden.platos.length > 0);
      setOrdenesCocina(ordenesLimpias);
    }
  };

  // 🔑 Recarga con debounce: espera 1s después del último cambio para que
  // el mesero termine de insertar TODOS los registros (orden → platos → detalles)
  // antes de recargar. Esto soluciona la condición de carrera.
  const recargarConDebounce = useCallback(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      cargarOrdenes();
    }, 1000);
  }, []);

  useEffect(() => {
    cargarOrdenes();
    const canalCocina = supabase
      .channel('cocina-realtime')
      // Escuchamos TODAS las tablas involucradas, no solo 'ordenes'
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ordenes' }, recargarConDebounce)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'ordenes' }, recargarConDebounce)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'platos' }, recargarConDebounce)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orden_detalles' }, recargarConDebounce)
      .subscribe();
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      supabase.removeChannel(canalCocina);
    };
  }, [recargarConDebounce]);

  const finalizarOrden = async (id) => {
    const { error } = await supabase.from('ordenes').update({ cocina_lista: true }).eq('id', id);
    if (!error) setOrdenesCocina(prev => prev.filter(o => o.id !== id));
  };

  const formatearHora = (fechaIso) => new Date(fechaIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="pos-container" style={{ padding: '20px', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flex: 'none' }}>
        <h1 style={{ margin: 0, color: '#f8fafc', fontSize: '32px' }}>🔥 Cocina</h1>
        <div style={{ backgroundColor: '#1e293b', padding: '10px 20px', borderRadius: '10px', border: '1px solid #334155' }}>
          Pendientes: <span style={{ color: '#ef4444', fontSize: '24px', fontWeight: 'bold' }}>{ordenesCocina.length}</span>
        </div>
      </div>

      <div className="contenedor-tickets-cocina">
        {ordenesCocina.map((orden) => {
          
          // 🧠 FILTRO INTELIGENTE: Verificar si la orden tiene ALGO de comida
          const ordenTieneComida = orden.platos.some(plato => 
            plato.orden_detalles.some(d => !d.parent_id && d.productos.categoria !== 'bebida' && d.productos.categoria !== 'postre')
          );

          // Si solo pidieron cocas o Carlotas, saltamos esta orden, la cocina no la ve
          if (!ordenTieneComida) return null;

          return (
            <div key={orden.id} className="ticket-cocina" style={{ display: 'flex', flexDirection: 'column' }}>
              
              <div style={{ padding: '15px 20px', backgroundColor: '#0f172a', borderBottom: '2px solid #334155', display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '28px', fontWeight: 'bold' }}>Mesa {orden.mesa}</span>
                <span style={{ color: '#f59e0b' }}>{formatearHora(orden.creado_en)}</span>
              </div>

              <div style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '15px' }}>
                {orden.platos.map((plato, index) => {
                  
                  // 🔑 Solo platillos principales (sin parent_id) que NO sean bebidas/postres
                  const platillosPrincipales = plato.orden_detalles.filter(d => 
                    !d.parent_id && d.productos.categoria !== 'bebida' && d.productos.categoria !== 'postre'
                  );
                  
                  // Si el plato entero se quedó vacío tras quitar los refrescos, no dibujamos "Plato X"
                  if (platillosPrincipales.length === 0) return null;

                  return (
                    <div key={plato.id} style={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '15px' }}>
                      <h3 style={{ margin: '0 0 10px 0', color: '#94a3b8', fontSize: '14px' }}>🍽️ Plato {index + 1}</h3>
                      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                        {platillosPrincipales.map((detalle) => {
                          // 🔗 Buscar SOLO los guisados que pertenecen a ESTE platillo
                          const susGuisados = plato.orden_detalles.filter(d => d.parent_id === detalle.id);

                          return (
                            <li key={detalle.id} style={{ marginBottom: '12px' }}>
                              <div style={{ fontSize: '22px', fontWeight: 'bold', color: 'white' }}>
                                <span style={{ color: '#ef4444' }}>{detalle.cantidad}x</span> {detalle.productos.nombre}
                              </div>

                              {/* 🍽️ Badge de CON COMIDA */}
                              {detalle.con_comida && (
                                <div style={{ 
                                  display: 'inline-block', marginTop: '4px', padding: '3px 10px', 
                                  backgroundColor: 'rgba(74, 222, 128, 0.15)', color: '#4ade80', 
                                  borderRadius: '6px', fontSize: '13px', fontWeight: 'bold' 
                                }}>
                                  🍽️ CON COMIDA
                                </div>
                              )}

                              {/* 👉 Guisados específicos de ESTE platillo */}
                              {susGuisados.length > 0 && (
                                <div style={{ color: '#f59e0b', fontSize: '16px', marginLeft: '35px', marginTop: '4px' }}>
                                  👉 {susGuisados.map(g => g.productos.nombre.replace('Relleno: ', '')).join(' + ')}
                                </div>
                              )}

                              {/* 🔥 Término (barbacoa) */}
                              {detalle.termino && (
                                <div style={{ color: '#f59e0b', fontSize: '14px', marginLeft: '35px', marginTop: '4px' }}>
                                  🔥 Término: {detalle.termino}
                                </div>
                              )}

                              {/* ✏️ Notas */}
                              {detalle.nota && (
                                <div style={{ color: '#a78bfa', fontSize: '14px', marginLeft: '35px', marginTop: '4px', fontStyle: 'italic' }}>
                                  ✏️ "{detalle.nota}"
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>

              <button onClick={() => finalizarOrden(orden.id)} style={{ margin: '15px', padding: '20px', backgroundColor: '#4caf50', color: 'white', border: 'none', borderRadius: '10px', fontSize: '20px', fontWeight: 'bold', cursor: 'pointer', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }}>
                ✅ ORDEN LISTA
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default Cocina;