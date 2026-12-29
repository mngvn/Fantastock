'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { ErrorNote, useAction } from './ui';

const supported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** Turn browser notifications on or off for this device. */
export function PushToggle({ publicKey }: { publicKey: string | null }) {
  const [state, setState] = useState<'checking' | 'unsupported' | 'off' | 'on'>('checking');
  const { busy, error, run } = useAction();

  useEffect(() => {
    const check = async () => {
      if (!supported()) return 'unsupported' as const;
      const worker = await navigator.serviceWorker.getRegistration();
      return (await worker?.pushManager.getSubscription()) ? ('on' as const) : ('off' as const);
    };
    void check().then(setState, () => setState('unsupported'));
  }, []);

  const turnOn = async () => {
    if ((await Notification.requestPermission()) !== 'granted')
      throw new Error(
        'Notifications are blocked. Allow them for this site in your browser settings.',
      );
    await navigator.serviceWorker.register('/sw.js');
    const worker = await navigator.serviceWorker.ready;
    const subscription = await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: publicKey!,
    });
    await api('push', 'POST', subscription.toJSON());
    setState('on');
  };
  const turnOff = async () => {
    const worker = await navigator.serviceWorker.getRegistration();
    const subscription = await worker?.pushManager.getSubscription();
    if (subscription) {
      await api('push', 'DELETE', { endpoint: subscription.endpoint });
      await subscription.unsubscribe();
    }
    setState('off');
  };

  return (
    <section className="space-y-3">
      <h2 className="text-3xl">Notifications on this device</h2>
      {!publicKey ? (
        <p className="text-dim">
          Not set up on this server. Everything still arrives in your inbox here.
        </p>
      ) : state === 'unsupported' ? (
        <p className="text-dim">
          This browser cannot show them. On an iPhone, add Fantastock to your Home Screen first and
          open it from there.
        </p>
      ) : (
        <>
          <p className="text-dim">
            Hear when it is your turn to draft, when someone offers a trade, and how your week went.
          </p>
          <button
            type="button"
            className="btn"
            disabled={busy || state === 'checking'}
            onClick={() => void run(state === 'on' ? turnOff : turnOn)}
          >
            {state === 'on' ? 'Turn off' : 'Turn on'}
          </button>
        </>
      )}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
