import { useEffect, useState } from 'react';
import { PainelEquipe, getIniciais, type Barbeiro } from './barbeiros/PainelEquipe';
import { Modal } from '../components/Modal';
import { Botao } from '../components/ui/Botao';
import { ImageCropperModal } from '../components/ImageCropperModal';

import { SkeletonPage } from '../components/Skeleton';
import { ErrorBoundary } from '../components/ErrorBoundary';
import api from '../api/client';
import { CORES_REFERENCIA } from '../styles/tokens';
import { BarbeiroHorariosCard, type DiaConfig } from './barbeiro/BarbeiroHorariosCard';

export function Barbeiros() {
  const [barbeiros, setBarbeiros] = useState<Barbeiro[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [cropModalAberto, setCropModalAberto] = useState(false);
  const [imagemParaCortar, setImagemParaCortar] = useState<string>('');
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [confirmandoDesativacao, setConfirmandoDesativacao] = useState<Barbeiro | null>(null);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState<Barbeiro | null>(null);
  const [configurandoJornada, setConfigurandoJornada] = useState<Barbeiro | null>(null);
  const [nomeConfirmacao, setNomeConfirmacao] = useState('');
  const [form, setForm] = useState({ nome: '', email: '', senha: '', foto: '', especialidades: '', comissaoPercent: '50', cor: CORES_REFERENCIA.corPadraoBarbeiro });
  const [revisao, setRevisao] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [alterando, setAlterando] = useState(false);
  const [erroLista, setErroLista] = useState('');

  async function carregar(signal?: AbortSignal) {
    setErroLista('');
    if (!signal) setRevisao(v => v + 1);
    try {
      const res = await api.get<Barbeiro[]>('/barbeiros?todos=true', { signal });
      if (!signal?.aborted) setBarbeiros(res.data ?? []);
    } catch (err) { if (!signal?.aborted) setErroLista(err instanceof Error ? err.message : 'Não foi possível carregar os barbeiros.'); }
    finally { if (!signal?.aborted) setCarregando(false); }
  }

  useEffect(() => { const controller = new AbortController(); carregar(controller.signal); return () => controller.abort(); }, []);

  function abrirModalNovo() {
    setEditandoId(null);
    setForm({ nome: '', email: '', senha: '', foto: '', especialidades: '', comissaoPercent: '50', cor: CORES_REFERENCIA.corPadraoBarbeiro });
    setModalAberto(true);
  }

  function abrirModalEditar(b: Barbeiro) {
    setEditandoId(b.id);
    setForm({
      nome: b.usuario.nome,
      email: b.usuario.email,
      senha: '', // leave blank if not changing
      foto: b.foto || '',
      especialidades: (b.especialidades ?? []).join(', '),
      comissaoPercent: String(b.comissaoPercent),
      cor: b.cor || CORES_REFERENCIA.corPadraoBarbeiro,
    });
    setModalAberto(true);
  }

  async function salvarBarbeiro() {
    if (salvando || enviandoFoto) return;
    setSalvando(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const payload: any = {
        nome: form.nome,
        email: form.email.trim().toLowerCase(),
        foto: form.foto,
        especialidades: form.especialidades.split(',').map(e => e.trim()).filter(Boolean),
        comissaoPercent: Number(form.comissaoPercent),
        cor: form.cor,
      };
      
      if (form.senha) {
        payload.senha = form.senha;
      }

      if (editandoId) {
        await api.put(`/barbeiros/${editandoId}`, payload);
      } else {
        if (!form.senha) {
          alert('Senha é obrigatória para novos barbeiros.');
          return;
        }
        await api.post('/barbeiros', payload);
      }
      
      setModalAberto(false);
      setEditandoId(null);
      setForm({ nome: '', email: '', senha: '', foto: '', especialidades: '', comissaoPercent: '50', cor: CORES_REFERENCIA.corPadraoBarbeiro });
      carregar();
    } catch (err: any) {
      console.error(err);
      const mensagem = err?.response?.data?.erro || err?.message || 'Erro ao salvar barbeiro.';
      alert(mensagem);
    } finally { setSalvando(false); }
  }

  async function desativarBarbeiro(id: string) {
    setAlterando(true);
    try {
      await api.delete(`/barbeiros/${id}`);
      setConfirmandoDesativacao(null);
      carregar();
    } catch (err: any) {
      alert(err?.response?.data?.erro || err?.message || 'Erro ao desativar barbeiro.');
    } finally { setAlterando(false); }
  }

  async function apagarBarbeiroPermanente(id: string) {
    if (!confirmandoExclusao || id !== confirmandoExclusao.id || nomeConfirmacao !== confirmandoExclusao.usuario.nome) {
      alert('O nome digitado não confere.');
      return;
    }
    setAlterando(true);
    try {
      await api.delete(`/barbeiros/${id}/permanente`);
      setConfirmandoExclusao(null);
      setNomeConfirmacao('');
      carregar();
    } catch (err: any) {
      alert(err?.response?.data?.erro || err?.message || 'Erro ao excluir barbeiro.');
    } finally { setAlterando(false); }
  }


  async function alterarStatus(b: Barbeiro) {
    if (b.ativo) { setConfirmandoDesativacao(b); return; }
    if (alterando) return;
    setAlterando(true);
    try {
      await api.put(`/barbeiros/${b.id}`, { ativo: true });
      await carregar();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erro ao reativar barbeiro.');
    } finally { setAlterando(false); }
  }

  if (carregando) return <SkeletonPage />;
  if (erroLista) return <div role="alert"><p>{erroLista}</p><button className="btn-primary min-h-[48px]" onClick={() => carregar()}>Tentar novamente</button></div>;

  return (
    <div className="vb-pagina" aria-busy={alterando}>
      <ErrorBoundary>
        <PainelEquipe equipe={barbeiros} revisao={revisao} novo={abrirModalNovo}
          editar={abrirModalEditar} jornada={setConfigurandoJornada} alterarStatus={alterarStatus}
          excluir={b => { setConfirmandoExclusao(b); setNomeConfirmacao(''); }} />
      </ErrorBoundary>

      <Modal aberto={modalAberto} onFechar={() => { if (!enviandoFoto && !salvando && !cropModalAberto) setModalAberto(false); }} titulo={editandoId ? "Editar Barbeiro" : "Novo Barbeiro"}>
        <form onSubmit={e => { e.preventDefault(); salvarBarbeiro(); }} className="flex flex-col gap-4">
          <div>
            <label className="input-label">Foto do Barbeiro (Opcional, Max 2MB)</label>
            <div className="flex items-center gap-4">
              {form.foto ? (
                <img src={form.foto} alt="Foto do Barbeiro" className="w-12 h-12 object-cover rounded-full border border-[var(--border)]" />
              ) : (
                <div className="w-12 h-12 bg-[rgba(var(--cor-primaria-rgb), 0.10)] text-[rgba(var(--cor-primaria-rgb), 0.15)] rounded-full flex items-center justify-center font-bold">
                  {form.nome ? getIniciais(form.nome) : 'B'}
                </div>
              )}
              <input type="file" accept="image/png, image/jpeg, image/webp" onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  const file = e.target.files[0];
                  if (file.size > 2 * 1024 * 1024) { alert('Arquivo muito grande (Max 2MB)'); return; }
                  const reader = new FileReader();
                  reader.onload = () => {
                    setImagemParaCortar(reader.result as string);
                    setCropModalAberto(true);
                  };
                  reader.readAsDataURL(file);
                  e.target.value = '';
                }
              }} className="min-w-0 min-h-[48px] text-sm text-[var(--texto-secundario)] file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-bold file:bg-[var(--bg-surface2)] file:text-[var(--texto-principal)] hover:file:bg-[var(--superficie-2)] border-[var(--borda)] cursor-pointer" />
            </div>
          </div>
          <div><label className="input-label">Nome</label>
          <input required value={form.nome} onChange={e => setForm({...form, nome: e.target.value})} className="ds-input" /></div>
          <div><label className="input-label">Email</label>
          <input type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="email" required value={form.email} onChange={e => setForm({...form, email: e.target.value})} className="ds-input" /></div>
          <div>
            <label className="input-label">Senha {editandoId ? "(deixe em branco para manter)" : ""}</label>
            <input type="password" autoComplete="new-password" required={!editandoId} value={form.senha} onChange={e => setForm({...form, senha: e.target.value})} className="ds-input" placeholder={editandoId ? "Nova senha" : "Senha"} />
          </div>
          <div><label className="input-label">Especialidades (vírgula)</label>
          <input value={form.especialidades} onChange={e => setForm({...form, especialidades: e.target.value})} placeholder="Corte, Barba" className="ds-input" /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="input-label">Comissão (%)</label>
            <input type="number" min="0" max="100" step="any" required value={form.comissaoPercent} onChange={e => setForm({...form, comissaoPercent: e.target.value})} className="ds-input" /></div>
            <div><label className="input-label">Cor</label>
            <div className="flex items-center gap-2">
              <input type="color" value={form.cor} onChange={e => setForm({...form, cor: e.target.value})} style={{ width: '48px', height: '48px', padding: '0', border: '1px solid var(--borda-forte)', borderRadius: '4px', cursor: 'pointer', background: 'transparent' }} />
              <input type="text" value={form.cor} onChange={e => setForm({...form, cor: e.target.value})} className="ds-input flex-1" />
            </div></div>
          </div>
          <button disabled={salvando || enviandoFoto} type="submit" className="btn-primary w-full justify-center">{enviandoFoto ? "Enviando foto…" : salvando ? "Salvando…" : editandoId ? "Salvar alterações" : "Cadastrar"}</button>
        </form>
      </Modal>

      <Modal
        aberto={!!configurandoJornada}
        onFechar={() => setConfigurandoJornada(null)}
        titulo={configurandoJornada ? `Configurar jornada de ${configurandoJornada.usuario.nome}` : 'Configurar jornada'}
        largura="max-w-5xl"
      >
        {configurandoJornada && (
          <BarbeiroHorariosCard
            horariosIniciais={configurandoJornada.horariosTrabalho ?? null}
            titulo="Horários de trabalho"
            onSalvar={async (horarios: Record<string, DiaConfig>) => {
              await api.put(`/barbeiros/${configurandoJornada.id}`, { horariosTrabalho: horarios });
            }}
            onSuccess={() => {
              setConfigurandoJornada(null);
              carregar();
            }}
            mostrarErro={(mensagem) => alert(mensagem)}
            mostrarSucesso={(mensagem) => alert(mensagem)}
          />
        )}
      </Modal>

      {/* Modal de confirmação de desativação */}
      <Modal aberto={!!confirmandoDesativacao} onFechar={() => setConfirmandoDesativacao(null)} titulo="Desativar Barbeiro">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <p style={{ fontFamily: 'var(--fonte-interface)', fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            Tem certeza que deseja desativar <strong style={{ color: 'var(--text-primary)' }}>{confirmandoDesativacao?.usuario.nome}</strong>?
            <br />Ele não aparecerá mais na agenda para novos agendamentos, mas continuará nos relatórios históricos.
          </p>
          <div className="flex gap-3 justify-end">
            <Botao
              variante="fantasma"
              onClick={() => setConfirmandoDesativacao(null)}
            >
              Cancelar
            </Botao>
            <Botao
              variante="destrutivo" loading={alterando}
              onClick={() => confirmandoDesativacao && desativarBarbeiro(confirmandoDesativacao.id)}
            >
              Desativar
            </Botao>
          </div>
        </div>
      </Modal>

      {/* Modal de confirmação de exclusão PERMANENTE */}
      <Modal aberto={!!confirmandoExclusao} onFechar={() => { setConfirmandoExclusao(null); setNomeConfirmacao(''); }} titulo="Excluir Permanentemente">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <p style={{ fontFamily: 'var(--fonte-interface)', fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            Você está prestes a excluir <strong style={{ color: 'var(--perigo)' }}>{confirmandoExclusao?.usuario.nome}</strong>.
            <br />Esta ação é <strong>irreversível</strong> e removerá todos os dados do barbeiro.
          </p>
          
          <div>
            <label className="input-label mb-2 block">
              Para confirmar, digite <strong>{confirmandoExclusao?.usuario.nome}</strong> abaixo:
            </label>
            <input 
              type="text" 
              value={nomeConfirmacao} 
              onChange={e => setNomeConfirmacao(e.target.value)} 
              className="ds-input w-full" 
              placeholder={confirmandoExclusao?.usuario.nome}
            />
          </div>

          <div className="flex gap-3 justify-end mt-2">
            <Botao
              variante="fantasma"
              onClick={() => { setConfirmandoExclusao(null); setNomeConfirmacao(''); }}
            >
              Cancelar
            </Botao>
            <Botao
              variante="destrutivo" loading={alterando}
              disabled={nomeConfirmacao !== confirmandoExclusao?.usuario.nome}
              onClick={() => confirmandoExclusao && apagarBarbeiroPermanente(confirmandoExclusao.id)}
            >
              Excluir
            </Botao>
          </div>
        </div>
      </Modal>

      <ImageCropperModal
        aberto={cropModalAberto}
        onFechar={() => setCropModalAberto(false)}
        imageSrc={imagemParaCortar}
        onCropComplete={async (croppedBlob) => {
          setCropModalAberto(false);
          setEnviandoFoto(true);
          const formData = new FormData();
          formData.append('file', croppedBlob, 'avatar.jpeg');
          try {
            const res = await api.post('/upload/barbeiro', formData, {
              headers: { 'Content-Type': 'multipart/form-data' }
            });
            setForm(atual => ({ ...atual, foto: res.data.url }));
          } catch (error: any) { 
            console.error(error);
            alert(error?.response?.data?.erro || 'Erro ao fazer upload da foto'); 
          } finally { setEnviandoFoto(false); }
        }}
      />
    </div>
  );
}
