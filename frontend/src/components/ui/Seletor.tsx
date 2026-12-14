import {
  Children,
  forwardRef,
  isValidElement,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarBlank,
  CaretLeft,
  CaretRight,
  CaretUpDown,
  Check,
  MagnifyingGlass,
  X,
} from '@phosphor-icons/react';
import './Seletor.css';

type Opcao = { valor: string; nome: string; desativada?: boolean; cor?: string; foto?: string };
const meses =
  'Janeiro Fevereiro Março Abril Maio Junho Julho Agosto Setembro Outubro Novembro Dezembro'.split(' ');
const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
type PainelProps = {
  titulo: string;
  alvo: HTMLElement;
  valor: string;
  opcoes: Opcao[];
  mes?: boolean;
  busca?: boolean;
  fechar: () => void;
  escolher: (v: string) => void;
};

export function PainelSeletor({
  titulo,
  alvo,
  valor,
  opcoes,
  mes,
  busca,
  fechar,
  escolher,
}: PainelProps) {
  const janela = useRef<HTMLDialogElement>(null);
  const [texto, buscar] = useState('');
  const [ano, mudarAno] = useState(() => Number(valor.slice(0, 4)));
  const pesquisavel = !mes && (busca ?? opcoes.length > 7);
  const termo = normalizar(texto);
  const itens: Opcao[] = mes
    ? meses.map((nome, i) => ({
        valor: String(ano).padStart(4, '0') + '-' + String(i + 1).padStart(2, '0'),
        nome,
      }))
    : termo
      ? opcoes.filter((o) => normalizar(o.nome).includes(termo))
      : opcoes;

  useLayoutEffect(() => {
    const el = janela.current!;
    const pequeno = matchMedia('(max-width:680px)');
    const ancora = alvo.closest('[data-ancora-mes]') ?? alvo;
    function posicionar() {
      const vv = window.visualViewport;
      const altura = vv?.height ?? innerHeight,
        topo = vv?.offsetTop ?? 0;
      if (pequeno.matches) {
        el.style.width = '';
        el.style.top = '';
        el.style.left = '';
        el.style.bottom = Math.max(0, innerHeight - altura - topo) + 'px';
        el.style.maxHeight = altura * 0.88 + 'px';
        return;
      }
      el.style.bottom = 'auto';
      const r = ancora.getBoundingClientRect();
      const baixo = altura + topo - r.bottom - 18,
        cima = r.top - topo - 18;
      const acima = baixo < Math.min(el.scrollHeight, 380) && cima > baixo;
      el.style.width =
        Math.min(innerWidth - 24, Math.max(mes ? 320 : 280, Math.min(r.width, 520))) + 'px';
      el.style.maxHeight = Math.min(altura - 20, Math.max(150, acima ? cima : baixo)) + 'px';
      el.style.left = Math.max(12, Math.min(innerWidth - el.offsetWidth - 12, r.left)) + 'px';
      el.style.top =
        Math.max(
          topo + 10,
          Math.min(
            topo + altura - el.offsetHeight - 10,
            acima ? r.top - el.offsetHeight - 8 : r.bottom + 8,
          ),
        ) + 'px';
    }
    el.showModal();
    posicionar();
    const foco =
      (!pequeno.matches && el.querySelector('input')) ||
      el.querySelector<HTMLButtonElement>('[aria-checked=true]:enabled') ||
      el.querySelector<HTMLButtonElement>('[role=menuitemradio]:enabled');
    foco?.focus({ preventScroll: true });
    foco?.scrollIntoView({ block: 'nearest' });
    const obs = new ResizeObserver(posicionar);
    obs.observe(el);
    obs.observe(ancora);
    window.addEventListener('resize', posicionar);
    window.visualViewport?.addEventListener('resize', posicionar);
    window.visualViewport?.addEventListener('scroll', posicionar);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', posicionar);
      window.visualViewport?.removeEventListener('resize', posicionar);
      window.visualViewport?.removeEventListener('scroll', posicionar);
      el.close();
      if (alvo.isConnected && !document.activeElement?.closest('dialog[open]'))
        alvo.focus({ preventScroll: true });
    };
  }, [alvo, mes]);

  function teclas(e: KeyboardEvent<HTMLDialogElement>) {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      fechar();
      return;
    }
    const lista = [
      ...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]:enabled'),
    ];
    if (!lista.length) return;
    const i = lista.indexOf(e.target as HTMLButtonElement);
    if (i < 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        lista[0].focus();
      }
      return;
    }
    const col = mes ? Math.round(lista[0].parentElement!.clientWidth / lista[0].offsetWidth) : 1;
    const delta = (
      { ArrowDown: col, ArrowUp: -col, ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>
    )[e.key];
    if (delta || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      lista[
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? lista.length - 1
            : (i + delta + lista.length) % lista.length
      ].focus();
    }
  }
  return createPortal(
    <dialog
      ref={janela}
      aria-label={titulo}
      className="vs-painel"
      onKeyDown={teclas}
      onCancel={(e) => {
        e.preventDefault();
        fechar();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          fechar();
      }}
    >
      <div className="vs-topo">
        <strong>{titulo}</strong>
        <button type="button" aria-label="Fechar" onClick={fechar}>
          <X />
        </button>
      </div>
      {mes && (
        <div className="vs-ano">
          <button
            type="button"
            aria-label="Ano anterior"
            disabled={ano <= 1}
            onClick={() => mudarAno(ano - 1)}
          >
            <CaretLeft />
          </button>
          <strong aria-live="polite">{ano}</strong>
          <button
            type="button"
            aria-label="Próximo ano"
            disabled={ano >= 9999}
            onClick={() => mudarAno(ano + 1)}
          >
            <CaretRight />
          </button>
        </div>
      )}
      {pesquisavel && (
        <label className="vs-busca">
          <MagnifyingGlass />
          <input
            type="search"
            placeholder="Buscar"
            aria-label={'Buscar em ' + titulo}
            autoComplete="off"
            value={texto}
            onChange={(e) => buscar(e.target.value)}
          />
        </label>
      )}
      <div role="menu" aria-label={titulo} className={mes ? 'vs-meses' : 'vs-lista'}>
        {itens.map((o) => (
          <button
            type="button"
            key={o.valor}
            role="menuitemradio"
            disabled={o.desativada}
            aria-checked={o.valor === valor}
            aria-label={mes ? o.nome + ' de ' + ano : o.nome}
            onClick={() => {
              fechar();
              escolher(o.valor);
            }}
          >
            {o.foto && <img src={o.foto} alt="" />}
            {o.cor && <i style={{ backgroundColor: o.cor }} />}
            <span>{mes ? o.nome.slice(0, 3) : o.nome}</span>
            {o.valor === valor && <Check weight="bold" size={18} />}
          </button>
        ))}
      </div>
      {!itens.length && (
        <p role="status">
          {termo ? 'Nenhuma opção encontrada. Tente outro termo.' : 'Sem opções disponíveis.'}
        </p>
      )}
    </dialog>,
    document.body,
  );
}

