import { describe, expect, it } from 'vitest';
import { nomePeriodo, periodoDashboard } from './periodoDashboard';

describe('Período do dashboard', () => {
  it('respeita o dia civil fornecido pela barbearia', () => {
    expect(periodoDashboard('hoje', '2026-12-12')).toEqual({ periodo: 'hoje', inicio: '2026-12-12', fim: '2026-12-12' });
    expect(periodoDashboard('esta_semana', '2026-01-01')).toMatchObject({ inicio: '2025-12-28', fim: '2026-01-01' });
    expect(periodoDashboard('esta_semana', '2026-12-13').inicio).toBe('2026-12-13');
  });
  it('trata ano bissexto e janeiro', () => {
    expect(periodoDashboard('este_mes', '2024-02-12')).toMatchObject({ inicio: '2024-02-01', fim: '2024-02-29' });
    expect(periodoDashboard('mes_anterior', '2026-01-30')).toMatchObject({ inicio: '2025-12-01', fim: '2025-12-31' });
  });
  it('distingue períodos de mesma duração e evita repetir a mesma data', () => {
    expect(nomePeriodo({ periodo: 'custom', inicio: '2026-12-01', fim: '2026-12-03' })).toBe('01/12/26 – 03/12/26');
    expect(nomePeriodo({ periodo: 'custom', inicio: '2026-12-08', fim: '2026-12-10' })).toBe('08/12/26 – 10/12/26');
    expect(nomePeriodo({ periodo: 'custom', inicio: '2026-12-08', fim: '2026-12-08' })).toBe('08/12/26');
  });
});
