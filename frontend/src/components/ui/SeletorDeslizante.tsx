import { useLayoutEffect, useRef, type HTMLAttributes } from 'react';
import './SeletorDeslizante.css';

type Props = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'nav';
  variante?: 'padrao' | 'linha' | 'estoque' | 'destaque' | 'assinatura' | 'suave';
};

/** Grupo de escolha única. A seleção continua controlada pelos botões filhos. */
export function SeletorDeslizante({ as: Grupo = 'div', variante = 'padrao', ...props }: Props) {
  const grupo = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const el = grupo.current;
    if (!el) return;
    function medir() {
      if (!el) return;
      const ativo = el.querySelector<HTMLElement>(
        ':scope > button:is([aria-pressed="true"],[aria-checked="true"],[aria-selected="true"])',
      );
      if (!ativo?.offsetWidth) {
        el.removeAttribute('data-marcado');
        return;
      }
      // Coordenadas do conteúdo, inclusive em seletores com rolagem horizontal ou quebra de linha.
      el.style.setProperty('--sd-x', ativo.offsetLeft + 'px');
      el.style.setProperty('--sd-y', ativo.offsetTop + 'px');
      el.style.setProperty('--sd-largura', ativo.offsetWidth + 'px');
      el.style.setProperty('--sd-altura', ativo.offsetHeight + 'px');
      el.style.setProperty('--sd-raio', getComputedStyle(ativo).borderRadius);
      el.setAttribute('data-marcado', '');
    }
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(medir);
    observer.observe(el);
    for (const filho of Array.from(el.children)) observer.observe(filho);
    return () => observer.disconnect();
  });
  return (
    <Grupo
      {...props}
      ref={(node) => {
        grupo.current = node;
      }}
      data-deslizante={variante}
    />
  );
}
