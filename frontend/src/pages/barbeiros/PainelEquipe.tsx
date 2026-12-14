import { Seletor } from '../../components/ui/Seletor';
import { SeletorDeslizante } from '../../components/ui/SeletorDeslizante';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarBlank,
  CaretRight,
  CaretUpDown,
  Check,
  Clock,
  DotsThree,
  PencilSimple,
  Percent,
  Plus,
  Power,
  Trash,
  X,
} from '@phosphor-icons/react';
import { useProducao, moeda, data, pagamentos, type Producao } from '../../hooks/useProducao';
import { deslocarDia } from '../../utils/periodoProducao';
import { SkeletonCard } from '../../components/Skeleton';
import type { DiaConfig } from '../barbeiro/BarbeiroHorariosCard';
import './PainelEquipe.css';

export interface Barbeiro {
  id: string;
  foto: string | null;
  especialidades: string[];
  comissaoPercent: number;
  cor: string;
  ativo: boolean;
  horariosTrabalho?: Record<string, DiaConfig> | null;
  usuario: { id: string; nome: string; email: string };
  _count?: { agendamentos: number; lancamentos: number };
}
interface Props {
  equipe: Barbeiro[];
  revisao: number;
  novo: () => void;
  editar: (b: Barbeiro) => void;
  jornada: (b: Barbeiro) => void;
  alterarStatus: (b: Barbeiro) => void;
  excluir: (b: Barbeiro) => void;
}
type Consulta = ReturnType<typeof useProducao>;
const desktop = '(min-width:1120px)';
const opcoes = { dia: 'Hoje', semana: 'Esta semana', mes: 'Este mês', intervalo: 'Personalizado' };
const atendimentos = (n: number) => (n === 1 ? '1 atendimento' : n + ' atendimentos');
const especialidade = (b: Barbeiro) => (b.especialidades ?? []).join(' · ');
function horario(b: Barbeiro) {
  if (!b.horariosTrabalho) return 'Da barbearia';
  const abertos = Object.values(b.horariosTrabalho).filter((d) => d && !d.fechado && d.abertura && d.fechamento);
  if (!abertos.length) return 'Ver horários';
  const faixas = new Set(abertos.map((d) => d.abertura + ' – ' + d.fechamento));
  return faixas.size === 1 ? [...faixas][0] : 'Varia por dia';
}
export function getIniciais(nome: string) {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}
function Avatar({ b }: { b: Barbeiro }) {
  const [falha, setFalha] = useState('');
  return (
    <span className="vb-pic" aria-hidden>
      {b.foto && b.foto !== falha ? (
        <img src={b.foto} alt="" onError={() => setFalha(b.foto ?? '')} />
      ) : (
        getIniciais(b.usuario.nome)
      )}
    </span>
  );
}
function Janela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const fora = useRef(false);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-label={titulo}
      ref={ref}
      onCancel={fechar}
      onPointerDown={(e) => {
        fora.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (fora.current && e.target === e.currentTarget) fechar();
        fora.current = false;
      }}
    >
      <section>
        <div className="vb-heading">
          <h2>{titulo}</h2>
          <button className="vb-round" onClick={fechar} aria-label="Fechar">
            <X size={19} />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
