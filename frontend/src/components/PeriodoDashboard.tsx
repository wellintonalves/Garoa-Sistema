import { PainelSeletor } from './ui/Seletor';
import { useRef, useState, type FormEvent } from 'react';
import { Calendar, CaretUpDown } from '@phosphor-icons/react';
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

  const botao = useRef<HTMLButtonElement>(null);
  const janela = useRef<HTMLDialogElement>(null);
  const toqueExterno = useRef(false);

  function escolher(opcao: FiltroDashboard['periodo']) {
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
    <div className="dash-periodo">
      <button type="button" className="dash-seletor" ref={botao}
        aria-label={`Período, ${nome}`} aria-haspopup="dialog" aria-expanded={aberto}
        onClick={() => setAberto(!aberto)}>
        {filtro.periodo !== 'custom' && <Calendar size="1.15em" aria-hidden />}
        <span>{nome}</span>
        <CaretUpDown size="1em" aria-hidden />
      </button>
      {aberto && botao.current && (
        <PainelSeletor titulo="Período" alvo={botao.current} valor={filtro.periodo} busca={false}
          opcoes={opcoes.map(valor => ({valor, nome: valor === 'custom' ? 'Personalizar…' : atalhos[valor]}))}
          fechar={() => setAberto(false)} escolher={valor => escolher(valor as FiltroDashboard['periodo'])} />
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
