import { SeletorDeslizante } from '../ui/SeletorDeslizante';


interface AgendaMobileToggleProps {
  modo: 'grade' | 'lista';
  onChange: (modo: 'grade' | 'lista') => void;
}

export function AgendaMobileToggle({ modo, onChange }: AgendaMobileToggleProps) {
  return (
    <SeletorDeslizante role="group" aria-label="Visualização da agenda"
      className="flex w-full p-1 rounded bg-[var(--superficie-2)]"
      style={{
        background: 'var(--bg-surface2)',
        border: '1px solid var(--border)',
        borderRadius: '8px'
      }}
    >
      <button
        aria-pressed={modo === 'grade'}
        onClick={() => onChange('grade')}
        className="flex-1 flex justify-center items-center rounded transition-colors"
        style={{
          minHeight: 'var(--alvo-mobile)',
          fontFamily: 'var(--fonte-interface)',
          fontSize: '14px',
          fontWeight: modo === 'grade' ? 600 : 500,
          color: modo === 'grade' ? 'var(--text-primary)' : 'var(--texto-secundario)',
        }}
      >
        Grade
      </button>
      <button
        aria-pressed={modo === 'lista'}
        onClick={() => onChange('lista')}
        className="flex-1 flex justify-center items-center rounded transition-colors"
        style={{
          minHeight: 'var(--alvo-mobile)',
          fontFamily: 'var(--fonte-interface)',
          fontSize: '14px',
          fontWeight: modo === 'lista' ? 600 : 500,
          color: modo === 'lista' ? 'var(--text-primary)' : 'var(--texto-secundario)',
        }}
      >
        Lista
      </button>
    </SeletorDeslizante>
  );
}
