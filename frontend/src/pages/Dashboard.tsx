import { useEffect, useState, type ReactNode } from 'react';
import {
  CalendarCheck, ChartBar, CurrencyDollar, Medal, TrendDown, TrendUp, Warning, type Icon,
} from '@phosphor-icons/react';
import { PeriodoDashboard } from '../components/PeriodoDashboard';
import { Sparkline } from '../components/ui/Sparkline';
import { SkeletonPage } from '../components/Skeleton';
import api from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { formatarDelta, formatarMoeda, formatarNumero } from '../utils/formato';
import { getRotuloComparativo } from '../utils/periodo';
import { periodoDashboard, type FiltroDashboard } from '../utils/periodoDashboard';
import './Dashboard.css';

interface DadosDashboard {
  faturamentoTotal: number;
  faturamentoServicos: number;
  faturamentoProdutos: number;
  totalAtendimentos: number;
  atendimentosFechados: number;
  pendentes: number;
  estoqueBaixo: number;
  ticketMedio: number;
  servicoMaisRealizado: { nome: string; count: number } | null;
  porDia: Array<{ data: string; entradas: number; produtos: number; saidas: number }>;
  variacaoFaturamento?: number | null;
  variacaoServicos?: number | null;
  variacaoProdutos?: number | null;
  variacaoAtendimentos?: number | null;
  variacaoAtendimentosFechados?: number | null;
  variacaoTicket?: number | null;
  metricas?: Record<string, { atual: number; anterior: number; periodo: string; serie: number[] }>;
}

type IndicadorProps = {
  titulo: string;
  icone: Icon;
  valor: string;
  serie?: number[];
  delta?: number | null;
  comparativo?: string;
  children?: ReactNode;
};

function Indicador({ titulo, icone: Icone, valor, serie, delta, comparativo, children }: IndicadorProps) {
  const negativo = delta != null && delta < 0;
  const Tendencia = negativo ? TrendDown : TrendUp;
  const cor = negativo ? 'var(--erro)' : 'var(--sucesso)';
  return (
    <article className="dash-indicador">
      <h2>{titulo}<Icone size="1.1em" aria-hidden /></h2>
      <div className="dash-valor">
        <strong className={comparativo ? 'dash-numero' : ''}>{valor}</strong>
        {serie && serie.length > 1 && <Sparkline dados={serie} cor={cor} />}
      </div>
      <div className="dash-detalhe">
        {comparativo && (delta != null && Number.isFinite(delta) ? (
          <span className="dash-comparativo">
            <b style={{ color: cor }}>
              {delta !== 0 && <Tendencia weight="bold" aria-hidden />}
              {formatarDelta(delta)}
            </b>
            {comparativo}
          </span>
        ) : <span>Sem base de comparação</span>)}
        {children}
      </div>
    </article>
  );
}

type Dia = DadosDashboard['porDia'][number];

