import { useRegisterSW } from 'virtual:pwa-register/react';

/** La mise à jour n'est appliquée que sur action explicite, et jamais proposée pendant une séance. */
export function UpdateBanner({ blocked }: { blocked: boolean }) {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh || blocked) return null;
  return (
    <div className="notice" role="status">
      <p>Une nouvelle version est disponible.</p>
      <div className="row">
        <button className="btn" onClick={() => void updateServiceWorker(true)}>Mettre à jour</button>
        <button className="btn ghost" onClick={() => setNeedRefresh(false)}>Plus tard</button>
      </div>
    </div>
  );
}
