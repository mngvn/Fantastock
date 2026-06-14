import { useMemo, useState } from 'react';
import { Modal } from '../../components/Modal';
import { STOCK_BY_SYMBOL } from '../../data/stocks';
import { formatMoney } from '../../utils/format';

interface TradeDialogProps {
  symbol: string;
  side: 'buy' | 'sell';
  price: number;
  cash: number;
  ownedShares: number;
  onConfirm: (shares: number) => string | null; // returns error message or null
  onClose: () => void;
}

export function TradeDialog({
  symbol,
  side,
  price,
  cash,
  ownedShares,
  onConfirm,
  onClose,
}: TradeDialogProps) {
  const stock = STOCK_BY_SYMBOL[symbol];
  const maxAffordable = Math.floor(cash / price);
  const max = side === 'buy' ? maxAffordable : ownedShares;
  const [qty, setQty] = useState('1');
  const [error, setError] = useState<string | null>(null);

  const shares = Number(qty);
  const total = useMemo(() => (Number.isFinite(shares) ? shares * price : 0), [shares, price]);

  const submit = () => {
    const err = onConfirm(shares);
    if (err) setError(err);
    else onClose();
  };

  return (
    <Modal title={`${side === 'buy' ? 'Buy' : 'Sell'} ${symbol}`} onClose={onClose}>
      <p className="muted" style={{ marginTop: 0 }}>
        {stock?.name} · {formatMoney(price)} / share
      </p>

      <div className="qty-row">
        <button
          className="btn-sm"
          onClick={() => setQty(String(Math.max(0, (Number(qty) || 0) - 1)))}
        >
          −
        </button>
        <input
          type="number"
          min={0}
          step={1}
          value={qty}
          onChange={(e) => {
            setQty(e.target.value);
            setError(null);
          }}
          autoFocus
        />
        <button className="btn-sm" onClick={() => setQty(String((Number(qty) || 0) + 1))}>
          +
        </button>
        <button className="btn-sm btn-ghost" onClick={() => setQty(String(max))} disabled={max <= 0}>
          Max
        </button>
      </div>

      <div className="trade-summary">
        <span className="muted">{side === 'buy' ? 'Cash available' : 'Shares owned'}</span>
        <span>{side === 'buy' ? formatMoney(cash) : `${ownedShares} sh`}</span>
      </div>
      <div className="trade-summary">
        <span className="muted">Shares</span>
        <span>{Number.isFinite(shares) ? shares : 0}</span>
      </div>
      <div className="trade-summary">
        <span>{side === 'buy' ? 'Total cost' : 'Total proceeds'}</span>
        <span>{formatMoney(total || 0)}</span>
      </div>

      {error && (
        <p className="error" style={{ marginBottom: 0 }}>
          {error}
        </p>
      )}

      <div className="row" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
        <button className="btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          className={side === 'buy' ? 'btn-buy' : 'btn-sell'}
          onClick={submit}
          disabled={!Number.isFinite(shares) || shares <= 0}
        >
          {side === 'buy' ? 'Buy' : 'Sell'} {Number.isFinite(shares) && shares > 0 ? shares : ''}{' '}
          {symbol}
        </button>
      </div>
    </Modal>
  );
}
