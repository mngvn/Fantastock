import type { FantasyGame } from '../../types';
import { useLocalStorage } from '../../services/storage';
import { draftStock, newFantasyGame, undoLastPick } from './fantasyLogic';
import { FantasySetup } from './FantasySetup';
import { FantasyDraft } from './FantasyDraft';
import { FantasyStandings } from './FantasyStandings';

export function FantasyMode() {
  const [game, setGame, clearGame] = useLocalStorage<FantasyGame | null>(
    'fantastock.fantasy',
    null,
  );

  if (!game) {
    return (
      <FantasySetup onStart={(names, rosterSize) => setGame(newFantasyGame(names, rosterSize))} />
    );
  }

  if (game.status === 'drafting') {
    return (
      <FantasyDraft
        game={game}
        onDraft={(symbol, price) => setGame((g) => (g ? draftStock(g, symbol, price) : g))}
        onUndo={() => setGame((g) => (g ? undoLastPick(g) : g))}
        onReset={clearGame}
      />
    );
  }

  return <FantasyStandings game={game} onReset={clearGame} />;
}
