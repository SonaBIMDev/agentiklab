/**
 * Safari sur iPhone et iPad ignore `user-scalable=no` : son geste de pincement est annulé ici. Ailleurs, la balise
 * viewport et `touch-action` suffisent. Le zoom au clavier ou à la molette d'un ordinateur reste disponible.
 */
export function preventPinchZoom(target: Document = document): void {
  for (const type of ['gesturestart', 'gesturechange']) {
    target.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  }
}
