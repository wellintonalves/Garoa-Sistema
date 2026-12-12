import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../api/client';
import { hojeBrasilia } from '../utils/datas';
import { periodoProducao, type PeriodoProducao } from '../utils/periodoProducao';

interface Totais {
  produzido: number;
  comissao: number;
  liquido: number;
  atendimentos: number;
  manuais: number;
}
interface Registro {
  id: string;
  dia: string;
  dataAtendimento: string | null;
  origem: 'ATENDIMENTO' | 'MANUAL';
  servicos: string[];
  produzido: number;
  comissao: number;
  liquido: number;
  percentual: number | null;
  base: string | null;
  desconto: number | null;
  formaPagamento: string;
  aviso: string | null;
}
export interface Producao extends Totais {
  id: string;
  nome: string;
  ignorados: number;
  diasIgnorados: { dia: string; quantidade: number }[];
  dias: (Totais & { dia: string })[];
  registros: Registro[];
}
export const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const data = (d: string) =>
  new Date(`${d}T12:00:00-03:00`).toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
  });
export const pagamentos: Record<string, string> = {
  TODOS: 'Todos',
  PIX: 'Pix',
  DINHEIRO: 'Dinheiro',
  CARTAO: 'Cartão (crédito e débito)',
  CARTAO_DEBITO: 'Cartão de débito',
  CARTAO_CREDITO: 'Cartão de crédito',
};
const dataCivilValida = (valor: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
  !Number.isNaN(Date.parse(valor)) &&
  new Date(`${valor}T12:00:00Z`).toISOString().slice(0, 10) === valor;

export function useProducao(barbeiroId?: string, revisao = 0) {
  const hoje = hojeBrasilia();
  const [params, setParams] = useSearchParams();
  const tipoParam = params.get('periodo');
  const tipo: PeriodoProducao = ['mes', 'semana', 'dia', 'intervalo'].includes(tipoParam ?? '')
    ? (tipoParam as PeriodoProducao)
    : 'mes';
  const referenciaParam = params.get('referencia') ?? hoje;
  const referencia = dataCivilValida(referenciaParam) ? referenciaParam : hoje;
  const inicio = params.get('inicio') ?? hoje.slice(0, 7) + '-01';
  const fim = params.get('fim') ?? hoje;
  const pagamentoParam = params.get('pagamento') ?? 'TODOS';
  const pagamento = Object.hasOwn(pagamentos, pagamentoParam) ? pagamentoParam : 'TODOS';
  function alterar(valores: Record<string, string>) {
    const proximo = new URLSearchParams(params);
    for (const [chave, valor] of Object.entries(valores)) proximo.set(chave, valor);
    setParams(proximo, { preventScrollReset: true });
  }
  const query = new URLSearchParams({ periodo: tipo, referencia, inicio, fim, pagamento }).toString();
  const [tentativa, setTentativa] = useState(0);
  const [resultado, setResultado] = useState<Producao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const periodo = periodoProducao(tipo, referencia, inicio, fim);
  const valido = dataCivilValida(periodo.inicio) && dataCivilValida(periodo.fim) && periodo.inicio <= periodo.fim;

  useEffect(() => {
    const controller = new AbortController();
    setErro('');
    setResultado([]);
    if (!valido) {
      setCarregando(false);
      return () => controller.abort();
    }
    setCarregando(true);
    api
      .get<{ barbeiros: Producao[] }>('/barbeiros/producao', {
        params: { inicio: periodo.inicio, fim: periodo.fim, pagamento, ...(barbeiroId ? { barbeiroId } : {}) },
        signal: controller.signal,
      })
      .then((res) => {
        if (!controller.signal.aborted) setResultado(res.data.barbeiros ?? []);
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted)
          setErro(e instanceof Error ? e.message : 'Não foi possível carregar a produção.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setCarregando(false);
      });
    return () => controller.abort();
  }, [periodo.inicio, periodo.fim, pagamento, barbeiroId, tentativa, valido, revisao]);

  return {
    hoje,
    tipo,
    referencia,
    inicio,
    fim,
    pagamento,
    alterar,
    query,
    periodo,
    valido,
    carregando,
    erro,
    resultado,
    recarregar: () => setTentativa((v) => v + 1),
  };
}
