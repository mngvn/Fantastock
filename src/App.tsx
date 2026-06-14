import { Navigate, Route, Routes } from 'react-router-dom';
import { Header } from './components/Header';
import { Home } from './pages/Home';
import { ClassicMode } from './modes/classic/ClassicMode';
import { FantasyMode } from './modes/fantasy/FantasyMode';

export default function App() {
  return (
    <div className="app">
      <Header />
      <main className="container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/classic" element={<ClassicMode />} />
          <Route path="/fantasy" element={<FantasyMode />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="footer">
        <span>Fantastock · a stock trading game · for entertainment only, not investment advice</span>
      </footer>
    </div>
  );
}
