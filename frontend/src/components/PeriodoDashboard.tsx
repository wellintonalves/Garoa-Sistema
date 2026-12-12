import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Calendar, CaretUpDown, Check } from '@phosphor-icons/react';
import { atalhos, nomePeriodo, periodoDashboard, type Atalho, type FiltroDashboard } from '../utils/periodoDashboard';
import { validarPeriodoRelatorio } from '../utils/periodoRelatorio';

const opcoes = [...Object.keys(atalhos) as Atalho[], 'custom'] as const;

interface Props {
  filtro: FiltroDashboard;
  aplicar: (valor: FiltroDashboard) => void;
}

export function PeriodoDashboard({ filtro, aplicar }: Props) {
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const grupo = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const janela = useRef<HTMLDialogElement>(null);
  const toqueExterno = useRef(false);

  useEffect(() => {
    if (!aberto) return;
    const alvo = grupo.current;
    alvo?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    function fora(event: Event) {
      if (!alvo?.contains(event.target as Node)) setAberto(false);
    }
    document.addEventListener('pointerdown', fora);
    document.addEventListener('focusin', fora);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('focusin', fora);
    };
  }, [aberto]);

  function fechar() {
    setAberto(false);
    botao.current?.focus({ preventScroll: true });
  }

  function escolher(opcao: FiltroDashboard['periodo']) {
    fechar();
    if (opcao !== 'custom') {
      aplicar(periodoDashboard(opcao));
      return;
    }
    setErro(null);
    janela.current?.querySelector('form')?.reset();
    janela.current?.showModal();
  }

  function confirmar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const datas = new FormData(event.currentTarget);
    const inicio = String(datas.get('inicio') ?? '');
    const fim = String(datas.get('fim') ?? '');
    const mensagem = validarPeriodoRelatorio(inicio, fim);
    if (mensagem || !inicio || !fim) {
      setErro(mensagem || 'Preencha as duas datas.');
      return;
    }
    aplicar({ periodo: 'custom', inicio, fim });
    janela.current?.close();
  }

  const nome = nomePeriodo(filtro);
  return (
    <div ref={grupo} className="dash-periodo">
      <button type="button" className="dash-seletor" ref={botao}
        aria-label={`Período, ${nome}`} aria-haspopup="menu" aria-expanded={aberto}
        onClick={() => setAberto(!aberto)}>
        {filtro.periodo !== 'custom' && <Calendar size="1.15em" aria-hidden />}
        <span>{nome}</span>
        <CaretUpDown size="1em" aria-hidden />
      </button>
      {aberto && (
        <div className="dash-opcoes" role="menu" aria-label="Período"
          onKeyDown={event => {
            if (event.key === 'Escape') { fechar(); return; }
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            const itens = Array.from(event.currentTarget.querySelectorAll('button'));
            const indice = itens.indexOf(document.activeElement as HTMLButtonElement);
            itens[(indice + (event.key === 'ArrowDown' ? 1 : -1) + itens.length) % itens.length].focus();
          }}>
          {opcoes.map(opcao => (
            <button key={opcao} type="button" role="menuitemradio"
              aria-checked={opcao === filtro.periodo} onClick={() => escolher(opcao)}>
              <Check size="1.1em" weight="bold" aria-hidden />
              {opcao === 'custom' ? 'Personalizar…' : atalhos[opcao]}
            </button>
          ))}
        </div>
      )}
      <dialog ref={janela} aria-labelledby="dash-personalizar" className="dash-dialog"
        onPointerDown={e => { toqueExterno.current = e.target === e.currentTarget && e.button === 0; }}
        onPointerCancel={() => { toqueExterno.current = false; }}
        onClick={e => {
          if (toqueExterno.current && e.target === e.currentTarget) e.currentTarget.close();
          toqueExterno.current = false;
        }}
        onClose={() => botao.current?.focus({ preventScroll: true })}>
        <form onSubmit={confirmar} onChange={() => setErro(null)}>
          <div>
            <h2 id="dash-personalizar">Personalizar período</h2>
            <button type="button" onClick={() => janela.current?.close()}>Cancelar</button>
          </div>
          <label>Início<input name="inicio" type="date" required defaultValue={filtro.inicio} /></label>
          <label>Fim<input name="fim" type="date" required defaultValue={filtro.fim} /></label>
          {erro && <p role="alert">{erro}</p>}
          <button type="submit">Aplicar</button>
        </form>
      </dialog>
    </div>
  );
}