export function SeletorMes({ valor, alterar }: { valor: string; alterar: (mes: string) => void }) {
  const [alvo, abrir] = useState<HTMLElement | null>(null);
  const nome = meses[Number(valor.slice(5, 7)) - 1] + ' de ' + valor.slice(0, 4);
  return (
    <>
      <button
        type="button"
        className="vs-campo vs-mes"
        aria-label={'Mês de referência, ' + nome}
        aria-haspopup="dialog"
        aria-expanded={!!alvo}
        onClick={(e) => abrir(e.currentTarget)}
      >
        <CalendarBlank />
        <span>{nome}</span>
        <CaretUpDown />
      </button>
      {alvo && (
        <PainelSeletor
          mes
          titulo="Mês de referência"
          alvo={alvo}
          opcoes={[]}
          valor={valor}
          fechar={() => abrir(null)}
          escolher={alterar}
        />
      )}
    </>
  );
}

function textoOpcao(no: ReactNode): string {
  return Children.toArray(no)
    .map((n) => (isValidElement<{ children: ReactNode }>(n) ? textoOpcao(n.props.children) : String(n)))
    .join('');
}
type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  titulo: string;
  buscar?: boolean;
  icone?: ReactNode;
};
// O controle nativo mantém FormData, validação e os eventos de mudança dos formulários.
export const Seletor = forwardRef<HTMLSelectElement, Props>(function Seletor(
  { titulo, buscar, icone, id, autoFocus, className = '', style, children, ...props },
  ref,
) {
  const nativo = useRef<HTMLSelectElement>(null),
    botao = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => nativo.current!, []);
  const [alvo, abrir] = useState<HTMLElement | null>(null);
  const opcoes: Opcao[] = Children.toArray(children).flatMap((no) => {
    if (
      !isValidElement<{
        value: string | number;
        children: ReactNode;
        disabled?: boolean;
        'data-cor'?: string;
        'data-foto'?: string;
      }>(no)
    )
      return [];
    return [
      {
        valor: String(no.props.value),
        nome: textoOpcao(no.props.children),
        desativada: no.props.disabled,
        cor: no.props['data-cor'],
        foto: no.props['data-foto'],
      },
    ];
  });
  const atual =
    opcoes.find((o) => o.valor === String(props.value)) ?? opcoes.find((o) => !o.desativada);
  function escolher(v: string) {
    const el = nativo.current;
    if (!el || el.disabled || (el.value === v && String(props.value) === v)) return;
    el.value = v;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return (
    <>
      <button
        ref={botao}
        id={id}
        autoFocus={autoFocus}
        type="button"
        disabled={props.disabled}
        style={style}
        className={'vs-campo ' + className}
        aria-label={titulo + ', ' + (atual?.nome ?? 'Selecionar')}
        aria-invalid={props['aria-invalid']}
        aria-describedby={props['aria-describedby']}
        aria-haspopup="dialog"
        aria-expanded={!!alvo}
        onClick={(e) => abrir(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            abrir(e.currentTarget);
          }
        }}
      >
        {icone}
        {atual?.cor && <i style={{ backgroundColor: atual.cor }} />}
        <span>{atual?.nome ?? 'Selecionar'}</span>
        <CaretUpDown aria-hidden="true" size={17} />
      </button>
      <select
        {...props}
        ref={nativo}
        className="vs-nativo"
        tabIndex={-1}
        aria-hidden="true"
        onFocus={() => botao.current?.focus()}
        onInvalid={(e) => {
          props.onInvalid?.(e);
          e.preventDefault();
          botao.current?.focus();
          abrir(botao.current);
        }}
      >
        {children}
      </select>
      {alvo && !props.disabled && (
        <PainelSeletor
          alvo={alvo}
          titulo={titulo}
          valor={atual?.valor ?? ''}
          busca={buscar}
          opcoes={opcoes}
          fechar={() => abrir(null)}
          escolher={escolher}
        />
      )}
    </>
  );
});
