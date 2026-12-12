import { useLayoutEffect, useRef, useState, type PointerEvent, type KeyboardEvent, type MouseEvent } from 'react';

type Ponto = { x: number; y: number };
type Gesto = {
  id: number;
  inicio: Ponto;
  origem: Ponto;
  anterior: Ponto | null;
  arrastando: boolean;
};

function ler(chave: string): Ponto | null {
  try {
    const salvo = JSON.parse(sessionStorage.getItem(chave) ?? 'null');
    if (Number.isFinite(salvo?.x) && Number.isFinite(salvo?.y)) return salvo;
  } catch {
    /* O navegador pode bloquear o armazenamento. */
  }
  return null;
}

function limites(el: HTMLElement) {
  const tela = window.visualViewport;
  const estilo = getComputedStyle(el);
  const margem = (lado: string) => Math.max(10, parseFloat(estilo.getPropertyValue('--ia-' + lado)) || 0);
  const esquerda = (tela?.offsetLeft ?? 0) + margem('esquerda');
  const topo = (tela?.offsetTop ?? 0) + margem('topo');
  const largura = (tela?.width ?? document.documentElement.clientWidth) - margem('esquerda') - margem('direita');
  const altura = (tela?.height ?? window.innerHeight) - margem('topo') - margem('base');
  return { esquerda, topo, dx: Math.max(1, largura - el.offsetWidth), dy: Math.max(1, altura - el.offsetHeight) };
}

const limitar = (n: number) => Math.max(0, Math.min(1, n));

// Frações da área disponível mantêm o atalho na tela ao mudar orientação ou abrir o teclado.
function posicionar(el: HTMLElement, ponto: Ponto | null, area = limites(el)) {
  if (!ponto) {
    el.removeAttribute('data-movido');
    el.style.removeProperty('left');
    el.style.removeProperty('top');
    return;
  }
  el.dataset.movido = 'true';
  el.style.left = area.esquerda + limitar(ponto.x) * area.dx + 'px';
  el.style.top = area.topo + limitar(ponto.y) * area.dy + 'px';
}

export function useAtalhoMovel(chave: string, abrir: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const gesto = useRef<Gesto | null>(null);
  const atual = useRef<Ponto | null>(null);
  const ignorarClique = useRef(false);
  const [movendo, setMovendo] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current!;
    atual.current = ler(chave);
    const ajustar = () => posicionar(el, atual.current);
    ajustar();
    const tela = window.visualViewport;
    const observer = new ResizeObserver(ajustar);
    observer.observe(el);
    window.addEventListener('resize', ajustar);
    tela?.addEventListener('resize', ajustar);
    tela?.addEventListener('scroll', ajustar);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', ajustar);
      tela?.removeEventListener('resize', ajustar);
      tela?.removeEventListener('scroll', ajustar);
    };
  }, [chave]);

  function salvar() {
    try {
      if (atual.current) sessionStorage.setItem(chave, JSON.stringify(atual.current));
      else sessionStorage.removeItem(chave);
    } catch {
      /* Manter a posição em memória. */
    }
  }
  function mover(x: number, y: number) {
    const el = ref.current!;
    const area = limites(el);
    atual.current = { x: limitar((x - area.esquerda) / area.dx), y: limitar((y - area.topo) / area.dy) };
    posicionar(el, atual.current, area);
  }
  function iniciar(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0 || gesto.current) return;
    const { left, top } = e.currentTarget.getBoundingClientRect();
    ignorarClique.current = false;
    gesto.current = {
      id: e.pointerId,
      inicio: { x: e.clientX, y: e.clientY },
      origem: { x: left, y: top },
      anterior: atual.current,
      arrastando: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function arrastar(e: PointerEvent<HTMLButtonElement>) {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.inicio.x,
      dy = e.clientY - g.inicio.y;
    if (!g.arrastando) {
      if (Math.hypot(dx, dy) < 7) return;
      g.arrastando = true;
      ignorarClique.current = true;
      setMovendo(true);
    }
    mover(g.origem.x + dx, g.origem.y + dy);
  }
  function finalizar(e: PointerEvent<HTMLButtonElement>) {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    gesto.current = null;
    // Depois de um arraste, alguns navegadores suprimem o próximo clique de toque.
    // Consumir o toque no próprio atalho evita abrir duas vezes ou tocar no conteúdo atrás.
    if (!g.arrastando) {
      if (e.type === 'pointerup' && e.pointerType === 'touch') {
        ignorarClique.current = true;
        abrir();
      }
      return;
    }
    setMovendo(false);
    if (e.type === 'pointerup') salvar();
    else {
      atual.current = g.anterior;
      posicionar(ref.current!, g.anterior);
    }
  }
  function teclado(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey || gesto.current) return;
    const passo = e.shiftKey ? 64 : 16;
    const { left, top } = e.currentTarget.getBoundingClientRect();
    switch (e.key) {
      case 'ArrowLeft':
        mover(left - passo, top);
        break;
      case 'ArrowRight':
        mover(left + passo, top);
        break;
      case 'ArrowUp':
        mover(left, top - passo);
        break;
      case 'ArrowDown':
        mover(left, top + passo);
        break;
      case 'Home':
        atual.current = null;
        posicionar(ref.current!, null);
        break;
      default:
        return;
    }
    e.preventDefault();
    salvar();
  }
  function clicar(e: MouseEvent<HTMLButtonElement>) {
    if (!ignorarClique.current || e.detail === 0) abrir();
    ignorarClique.current = false;
  }
  return {
    ref,
    botao: {
      onPointerDown: iniciar,
      onPointerMove: arrastar,
      onPointerUp: finalizar,
      onPointerCancel: finalizar,
      onLostPointerCapture: finalizar,
      onTouchEnd: (e: React.TouchEvent<HTMLButtonElement>) => {
        if (e.cancelable) e.preventDefault();
      },
      onClick: clicar,
      onKeyDown: teclado,
      onContextMenu: (e: MouseEvent<HTMLButtonElement>) => e.preventDefault(),
      'data-arrastando': movendo,
    },
  };
}
