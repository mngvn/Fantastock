import { useNavigate } from 'react-router-dom';
import { usingRealData } from '../services/marketData';

export function Home() {
  const navigate = useNavigate();
  return (
    <div>
      <div className="hero">
        <h1>
          Play the market. <span className="pos">No real money.</span>
        </h1>
        <p>
          Fantastock turns investing into a game. Trade on your own, or draft a portfolio against
          your friends fantasy-football style — then check back to see who comes out on top.
        </p>
      </div>

      <div className="mode-cards">
        <div className="panel mode-card" onClick={() => navigate('/classic')}>
          <span className="emoji">💼</span>
          <h2>Classic Trading</h2>
          <p className="muted">
            Start with a cash balance, buy and sell from a universe of real companies, and watch
            your portfolio rise and fall. Come back anytime to track your performance.
          </p>
          <span className="cta">Start trading →</span>
        </div>

        <div className="panel mode-card" onClick={() => navigate('/fantasy')}>
          <span className="emoji">🏈</span>
          <h2>Fantasy Draft</h2>
          <p className="muted">
            Gather 2–8 players and snake-draft stocks into your rosters. Once the draft is done,
            standings update live as the market moves. Highest portfolio gain wins the league.
          </p>
          <span className="cta">Start a draft →</span>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 18 }}>
        <div className="spread">
          <div>
            <h3>How prices work</h3>
            <p className="muted" style={{ margin: 0 }}>
              {usingRealData
                ? 'Quotes are pulled live from a real market-data API.'
                : 'No API key is configured, so Fantastock is running on a built-in simulated market — prices still drift over time, so checking back later shows movement. Add a Finnhub key in a .env file to switch to live data.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
