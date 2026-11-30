import { useCallback, useState } from 'react';

/** Largeur d'un élément, suivie au redimensionnement. */
export function useWidth(): [(node: HTMLElement | null) => void | (() => void), number] {
  const [width, setWidth] = useState(0);
  const ref = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    setWidth(node.clientWidth);
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}
