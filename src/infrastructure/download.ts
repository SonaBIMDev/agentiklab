/** Télécharge un fichier produit sur l'appareil, sans aucun envoi réseau. */
export function downloadBlob(name: string, content: Blob): void {
  const url = URL.createObjectURL(content);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export const downloadJson = (name: string, content: unknown) =>
  downloadBlob(name, new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }));
