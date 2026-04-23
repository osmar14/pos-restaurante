import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import './Mesero.css'; 

function Cajero() {
  const [ordenesActivas, setOrdenesActivas] = useState([]);
  const [ordenSeleccionada, setOrdenSeleccionada] = useState(null);
  const [detallesOrden, setDetallesOrden] = useState([]);
  const [procesando, setProcesando] = useState(false);

  const cargarOrdenes = async () => {
    const { data, error } = await supabase.from('ordenes').select('*').eq('estatus', 'activa').order('creado_en', { ascending: true });
    if (!error) setOrdenesActivas(data);
  };

  useEffect(() => {
    cargarOrdenes();
    const canalOrdenes = supabase
      .channel('cambios-en-caja')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ordenes' }, () => {
        cargarOrdenes();
      })
      .subscribe();
    return () => supabase.removeChannel(canalOrdenes);
  }, []);

  const verDetalle = async (orden) => {
    setOrdenSeleccionada(orden);
    setDetallesOrden([]); 
    // Consultamos a través de platos para obtener solo los detalles de esta orden
    const { data, error } = await supabase
      .from('platos')
      .select(`
        id, orden_id,
        orden_detalles (
          id, cantidad, parent_id, nota, termino, con_comida,
          productos ( nombre, precio, categoria )
        )
      `)
      .eq('orden_id', orden.id);
    if (!error && data) {
      // Aplanar los detalles de todos los platos en un solo arreglo
      const todosDetalles = data.flatMap(plato => plato.orden_detalles || []);
      setDetallesOrden(todosDetalles);
    }
  };

  const cobrarOrden = async () => {
    if (!ordenSeleccionada) return;
    const confirmar = window.confirm(`¿Confirmas el cobro de $${ordenSeleccionada.total} de la Mesa ${ordenSeleccionada.mesa}?`);
    if (!confirmar) return;
    setProcesando(true);
    try {
      const { error } = await supabase.from('ordenes').update({ estatus: 'pagada' }).eq('id', ordenSeleccionada.id);
      if (error) throw error;
      alert("¡Cuenta pagada con éxito!");
      setOrdenSeleccionada(null); 
    } catch (error) {
      alert("Hubo un error al procesar el pago.");
    } finally {
      setProcesando(false);
    }
  };

  const formatearHora = (fechaIso) => new Date(fechaIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // 🔑 Filtrar solo platillos principales (sin parent_id)
  const platillosPrincipales = detallesOrden.filter(d => !d.parent_id);

  return (
    <div className="pos-container cajero-layout">
      
      {/* LADO IZQUIERDO: LISTA */}
      <div className="cajero-lista">
        <h1 style={{ color: '#f8fafc', marginTop: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>💰 Caja y Cobro</h1>
        <p style={{ color: '#94a3b8', marginBottom: '20px' }}>Selecciona una mesa para cobrar.</p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '15px', overflowY: 'auto', paddingRight: '10px' }}>
          {ordenesActivas.length === 0 ? (
            <p style={{ color: '#64748b', fontStyle: 'italic', gridColumn: '1 / -1' }}>No hay cuentas pendientes.</p>
          ) : (
            ordenesActivas.map((orden) => (
              <button key={orden.id} onClick={() => verDetalle(orden)}
                style={{
                  backgroundColor: ordenSeleccionada?.id === orden.id ? '#1e3a8a' : '#1e293b',
                  border: ordenSeleccionada?.id === orden.id ? '2px solid #3b82f6' : '1px solid #334155',
                  borderRadius: '12px', padding: '20px', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '10px', textAlign: 'left', transition: '0.2s', boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
                }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                  <strong style={{ fontSize: '20px', color: 'white' }}>Mesa {orden.mesa}</strong>
                  <span style={{ color: '#94a3b8', fontSize: '13px' }}>{formatearHora(orden.creado_en)}</span>
                </div>
                <div style={{ fontSize: '24px', color: '#4ade80', fontWeight: 'bold' }}>${orden.total}</div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* LADO DERECHO: TICKET */}
      <div className="cajero-ticket">
        {!ordenSeleccionada ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#64748b' }}>
            <span style={{ fontSize: '60px', marginBottom: '10px' }}>🧾</span>
            <p style={{ fontSize: '18px' }}>Selecciona una orden</p>
          </div>
        ) : (
          <>
            <h2 style={{ color: 'white', marginTop: 0, borderBottom: '1px solid #334155', paddingBottom: '15px' }}>Cobrar Mesa: {ordenSeleccionada.mesa}</h2>
            <div style={{ flex: 1, overflowY: 'auto', marginBottom: '20px', backgroundColor: '#1e293b', padding: '15px', borderRadius: '10px' }}>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {platillosPrincipales.length === 0 ? <p style={{ color: '#94a3b8' }}>Cargando...</p> : (
                  platillosPrincipales.map((detalle) => {
                    // 🔗 Buscar guisados que pertenecen a ESTE platillo
                    const susGuisados = detallesOrden.filter(d => d.parent_id === detalle.id);

                    return (
                      <li key={detalle.id} style={{ padding: '12px 0', borderBottom: '1px dashed #334155', color: '#e2e8f0' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>
                            <strong style={{ color: '#3b82f6', marginRight: '8px' }}>{detalle.cantidad}x</strong> 
                            {detalle.productos.nombre}
                          </span>
                          <span>${(detalle.productos.precio * detalle.cantidad).toFixed(2)}</span>
                        </div>

                        {/* 🍽️ Badge CON COMIDA */}
                        {detalle.con_comida && (
                          <div style={{ 
                            display: 'inline-block', marginTop: '4px', padding: '2px 8px', 
                            backgroundColor: 'rgba(74, 222, 128, 0.15)', color: '#4ade80', 
                            borderRadius: '6px', fontSize: '12px', fontWeight: 'bold' 
                          }}>
                            🍽️ Con comida
                          </div>
                        )}

                        {/* 👉 Guisados de este platillo */}
                        {susGuisados.length > 0 && (
                          <div style={{ color: '#f59e0b', fontSize: '13px', marginTop: '4px', marginLeft: '10px' }}>
                            👉 {susGuisados.map(g => g.productos.nombre.replace('Relleno: ', '')).join(' + ')}
                          </div>
                        )}

                        {/* 🔥 Término */}
                        {detalle.termino && (
                          <div style={{ color: '#f59e0b', fontSize: '12px', marginTop: '2px', marginLeft: '10px' }}>
                            🔥 {detalle.termino}
                          </div>
                        )}

                        {/* ✏️ Nota */}
                        {detalle.nota && (
                          <div style={{ color: '#a78bfa', fontSize: '12px', marginTop: '2px', marginLeft: '10px', fontStyle: 'italic' }}>
                            ✏️ "{detalle.nota}"
                          </div>
                        )}
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
            <div style={{ backgroundColor: '#1e293b', padding: '20px', borderRadius: '12px', border: '1px solid #334155' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '28px', fontWeight: 'bold', marginBottom: '20px' }}>
                <span style={{color: 'white'}}>Total:</span> <span style={{color: '#4ade80'}}>${ordenSeleccionada.total}</span>
              </div>
              <button onClick={cobrarOrden} disabled={procesando} style={{ width: '100%', padding: '20px', backgroundColor: '#4ade80', color: '#064e3b', border: 'none', borderRadius: '12px', fontSize: '20px', fontWeight: 'bold', cursor: procesando ? 'not-allowed' : 'pointer' }}>
                {procesando ? 'Procesando...' : '💰 Procesar Pago'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default Cajero;