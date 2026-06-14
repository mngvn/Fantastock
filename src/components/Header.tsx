import { NavLink } from 'react-router-dom';
import { usingRealData } from '../services/marketData';

export function Header() {
  return (
    <header className="header">
      <div className="header-inner">
        <NavLink to="/" className="brand">
          <span className="mark">📈</span> Fanta<span className="mark">stock</span>
        </NavLink>
        <nav className="nav">
          <NavLink to="/classic">Classic</NavLink>
          <NavLink to="/fantasy">Fantasy Draft</NavLink>
        </nav>
        <span className={`data-pill ${usingRealData ? 'live' : ''}`} title={
          usingRealData
            ? 'Quotes are pulled from a live market-data API.'
            : 'No API key configured — using a built-in simulated market.'
        }>
          {usingRealData ? '● Live data' : '● Simulated'}
        </span>
      </div>
    </header>
  );
}