function rotulo(c: Consulta) {
  if (!c.valido) return 'Rever datas';
  if (c.tipo !== 'intervalo' && c.referencia === c.hoje) return opcoes[c.tipo];
  const formatar = (d: string) => data(d) + (d.slice(0, 4) === c.hoje.slice(0, 4) ? '' : '/' + d.slice(2, 4));
  return c.periodo.inicio === c.periodo.fim
    ? formatar(c.periodo.inicio)
    : formatar(c.periodo.inicio) + ' – ' + formatar(c.periodo.fim);
}
function Filtro({ c, fechar }: { c: Consulta; fechar: () => void }) {
  const [personalizar, setPersonalizar] = useState(false);
  const [inicio, setInicio] = useState(c.valido ? c.periodo.inicio : c.hoje);
  const [fim, setFim] = useState(c.valido ? c.periodo.fim : c.hoje);
  const [pagamento, setPagamento] = useState(c.pagamento);
  const erro =
    inicio > fim
      ? 'A data final precisa ser igual ou posterior à inicial.'
      : inicio && fim && (Date.parse(fim) - Date.parse(inicio)) / 86400000 >= 93
        ? 'Escolha até 93 dias.'
        : '';
  function aplicar(periodo: string) {
    c.alterar({ periodo, pagamento, referencia: c.hoje, ...(periodo === 'intervalo' ? { inicio, fim } : {}) });
    fechar();
  }
  return (
    <Janela titulo={personalizar ? 'Personalizar período' : 'Período'} fechar={fechar}>
      {personalizar ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!erro) aplicar('intervalo');
          }}
        >
          <label>
            Início
            <input type="date" required value={inicio} onChange={(e) => setInicio(e.target.value)} />
          </label>
          <label>
            Fim
            <input type="date" required value={fim} onChange={(e) => setFim(e.target.value)} />
          </label>
          {erro && <p role="alert">{erro}</p>}
          <button className="vb-action" disabled={!!erro}>
            Aplicar
          </button>
        </form>
      ) : (
        <>
          {Object.entries(opcoes).map(([valor, nome]) => (
            <button
              className="vb-cell"
              key={valor}
              onClick={() => (valor === 'intervalo' ? setPersonalizar(true) : aplicar(valor))}
            >
              {nome}
              {c.tipo === valor && (valor === 'intervalo' || c.referencia === c.hoje) && <Check size={20} />}
            </button>
          ))}
          <label className="vb-pay">
            Forma de pagamento
            <Seletor titulo="Forma de pagamento" value={pagamento} onChange={(e) => setPagamento(e.target.value)}>
              {Object.entries(pagamentos).map(([valor, nome]) => (
                <option key={valor} value={valor}>
                  {nome}
                </option>
              ))}
            </Seletor>
          </label>
          {pagamento !== c.pagamento && (
            <button
              className="vb-action"
              onClick={() => {
                c.alterar({ pagamento });
                fechar();
              }}
            >
              Aplicar
            </button>
          )}
        </>
      )}
    </Janela>
  );
}
function Grafico({ p, c }: { p: Producao; c: Consulta }) {
  const fim = c.periodo.fim < c.hoje ? c.periodo.fim : c.hoje;
  const dias = Array.from({ length: 7 }, (_, i) => deslocarDia(fim, i - 6))
    .filter((d) => d >= c.periodo.inicio)
    .map((d) => ({ dia: d, valor: p.dias?.find((v) => v.dia === d)?.produzido ?? 0 }));
  const max = Math.max(0, ...dias.map((d) => d.valor));
  if (!max || dias.length < 2) return <p className="vb-count">{atendimentos(p.atendimentos)}</p>;
  return (
    <figure>
      <div className="vb-chart">
        {dias.map((d) => (
          <div className="vb-col" key={d.dia} title={data(d.dia) + ' · ' + moeda(d.valor)}>
            <i style={{ height: (Math.max(0, d.valor) * 74) / max + '%' }} />
            <span aria-hidden>{d.dia.slice(-2)}</span>
            <span className="sr-only">
              {data(d.dia)} · {moeda(d.valor)}
            </span>
          </div>
        ))}
      </div>
      <figcaption className="vb-foot">
        <span>{atendimentos(p.atendimentos)}</span>
        <span>
          Gráfico de {data(dias[0].dia)} a {data(fim)}
        </span>
      </figcaption>
    </figure>
  );
}
function Avisos({ manuais, ignorados }: { manuais: number; ignorados: number }) {
  return (
    <>
      {manuais > 0 && (
        <p className="vb-note">
          {manuais === 1 ? 'Inclui 1 lançamento manual' : 'Inclui ' + manuais + ' lançamentos manuais'}.
        </p>
      )}
      {ignorados > 0 && (
        <p className="vb-note" role="status">
          {ignorados === 1 ? '1 registro fora do cálculo' : ignorados + ' registros fora do cálculo'}. Confira no
          Financeiro.
        </p>
      )}
    </>
  );
}
function Dados({ c, children }: { c: Consulta; children: ReactNode }) {
  if (!c.valido) return <p role="alert">Selecione um período válido.</p>;
  if (c.carregando)
    return (
      <div role="status" aria-label="Carregando produção">
        <SkeletonCard />
      </div>
    );
  if (c.erro)
    return (
      <div role="alert">
        <p>{c.erro}</p>
        <button className="vb-little" onClick={c.recarregar}>
          Tentar novamente
        </button>
      </div>
    );
  return <>{children}</>;
}
function valorComissao(p: Producao) {
  return p.ignorados && !p.atendimentos && !p.manuais ? 'A conferir' : moeda(p.comissao);
}
function Resumo({ p, c }: { p: Producao; c: Consulta }) {
  const conferir = p.ignorados && !p.atendimentos && !p.manuais;
  return (
    <div className="vb-numbers">
      <div className="vb-money">
        <div>
          <small>Serviços</small>
          <strong className="vb-num">{conferir ? 'A conferir' : moeda(p.produzido)}</strong>
        </div>
        <div>
          <small>Comissão</small>
          <strong className="vb-num">{valorComissao(p)}</strong>
        </div>
      </div>
      <Grafico p={p} c={c} />
      <Avisos {...p} />
    </div>
  );
}
function Total({ c }: { c: Consulta }) {
  const soma = c.resultado.reduce(
    (a, b) => ({
      comissao: a.comissao + Math.round(b.comissao * 100),
      servicos: a.servicos + Math.round(b.produzido * 100),
      atendimentos: a.atendimentos + b.atendimentos,
      manuais: a.manuais + b.manuais,
      ignorados: a.ignorados + b.ignorados,
    }),
    { comissao: 0, servicos: 0, atendimentos: 0, manuais: 0, ignorados: 0 },
  );
  const conferir = soma.ignorados && !soma.atendimentos && !soma.manuais;
  return (
    <>
      <strong className="vb-num">{conferir ? 'A conferir' : moeda(soma.comissao / 100)}</strong>
      <div className="vb-foot">
        <span>{atendimentos(soma.atendimentos)}</span>
        {!conferir && <span>{moeda(soma.servicos / 100)} em serviços</span>}
      </div>
      <Avisos {...soma} />
    </>
  );
}

