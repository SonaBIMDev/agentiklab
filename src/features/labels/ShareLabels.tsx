import { useEffect, useState } from 'react';
import type { LabelContent, LabelLayout } from '../../domain/label';
import { downloadBlob } from '../../infrastructure/download';

interface Props {
  pages: (LabelContent | null)[][];
  layout: LabelLayout;
  /** Nom du fichier sans extension. */
  name: string;
  subject: string;
}

const MESSAGE = 'Étiquette(s) ARGENTIKLAB en pièce jointe. Imprimer en A4 à l’échelle 100 % (taille réelle).';

const canShare = (file: File) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

/**
 * Envoi par le partage du système (Mail, Gmail…) ou téléchargement. Le PDF est préparé à l'avance : un
 * téléphone n'ouvre le partage que dans l'instant qui suit l'appui.
 */
export function ShareLabels({ pages, layout, name, subject }: Props) {
  const key = JSON.stringify({ pages, layout, name, subject });
  const [ready, setReady] = useState<{ key: string; file: File } | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const input = JSON.parse(key) as Props;
    setMessage(null);
    setFailed(false);
    if (!input.pages.length) return;
    (async () => {
      const { buildLabelPdf, loadLogoPng } = await import('../../infrastructure/labelPdf');
      const bytes = await buildLabelPdf(input.pages, input.layout, input.subject, await loadLogoPng());
      const file = new File([bytes as BlobPart], `${input.name}.pdf`, { type: 'application/pdf' });
      if (current) setReady({ key, file });
    })().catch((e: unknown) => {
      console.error(e);
      if (current) setFailed(true);
    });
    return () => { current = false; };
  }, [key]);

  if (!pages.length) return null;
  if (failed) return <p className="notice danger" role="alert">PDF impossible à préparer. Recharger l'application.</p>;
  const file = ready?.key === key ? ready.file : null;
  if (!file) return <p className="muted" role="status">Préparation du PDF…</p>;
  const shareable = canShare(file);

  const share = () => {
    setMessage(null);
    navigator.share({ files: [file], title: subject, text: MESSAGE }).catch((e: unknown) => {
      // Partage refermé par l'utilisateur : rien à signaler.
      if (e instanceof DOMException && e.name === 'AbortError') return;
      console.error(e);
      setMessage('Partage impossible : télécharger le PDF puis le joindre à un e-mail.');
    });
  };

  return (
    <div className="stack">
      {shareable && <button type="button" className="btn primary" onClick={share}>Envoyer par mail (PDF)</button>}
      <button type="button" className="btn" onClick={() => {
        downloadBlob(file.name, file);
        setMessage(`Fichier créé : ${file.name}`);
      }}>
        Télécharger le PDF
      </button>
      {!shareable && (
        <>
          <a className="btn" href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(MESSAGE)}`}>
            Ouvrir un e-mail
          </a>
          <p className="muted">
            Ce navigateur ne sait pas joindre le fichier lui-même : télécharger le PDF, puis l'ajouter à l'e-mail.
          </p>
        </>
      )}
      {shareable && <p className="muted">Choisir Mail (ou Gmail) dans la fenêtre de partage et saisir votre adresse.</p>}
      {message && <p className="notice" role="status">{message}</p>}
    </div>
  );
}
