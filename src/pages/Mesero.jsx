import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import './Mesero.css';

function Mesero() {
  const [pantalla, setPantalla] = useState('ordenes'); 
  const [ordenesActivas, setOrdenesActivas] = useState([]);
  
  const [menu, setMenu] = useState([]);
  const [turnoActivo, setTurnoActivo] = useState('mañana');
  const [viendoMenu, setViendoMenu] = useState(false);

  // ================= ESTADOS DE LA COMANDA (NUEVA ARQUITECTURA) =================
  const [mesa, setMesa] = useState('');
  const [ordenEditandoId, setOrdenEditandoId] = useState(null); 
  const [enviandoDatos, setEnviandoDatos] = useState(false);

  // 🚀 MAGIA: Ahora el carrito es un arreglo de Platos, no de artículos sueltos.
  const [platosLocales, setPlatosLocales] = useState([{ idLocal: Date.now(), items: [] }]);
  const [platoDestinoId, setPlatoDestinoId] = useState(null); // Para saber a qué plato agregar cuando se abre el menú

  const [modalAbierto, setModalAbierto] = useState(false);
  const [productoActivo, setProductoActivo] = useState(null);
  const [cantidadTemporal, setCantidadTemporal] = useState(1);
  const [guisadosSeleccionados, setGuisadosSeleccionados] = useState([]);
  const [notaPlatillo, setNotaPlatillo] = useState('');
  const [terminoBarbacoa, setTerminoBarbacoa] = useState('');

  // ================= CARGA DE DATOS =================
  useEffect(() => {
    const obtenerMenu = async () => {
      const { data, error } = await supabase.from('productos').select('*');
      if (!error) setMenu(data);
    };
    obtenerMenu();
  }, []);

  useEffect(() => {
    const cargarOrdenesActivas = async () => {
      const { data, error } = await supabase.from('ordenes').select('*').eq('estatus', 'activa').order('creado_en', { ascending: false });
      if (!error) setOrdenesActivas(data);
    };
    if (pantalla === 'ordenes') cargarOrdenesActivas();
  }, [pantalla]);

  const menuDelTurno = menu.filter((item) => item.turno === turnoActivo || item.turno === 'ambos');
  const menuPrincipal = menuDelTurno.filter((item) => item.categoria !== 'guisado');
  const listaGuisados = menuDelTurno.filter((item) => item.categoria === 'guisado' && !item.nombre.includes('c/Queso'));

  const nombrePlatillo = productoActivo?.nombre.toLowerCase() || '';
  const ocupaGuisado = nombrePlatillo.includes('guisado') || nombrePlatillo.includes('comida');
  const esBarbacoa = nombrePlatillo.includes('barbacoa') && !nombrePlatillo.includes('plato');
  // ================= FUNCIONES DE ACCIÓN =================
  const abrirMenuParaPlato = (idPlato) => {
    setPlatoDestinoId(idPlato); // Guardamos a qué plato quiere agregar
    setViendoMenu(true);
  };

  const abrirConfigurador = (producto) => {
    setProductoActivo(producto);
    setCantidadTemporal(1);
    setGuisadosSeleccionados([]);
    setNotaPlatillo('');
    setTerminoBarbacoa('');
    setModalAbierto(true);
  };

  const toggleGuisado = (guisado) => {
    const yaEsta = guisadosSeleccionados.some((g) => g.id === guisado.id);
    if (yaEsta) setGuisadosSeleccionados(guisadosSeleccionados.filter((g) => g.id !== guisado.id));
    else setGuisadosSeleccionados([...guisadosSeleccionados, guisado]);
  };

  const confirmarAlCarrito = () => {
    if (esBarbacoa && terminoBarbacoa === '') return alert("Selecciona el término");
    
    const nuevoItem = {
      idUnico: Date.now(),
      producto: productoActivo,
      cantidad: cantidadTemporal,
      guisados: guisadosSeleccionados,
      nota: notaPlatillo,
      termino: terminoBarbacoa
    };

    // Buscamos el plato correcto y le metemos el platillo
    setPlatosLocales(platosLocales.map(plato => {
      if (plato.idLocal === platoDestinoId) {
        return { ...plato, items: [...plato.items, nuevoItem] };
      }
      return plato;
    }));

    setModalAbierto(false);
    setViendoMenu(false); 
  };

  const crearNuevoPlatoVacio = () => {
    setPlatosLocales([...platosLocales, { idLocal: Date.now(), items: [] }]);
  };

  const eliminarItemDelPlato = (idPlato, idItem) => {
    setPlatosLocales(platosLocales.map(plato => {
      if (plato.idLocal === idPlato) {
        return { ...plato, items: plato.items.filter(item => item.idUnico !== idItem) };
      }
      return plato;
    }));
  };

  const eliminarPlato = (idPlato) => {
    setPlatosLocales(platosLocales.filter(plato => plato.idLocal !== idPlato));
  };

  // ================= LÓGICA DE ÓRDENES ACTIVAS =================
  const abrirOrdenParaEditar = async (orden) => {
    setMesa(orden.mesa);
    setOrdenEditandoId(orden.id);
    setPantalla('comanda');
    
    // El primer bloque es el historial, el segundo es un plato nuevo listo para usar
    setPlatosLocales([
      { idLocal: 'historial', esHistorial: true, totalHistorial: orden.total, items: [] },
      { idLocal: Date.now(), items: [] } 
    ]);
  };

  const iniciarNuevaOrden = () => {
    setOrdenEditandoId(null); 
    setMesa(''); 
    setPlatosLocales([{ idLocal: Date.now(), items: [] }]);
    setPantalla('comanda');
  };

  // ================= ENVIAR / ACTUALIZAR EN BD =================
  const enviarOrdenACocina = async () => {
    if (mesa === '') return;
    setEnviandoDatos(true); 

    try {
      let ordenId = ordenEditandoId;

      if (!ordenId) {
        const { data: ordenCreada, error: errorOrden } = await supabase.from('ordenes').insert([{ mesa: mesa, total: total, cocina_lista: false }]).select().single();
        if (errorOrden) throw errorOrden;
        ordenId = ordenCreada.id;
      } else {
        await supabase.from('ordenes').update({ total: total, cocina_lista: false }).eq('id', ordenId);
      }

      // Recorremos los platos locales para guardarlos
      for (const plato of platosLocales) {
        if (plato.esHistorial || plato.items.length === 0) continue; // Ignoramos el historial y los platos vacíos

        const { data: nuevoPlato, error: errorPlato } = await supabase.from('platos').insert([{ orden_id: ordenId }]).select().single();
        if (errorPlato) throw errorPlato;
        
        for (const item of plato.items) {
          const tieneComida = item.guisados && item.guisados.length > 0;

          // 🔑 Insertar el platillo principal y obtener su ID
          const { data: detallePrincipal, error: errorDetalle } = await supabase
            .from('orden_detalles')
            .insert([{ 
              plato_id: nuevoPlato.id, 
              producto_id: item.producto.id, 
              cantidad: item.cantidad,
              nota: item.nota || '',
              termino: item.termino || '',
              con_comida: tieneComida
            }])
            .select()
            .single();
          if (errorDetalle) throw errorDetalle;

          // 🔗 Insertar guisados vinculados al platillo padre con parent_id
          if (tieneComida) {
            for (const guisado of item.guisados) {
              await supabase.from('orden_detalles').insert([{ 
                plato_id: nuevoPlato.id, 
                producto_id: guisado.id, 
                cantidad: item.cantidad,
                parent_id: detallePrincipal.id
              }]);
            }
          }
        }
      }

      alert(`¡Orden de la ${mesa} enviada a cocina!`);
      // Limpiar estado para evitar datos residuales
      setMesa('');
      setOrdenEditandoId(null);
      setPlatosLocales([{ idLocal: Date.now(), items: [] }]);
      setPantalla('ordenes'); 
      
    } catch (error) {
      alert("Hubo un error al enviar la orden. " + error.message);
    } finally {
      setEnviandoDatos(false); 
    }
  };

  // Calcular totales sumando los items de cada plato + el historial (si hay)
  const total = platosLocales.reduce((sumaGlobal, plato) => {
    if (plato.esHistorial) return sumaGlobal + plato.totalHistorial;
    const sumaDelPlato = plato.items.reduce((sumaItems, item) => sumaItems + (item.producto.precio * item.cantidad), 0);
    return sumaGlobal + sumaDelPlato;
  }, 0);
  
  // Para activar el botón de enviar, necesitamos que al menos un plato (que no sea historial) tenga artículos
  const hayCosasNuevas = platosLocales.some(plato => !plato.esHistorial && plato.items.length > 0);

  const formatearHora = (fechaIso) => {
    return new Date(fechaIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="pos-container" style={{ flexDirection: 'column' }}>
      
      {/* VISTA 1: DASHBOARD */}
      {pantalla === 'ordenes' && (
        <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h1 style={{ margin: 0, color: '#f8fafc' }}>📋 Órdenes Activas</h1>
            <button onClick={iniciarNuevaOrden} style={{ padding: '12px 20px', backgroundColor: '#3b82f6', color: 'white', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '16px' }}>➕ Nueva Orden</button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '15px' }}>
            {ordenesActivas.length === 0 ? (
              <p style={{ color: '#94a3b8', fontStyle: 'italic' }}>No hay órdenes activas en este momento.</p>
            ) : (
              ordenesActivas.map(orden => (
                <div key={orden.id} onClick={() => abrirOrdenParaEditar(orden)} style={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '12px', padding: '15px', display: 'flex', flexDirection: 'column', gap: '10px', cursor: 'pointer', transition: '0.2s' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '18px', color: '#ffb74d' }}>Mesa: {orden.mesa}</strong>
                    <span style={{ color: '#94a3b8', fontSize: '14px' }}>{formatearHora(orden.creado_en)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
                    <span style={{ color: '#4ade80', fontWeight: 'bold', fontSize: '18px' }}>${orden.total}</span>
                    <span style={{ backgroundColor: 'rgba(59,130,246,0.2)', color: '#3b82f6', padding: '4px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold' }}>✏️ Modificar</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* VISTA 2: LA COMANDA */}
      {pantalla === 'comanda' && (
        <div style={{ flex: 1, padding: '20px', maxWidth: '800px', margin: '0 auto', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px', marginBottom: '20px' }}>
            <button onClick={() => setPantalla('ordenes')} style={{ background: 'transparent', color: '#94a3b8', border: '1px solid #475569', borderRadius: '8px', padding: '10px 15px', cursor: 'pointer', fontWeight: 'bold' }}>◀ Volver</button>
            <h2 style={{margin: 0}}>{ordenEditandoId ? `Modificando: ${mesa}` : 'Nueva Orden'}</h2>
          </div>

          {!ordenEditandoId && (
            <div style={{ backgroundColor: '#1e293b', padding: '15px', borderRadius: '12px', marginBottom: '20px', border: '1px solid #334155' }}>
              <input type="text" placeholder="Ingresa Mesa (Ej. 5 o 'Para Llevar')" value={mesa} onChange={(e) => setMesa(e.target.value)} style={{ padding: '15px', fontSize: '18px', width: '100%', boxSizing: 'border-box', backgroundColor: '#0f172a', color: '#4ade80', border: '1px solid #475569', borderRadius: '10px', outline: 'none', fontWeight: 'bold', textAlign: 'center' }} />
            </div>
          )}

          <div style={{ flex: 1, overflowY: 'auto', marginBottom: '15px' }}>
            
            {/* RENDERIZADO DE LOS PLATOS */}
            {platosLocales.map((plato, index) => {
              
              if (plato.esHistorial) {
                return (
                  <div key="historial" style={{ backgroundColor: '#0f172a', border: '1px solid #3b82f6', borderRadius: '10px', padding: '15px', marginBottom: '20px' }}>
                    <span style={{ color: '#94a3b8', fontWeight: 'bold', fontSize: '16px' }}>📋 Platillos ya en cocina: <span style={{color: '#4ade80'}}>${plato.totalHistorial.toFixed(2)}</span></span>
                  </div>
                );
              }

              // Índice real del plato para mostrar (ignorando el historial)
              const numPlatoVisual = platosLocales.some(p => p.esHistorial) ? index : index + 1;

              return (
                <div key={plato.idLocal} style={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '12px', padding: '15px', marginBottom: '20px', boxShadow: '0 4px 6px rgba(0,0,0,0.2)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #334155', paddingBottom: '10px', marginBottom: '15px' }}>
                    <h3 style={{ margin: '0', color: '#f8fafc', fontSize: '18px' }}>🍽️ Plato {numPlatoVisual}</h3>
                    <button onClick={() => eliminarPlato(plato.idLocal)} style={{ background: 'transparent', color: '#ef4444', border: '1px solid #ef4444', borderRadius: '6px', padding: '5px 10px', cursor: 'pointer', fontSize: '14px', fontWeight: 'bold' }}>✖ Quitar Plato</button>
                  </div>
                  
                  {plato.items.length === 0 ? (
                    <p style={{color: '#64748b', fontStyle: 'italic', textAlign: 'center', marginBottom: '15px'}}>Este plato está vacío.</p>
                  ) : (
                    <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 15px 0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {plato.items.map((item) => (
                        <li key={item.idUnico} style={{ display: 'flex', justifyContent: 'space-between', padding: '12px', backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '8px', alignItems: 'center' }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: '15px', fontWeight: 'bold', color: 'white' }}>
                              <span style={{ color: '#3b82f6', marginRight: '8px', backgroundColor: 'rgba(59,130,246,0.2)', padding: '2px 8px', borderRadius: '6px' }}>{item.cantidad}x</span> 
                              {item.producto.nombre}
                            </div>
                            {item.termino && <div style={{ fontSize: '12px', color: '#f59e0b', marginTop: '4px' }}>🔥 {item.termino}</div>}
                            {item.guisados && item.guisados.length > 0 && <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>👉 {item.guisados.map(g => g.nombre.replace('Relleno: ', '')).join(' + ')}</div>}
                            {item.nota && <div style={{ fontSize: '12px', color: '#a78bfa', marginTop: '4px', fontStyle: 'italic' }}>✏️ "{item.nota}"</div>}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={{ color: '#4ade80', fontWeight: 'bold', fontSize: '15px' }}>${(item.producto.precio * item.cantidad).toFixed(2)}</span>
                            <button onClick={() => eliminarItemDelPlato(plato.idLocal, item.idUnico)} style={{ background: 'transparent', color: '#ef4444', border: 'none', cursor: 'pointer', fontSize: '18px' }}>✖</button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* EL BOTÓN MÁGICO: Agrega solo a este plato */}
                  <button onClick={() => abrirMenuParaPlato(plato.idLocal)} style={{ width: '100%', padding: '12px', backgroundColor: 'rgba(59,130,246,0.1)', color: '#3b82f6', border: '1px dashed #3b82f6', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '15px', transition: '0.2s' }}>
                    ➕ Agregar platillo o bebida aquí
                  </button>
                </div>
              );
            })}

            {/* BOTÓN PARA CREAR UNA TARJETA DE PLATO NUEVO */}
            <button onClick={crearNuevoPlatoVacio} style={{ width: '100%', padding: '15px', backgroundColor: 'transparent', color: '#94a3b8', border: '2px dashed #475569', borderRadius: '12px', cursor: 'pointer', fontWeight: 'bold', fontSize: '16px', marginTop: '5px' }}>
              🍽️ Añadir nuevo Plato para agrupar
            </button>
          </div>

          <div style={{ backgroundColor: '#1e293b', padding: '20px', borderRadius: '12px', border: '1px solid #334155', marginTop: 'auto' }}>
            <h3 style={{ display: 'flex', justifyContent: 'space-between', fontSize: '24px', margin: '0 0 15px 0', alignItems: 'center' }}><span style={{color: '#94a3b8'}}>Total:</span> <span style={{color: '#4ade80'}}>${total.toFixed(2)}</span></h3>
            
            <button 
              onClick={enviarOrdenACocina} 
              disabled={!hayCosasNuevas || mesa === '' || enviandoDatos} 
              style={{ 
                width: '100%', padding: '18px', 
                background: (hayCosasNuevas && mesa !== '' && !enviandoDatos) ? (ordenEditandoId ? '#f59e0b' : '#4ade80') : '#475569', 
                color: (hayCosasNuevas && mesa !== '' && !enviandoDatos) ? (ordenEditandoId ? 'white' : '#064e3b') : '#94a3b8', 
                border: 'none', borderRadius: '10px', fontSize: '18px', fontWeight: 'bold', 
                cursor: (hayCosasNuevas && mesa !== '' && !enviandoDatos) ? 'pointer' : 'not-allowed', 
                transition: '0.3s' 
              }}>
              {enviandoDatos ? 'Cargando...' : 
                (mesa === '' ? 'Falta número de mesa' : 
                  (!hayCosasNuevas ? 'Agrega platillos para enviar' : 
                    (ordenEditandoId ? 'Actualizar Orden en Cocina 🔄' : 'Enviar Nueva Orden 🚀')))}
            </button>
          </div>
        </div>
      )}

      {/* ====================================================
          OVERLAYS: MENÚ Y MODAL DE CONFIGURACIÓN
          ==================================================== */}
      {viendoMenu && pantalla === 'comanda' && (
        <div className="pantalla-menu-overlay">
          <div style={{ padding: '20px', backgroundColor: '#1e293b', borderBottom: '1px solid #334155', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button onClick={() => setViendoMenu(false)} style={{ background: 'transparent', color: '#3b82f6', border: 'none', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}>◀ Volver</button>
            <div style={{ display: 'flex', gap: '5px', background: '#0f172a', padding: '5px', borderRadius: '10px' }}>
              <button onClick={() => setTurnoActivo('mañana')} style={{ padding: '8px 15px', background: turnoActivo === 'mañana' ? '#f59e0b' : 'transparent', color: turnoActivo === 'mañana' ? 'black' : 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>🌅 Mañana</button>
              <button onClick={() => setTurnoActivo('noche')} style={{ padding: '8px 15px', background: turnoActivo === 'noche' ? '#6366f1' : 'transparent', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>🌙 Noche</button>
            </div>
          </div>
          <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
            <div className="grid-productos">
              {menuPrincipal.map((producto) => (
                <button key={producto.id} onClick={() => abrirConfigurador(producto)} className="tarjeta-producto">
                  <strong style={{fontSize: '15px', textAlign: 'center', lineHeight: '1.2'}}>{producto.nombre}</strong>
                  <span className="tarjeta-precio">${producto.precio}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {modalAbierto && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ backgroundColor: '#1e293b', padding: '25px', borderRadius: '16px', width: '100%', maxWidth: '450px', maxHeight: '90vh', overflowY: 'auto', border: '1px solid #334155' }}>
            <h2 style={{ margin: '0 0 5px 0', color: '#f8fafc' }}>{productoActivo?.nombre}</h2>
            <p style={{ margin: '0 0 20px 0', fontSize: '18px', color: '#4ade80', fontWeight: 'bold' }}>${productoActivo?.precio}</p>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', backgroundColor: '#0f172a', padding: '15px', borderRadius: '12px' }}>
              <span style={{ fontSize: '18px', fontWeight: 'bold' }}>Cantidad:</span>
              <div style={{display: 'flex', gap: '15px', alignItems: 'center'}}>
                <button onClick={() => setCantidadTemporal(Math.max(1, cantidadTemporal - 1))} style={{ width: '40px', height: '40px', fontSize: '20px', cursor: 'pointer', background: '#334155', color: 'white', border: 'none', borderRadius: '50%' }}>-</button>
                <strong style={{ fontSize: '24px', minWidth: '30px', textAlign: 'center' }}>{cantidadTemporal}</strong>
                <button onClick={() => setCantidadTemporal(cantidadTemporal + 1)} style={{ width: '40px', height: '40px', fontSize: '20px', cursor: 'pointer', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '50%' }}>+</button>
              </div>
            </div>

            {ocupaGuisado && (
              <div style={{ marginBottom: '25px' }}>
                <h3 style={{ margin: '0 0 12px 0', fontSize: '15px', color: '#94a3b8' }}>SELECCIONA GUISADOS:</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {listaGuisados.map((guisado) => {
                    const estaSeleccionado = guisadosSeleccionados.some((g) => g.id === guisado.id);
                    return (<button key={guisado.id} onClick={() => toggleGuisado(guisado)} style={{ padding: '10px 15px', borderRadius: '8px', cursor: 'pointer', border: estaSeleccionado ? '2px solid #3b82f6' : '1px solid #475569', background: estaSeleccionado ? 'rgba(59, 130, 246, 0.2)' : '#334155', color: 'white', fontWeight: estaSeleccionado ? 'bold' : 'normal' }}>{guisado.nombre.replace('Relleno: ', '')}</button>)
                  })}
                </div>
              </div>
            )}

            {esBarbacoa && (
              <div style={{ marginBottom: '25px' }}>
                <h3 style={{ margin: '0 0 12px 0', fontSize: '15px', color: '#94a3b8' }}>TÉRMINO:</h3>
                <div style={{ display: 'flex', gap: '10px' }}>
                  {['Blandos', 'Medios', 'Dorados'].map((term) => (
                    <button key={term} onClick={() => setTerminoBarbacoa(term)} style={{ flex: 1, padding: '12px', borderRadius: '8px', cursor: 'pointer', border: terminoBarbacoa === term ? '2px solid #f59e0b' : '1px solid #475569', background: terminoBarbacoa === term ? 'rgba(245, 158, 11, 0.2)' : '#334155', color: 'white', fontWeight: 'bold' }}>{term}</button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ marginBottom: '25px' }}>
              <input type="text" placeholder="📝 Notas (Ej. Sin cebolla)" value={notaPlatillo} onChange={(e) => setNotaPlatillo(e.target.value)} style={{ width: '100%', padding: '15px', boxSizing: 'border-box', backgroundColor: '#0f172a', color: 'white', border: '1px solid #475569', borderRadius: '8px', outline: 'none' }} />
            </div>

            <div style={{ display: 'flex', gap: '15px' }}>
              <button onClick={() => setModalAbierto(false)} style={{ flex: 1, padding: '15px', background: 'transparent', color: '#94a3b8', border: '1px solid #475569', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>Cancelar</button>
              <button onClick={confirmarAlCarrito} style={{ flex: 2, padding: '15px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '16px', fontWeight: 'bold' }}>Agregar</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default Mesero;