export function PainelEquipe({ equipe, revisao, novo, editar, jornada, alterarStatus, excluir }: Props) {
  const c = useProducao(undefined, revisao);
  const local = useLocation();
  const [financeiro, setFinanceiro] = useState(local.hash === '#producao-barbeiros');
  const [inativos, setInativos] = useState(false);
  const [id, setId] = useState('');
  const [perfil, setPerfil] = useState(false);
  const [acoes, setAcoes] = useState(false);
  const [filtrar, setFiltrar] = useState(false);
  const ativos = equipe.filter((b) => b.ativo);
  const outros = equipe.filter((b) => !b.ativo);
  const porId = new Map(c.resultado.map((p) => [p.id, p]));
  const comProducao = equipe.filter((b) => {
    const p = porId.get(b.id);
    return b.ativo || p?.manuais || p?.atendimentos || p?.ignorados;
  });
  const lista = financeiro ? comProducao : inativos ? [...ativos, ...outros] : ativos;
  // Ao filtrar uma ficha aberta, um inativo sem produção no novo período
  // não pode ser substituído silenciosamente pelo primeiro nome da equipe.
  const b = (perfil ? equipe : lista).find((x) => x.id === id) ?? lista[0];
  const p = b && porId.get(b.id);
  useEffect(() => {
    const media = window.matchMedia(desktop);
    const fechar = () => {
      if (media.matches) setPerfil(false);
    };
    media.addEventListener('change', fechar);
    return () => media.removeEventListener('change', fechar);
  }, []);
  function selecionar(x: Barbeiro) {
    setId(x.id);
    if (!window.matchMedia(desktop).matches) setPerfil(true);
  }
  function abrir(acao: (item: Barbeiro) => void) {
    setPerfil(false);
    setAcoes(false);
    acao(b);
  }
  function linha(x: Barbeiro) {
    const valor = porId.get(x.id);
    return (
      <button key={x.id} className="vb-row" aria-pressed={b?.id === x.id} onClick={() => selecionar(x)}>
        <Avatar b={x} />
        <span className="vb-grow">
          <span className="vb-name">{x.usuario.nome}</span>
          <small>
            {financeiro ? (valor ? atendimentos(valor.atendimentos) : 'Sem dados') : especialidade(x)}
            {!x.ativo && financeiro ? ' · Inativo' : ''}
            {financeiro && !!valor?.ignorados ? ' · Conferir' : ''}
          </small>
        </span>
        <span className="vb-num">
          {financeiro ? (valor ? valorComissao(valor) : '—') : x.comissaoPercent + '%'}
        </span>
        <CaretRight size={16} />
      </button>
    );
  }
  const filtro = (
    <button className="vb-ghost" aria-label={'Período: ' + rotulo(c)} onClick={() => setFiltrar(true)}>
      <CalendarBlank size={17} />
      {rotulo(c)}
      <CaretUpDown size={17} />
    </button>
  );
  const forma = c.pagamento !== 'TODOS' && <p className="vb-note">Pagamento · {pagamentos[c.pagamento]}</p>;
  const historico = b?._count ? b._count.agendamentos + b._count.lancamentos : undefined;
  const ficha = b && (
    <>
      <div className="vb-identity vb-line">
        <Avatar b={b} />
        <div className="vb-grow">
          <h2>{b.usuario.nome}</h2>
          <p>
            {especialidade(b)}
            {!b.ativo ? ' · Inativo' : ''}
          </p>
        </div>
        <button className="vb-round" aria-label="Mais ações" onClick={() => setAcoes(true)}>
          <DotsThree size={21} />
        </button>
      </div>
      <div className="vb-profile">
        <button className="vb-cell" onClick={() => abrir(jornada)}>
          <Clock size={19} />
          <span className="vb-grow">Jornada</span>
          <small>{horario(b)}</small>
          <CaretRight size={17} />
        </button>
        <button className="vb-cell" onClick={() => abrir(editar)}>
          <Percent size={19} />
          <span className="vb-grow">Comissão</span>
          <span className="vb-num">{b.comissaoPercent}%</span>
          <CaretRight size={17} />
        </button>
      </div>
      <div className="vb-block vb-heading">
        <h3>Produção</h3>
        {filtro}
      </div>
      {forma}
      <Dados c={c}>{p ? <Resumo p={p} c={c} /> : <p>Sem dados de produção para este barbeiro.</p>}</Dados>
      <Link
        className="vb-little"
        target="_blank"
        rel="noopener noreferrer"
        to={'/admin/barbeiros/' + b.id + '/producao?' + c.query}
      >
        Ver detalhes <ArrowUpRight size={17} />
        <span className="sr-only"> de {b.usuario.nome} em nova aba</span>
      </Link>
    </>
  );
  return (
    <div className="vb-equipe">
      <header>
        <h1>Barbeiros</h1>
        <button className="vb-action" onClick={novo}>
          <Plus size={18} /> Novo
        </button>
      </header>
      <SeletorDeslizante className="vb-switch" role="group" aria-label="Visualização">
        <button aria-pressed={!financeiro} onClick={() => setFinanceiro(false)}>
          Equipe
        </button>
        <button aria-pressed={financeiro} onClick={() => setFinanceiro(true)}>
          Comissões
        </button>
      </SeletorDeslizante>
      <div className="vb-bodycol">
        <div className={financeiro ? 'vb-list vb-fin' : 'vb-list'}>
          {financeiro ? (
            <>
              <div className="vb-hero" id="producao-barbeiros">
                <div className="vb-split">
                  <h3>Total em comissões</h3>
                  {filtro}
                </div>
                {forma}
                <Dados c={c}>
                  <Total c={c} />
                </Dados>
              </div>
              {!c.carregando && !c.erro && c.valido && (
                <>
                  <div className="vb-fields">
                    <span>Barbeiro</span>
                    <span>Comissão</span>
                  </div>
                  {comProducao.length ? (
                    comProducao.map(linha)
                  ) : (
                    <p>Sem barbeiros ativos ou com produção no período.</p>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              <div className="vb-fields">
                <span>
                  Ativos <span className="vb-cnt">{ativos.length}</span>
                </span>
                <span>Comissão</span>
              </div>
              {ativos.length ? (
                ativos.map(linha)
              ) : (
                <p className="vb-empty">
                  {outros.length ? 'Nenhum barbeiro ativo.' : 'Cadastre o primeiro barbeiro da equipe.'}
                </p>
              )}
              {outros.length > 0 && (
                <button className="vb-fold" aria-expanded={inativos} onClick={() => setInativos(!inativos)}>
                  <CaretRight size={16} /> Inativos ({outros.length})
                </button>
              )}
              {inativos && outros.map(linha)}
            </>
          )}
        </div>
        <div className="vb-detail">{ficha}</div>
      </div>
      {perfil && b && !acoes && !filtrar && (
        <Janela titulo="Perfil" fechar={() => setPerfil(false)}>
          {ficha}
        </Janela>
      )}
      {filtrar && <Filtro c={c} fechar={() => setFiltrar(false)} />}
      {acoes && b && (
        <Janela titulo={b.usuario.nome} fechar={() => setAcoes(false)}>
          <p>{b.usuario.email}</p>
          {historico !== undefined && (
            <p className="vb-note">{historico === 1 ? '1 registro' : historico + ' registros'} no histórico</p>
          )}
          <div className="vb-block vb-profile">
            <button className="vb-cell" onClick={() => abrir(editar)}>
              <PencilSimple size={19} />
              <span className="vb-grow">Editar cadastro</span>
              <CaretRight size={16} />
            </button>
            <button className="vb-cell" onClick={() => abrir(jornada)}>
              <Clock size={19} />
              <span className="vb-grow">Editar jornada</span>
              <CaretRight size={16} />
            </button>
            <button className={b.ativo ? 'vb-cell vb-danger' : 'vb-cell'} onClick={() => abrir(alterarStatus)}>
              <Power size={19} />
              <span className="vb-grow">{b.ativo ? 'Desativar' : 'Reativar'}</span>
            </button>
            {historico === 0 && (
              <button className="vb-cell vb-danger" onClick={() => abrir(excluir)}>
                <Trash size={19} />
                <span className="vb-grow">Excluir permanentemente</span>
              </button>
            )}
          </div>
        </Janela>
      )}
    </div>
  );
}
