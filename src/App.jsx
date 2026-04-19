import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import Mesero from './pages/Mesero';
import Cajero from './pages/Cajero';
import Cocina from './pages/Cocina'; // 👈 IMPORTAMOS LA COCINA

function App() {
  return (
    <div style={{ backgroundColor: '#0f172a', minHeight: '100vh' }}>
      <BrowserRouter>
        <nav style={{ padding: '15px 20px', background: '#1e293b', display: 'flex', gap: '20px', borderBottom: '1px solid #334155', flexWrap: 'wrap' }}>
          <strong style={{ color: '#f8fafc', marginRight: '20px' }}>🌮 POS Restaurante</strong>
          
          <Link to="/mesero" style={{ color: '#3b82f6', textDecoration: 'none', fontWeight: 'bold', padding: '5px 10px', backgroundColor: 'rgba(59,130,246,0.1)', borderRadius: '6px' }}>📱 Vista Mesero</Link>
          
          <Link to="/cajero" style={{ color: '#4ade80', textDecoration: 'none', fontWeight: 'bold', padding: '5px 10px', backgroundColor: 'rgba(74,222,128,0.1)', borderRadius: '6px' }}>💰 Vista Cajero</Link>
          
          <Link to="/cocina" style={{ color: '#ef4444', textDecoration: 'none', fontWeight: 'bold', padding: '5px 10px', backgroundColor: 'rgba(239,68,68,0.1)', borderRadius: '6px' }}>🔥 Vista Cocina</Link>
        </nav>

        <Routes>
          <Route path="/mesero" element={<Mesero />} />
          <Route path="/cajero" element={<Cajero />} />
          <Route path="/cocina" element={<Cocina />} /> {/* 👈 LA RUTA */}
          
          <Route path="/" element={<h2 style={{padding: '20px', color: 'white', textAlign: 'center'}}>👆 Selecciona una vista en el menú de arriba</h2>} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;