function FaturamentoDiario({ dias }: { dias: Dia[] }) {
  const valores = dias.map(dia => dia.entradas + dia.produtos);
  const maximo = Math.max(1, ...valores);
  const minimo = Math.min(0, ...valores);
  const pontos = dias.map((dia, i) => ({
    data: dia.data.slice(5, 10).split('-').reverse().join('/'),
    x: dias.length === 1 ? 500 : 1000 * i / (dias.length - 1),
    y: 180 - (valores[i] - minimo) / (maximo - minimo) * 160,
    valor: formatarMoeda(valores[i]),
  }));
  const [selecionado, selecionar] = useState<number | null>(null);
  const ativo = pontos[selecionado ?? pontos.length - 1];
  return (
    <section className="dash-diario">
      <h2>Faturamento dia a dia</h2>
      {!ativo || valores.every(v => v === 0) ? (
        <p><ChartBar size={28} />Sem faturamento no período.</p>
      ) : (
        <>
          <output>{ativo.data} · {ativo.valor}</output>
          {pontos.length > 1 && (
            <div className="dash-grafico">
              <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden>
                <polyline fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke"
                  points={pontos.map(p => [p.x, p.y].join(',')).join(' ')} />
              </svg>
              <input type="range" aria-label="Dia do faturamento" aria-valuetext={ativo.data + ', ' + ativo.valor}
                min={0} max={pontos.length - 1} value={selecionado ?? pontos.length - 1}
                onChange={event => selecionar(event.target.valueAsNumber)}
                onPointerMove={event => {
                  if (event.pointerType !== 'mouse') return;
                  const box = event.currentTarget.getBoundingClientRect();
                  selecionar(Math.round((event.clientX - box.left) / box.width * (pontos.length - 1)));
                }} />
              <span className="dash-ponto" style={{ left: ativo.x / 10 + '%', top: ativo.y / 2 + '%' }} />
              <div className="dash-eixo"><span>{pontos[0].data}</span><span>{pontos.at(-1)?.data}</span></div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Resumo({ dados, filtro }: { dados: DadosDashboard; filtro: FiltroDashboard }) {
  const { metricas, servicoMaisRealizado: servico, estoqueBaixo } = dados;
  const comparativo = getRotuloComparativo(filtro.periodo);
  const indicadoresFinanceiros = [
    ['Faturamento', dados.faturamentoTotal ?? (dados.faturamentoServicos + dados.faturamentoProdutos), dados.variacaoFaturamento, metricas?.faturamentoTotal],
    ['Serviços', dados.faturamentoServicos, dados.variacaoServicos, metricas?.faturamentoServicos],
    ['Produtos', dados.faturamentoProdutos, dados.variacaoProdutos, metricas?.faturamentoProdutos],
    ['Ticket médio', dados.ticketMedio, dados.variacaoTicket, metricas?.ticketMedio],
  ] as const;
  const [faturamento, ...detalhes] = indicadoresFinanceiros.map(([titulo, valor, delta, metrica]) => (
    <Indicador key={titulo} titulo={titulo} icone={titulo === 'Ticket médio' ? TrendUp : CurrencyDollar}
      valor={formatarMoeda(valor)} delta={delta} serie={metrica?.serie} comparativo={comparativo} />
  ));

  return (
    <>
      <section className="dash-grupo" aria-label="Resumo">
        <Indicador titulo={filtro.periodo === 'hoje' ? 'Agendamentos do dia' : 'Agendamentos'}
          icone={CalendarCheck} valor={formatarNumero(dados.totalAtendimentos)}
          delta={dados.variacaoAtendimentos} serie={metricas?.totalAtendimentos?.serie} comparativo={comparativo}>
          {dados.pendentes > 0 && <span>{dados.pendentes} aguardando / confirmados</span>}
        </Indicador>
        <Indicador titulo="Atendimentos fechados" icone={CalendarCheck} valor={formatarNumero(dados.atendimentosFechados)}
          delta={dados.variacaoAtendimentosFechados} serie={metricas?.atendimentosFechados?.serie} comparativo={comparativo} />
        {faturamento}
        <Indicador titulo="Alertas" icone={Warning} valor={estoqueBaixo === 1 ? '1 item' : estoqueBaixo + ' itens'}>
          {estoqueBaixo > 0 ? <strong>Estoque baixo</strong> : 'Sem alertas de estoque'}
        </Indicador>
      </section>
      <section className="dash-grupo" aria-label="Detalhes">
        {detalhes}
        <Indicador titulo="Serviço mais realizado" icone={Medal} valor={servico?.nome ?? 'Sem atendimentos'}>
          {servico && (servico.count === 1 ? '1 atendimento' : servico.count + ' atendimentos')}
        </Indicador>
      </section>
      <FaturamentoDiario dias={dados.porDia ?? []} />
    </>
  );
}

export function Dashboard() {
  const { usuario } = useAuth();
  const [filtro, setFiltro] = useState(() => periodoDashboard('hoje'));
  const [dados, setDados] = useState<DadosDashboard | null>(null);
  const [erro, setErro] = useState(false);
  const [confirmado, setConfirmado] = useState(false);

  function consultar(proximo: FiltroDashboard) {
    setDados(null);
    setErro(false);
    setConfirmado(false);
    setFiltro(proximo);
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.get<DadosDashboard>('/financeiro/dashboard', { params: filtro, signal }).then(({ data }) => {
      if (signal.aborted) return;
      if (!data) { setErro(true); return; }
      setDados(data);
      setConfirmado(filtro.periodo === 'custom');
    }).catch(() => {
      if (!signal.aborted) setErro(true);
    });
    return () => controller.abort();
  }, [filtro]);

  useEffect(() => {
    if (!confirmado) return;
    const timer = window.setTimeout(() => setConfirmado(false), 2400);
    return () => window.clearTimeout(timer);
  }, [confirmado]);

  const nome = usuario?.nome?.trim().split(/\s+/)[0];
  return (
    <div className="dash">
      <div className="dash-topo">
        <h1>{nome ? 'Olá, ' + nome : 'Olá'}</h1>
        <PeriodoDashboard filtro={filtro} aplicar={consultar} />
      </div>
      {erro ? (
        <div className="dash-erro" role="alert">
          <p>Não conseguimos carregar o dashboard.</p>
          <button type="button" onClick={() => consultar({ ...filtro })}>Tentar novamente</button>
        </div>
      ) : dados ? (
        <Resumo dados={dados} filtro={filtro} />
      ) : <div role="status" aria-label="Carregando indicadores"><SkeletonPage /></div>}
      {confirmado && <div className="dash-confirmado" role="status">Período aplicado</div>}
    </div>
  );
}
