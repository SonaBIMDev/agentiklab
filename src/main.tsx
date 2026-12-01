import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { installAppearance } from './infrastructure/appearance';
import { seedDatabase } from './infrastructure/db';
import { preventPinchZoom } from './infrastructure/noZoom';
import './styles/app.css';
import './styles/print.css';

installAppearance();
preventPinchZoom();
const root = createRoot(document.getElementById('root')!);

seedDatabase()
  .then(() => {
    // Demande de stockage persistant : sans garantie contre l'effacement par le navigateur.
    void navigator.storage?.persist?.();
    root.render(
      <StrictMode>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </StrictMode>,
    );
  })
  .catch((error: unknown) => {
    console.error(error);
    root.render(
      <main className="fatal" role="alert">
        <h1>Stockage local indisponible</h1>
        <p>
          ARGENTIKLAB ne peut pas ouvrir sa base sur cet appareil (navigation privée, stockage bloqué ou plein).
          N'engagez pas de développement avec l'application : utilisez votre fiche et un chronomètre.
        </p>
      </main>,
    );
  });
