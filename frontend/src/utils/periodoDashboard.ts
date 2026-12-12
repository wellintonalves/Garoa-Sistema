import { hojeBrasilia } from './datas';

export const atalhos = {
  hoje: 'Hoje',
  esta_semana: 'Esta semana',
  este_mes: 'Este mês',
  mes_anterior: 'Mês anterior',
} as const;

export type Atalho = keyof typeof atalhos;
export type FiltroDashboard = { periodo: Atalho | 'custom'; inicio: string; fim: string };

// O dia civil vem de Brasília. UTC aqui só normaliza viradas de mês sem depender do fuso do aparelho.
export function periodoDashboard(periodo: Atalho, hoje = hojeBrasilia()): FiltroDashboard {
  const [ano, mes, dia] = hoje.split('-').map(Number);
  const data = (m: number, d: number) => new Date(Date.UTC(ano, m - 1, d));
  const iso = (m: number, d: number) => data(m, d).toISOString().slice(0, 10);
  switch (periodo) {
    case 'hoje': return { periodo, inicio: hoje, fim: hoje };
    case 'esta_semana': return { periodo, inicio: iso(mes, dia - data(mes, dia).getUTCDay()), fim: hoje };
    case 'este_mes': return { periodo, inicio: iso(mes, 1), fim: iso(mes + 1, 0) };
    case 'mes_anterior': return { periodo, inicio: iso(mes - 1, 1), fim: iso(mes, 0) };
  }
}

export function nomePeriodo({ periodo, inicio, fim }: FiltroDashboard) {
  if (periodo !== 'custom') return atalhos[periodo];
  const curta = (s: string) => s.slice(2).split('-').reverse().join('/');
  return inicio === fim ? curta(inicio) : curta(inicio) + ' – ' + curta(fim);
}
