import { Seletor } from '../../components/ui/Seletor';
export const barbeariaVazia = { nome: '', cidade: '', uf: '', rua: '', numero: '', bairro: '' };
type Loja = typeof barbeariaVazia;
type Campo = keyof Loja;
type PassoLoja = 'loja' | 'local' | 'endereco';

const estados = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(
  ' ',
);

export function validarLoja(etapa: PassoLoja, loja: Loja): [Campo, string] | undefined {
  if (etapa === 'loja' && !/[\p{L}\p{N}]/u.test(loja.nome))
    return ['nome', 'Digite o nome da barbearia.'];
  if (etapa === 'local') {
    if (!/\p{L}/u.test(loja.cidade)) return ['cidade', 'Digite a cidade.'];
    if (!estados.includes(loja.uf)) return ['uf', 'Selecione o estado.'];
  }
  if (etapa === 'endereco') {
    if (!/\p{L}/u.test(loja.rua)) return ['rua', 'Digite a rua ou avenida.'];
    if (!/\d|^s\/?n$/i.test(loja.numero.trim())) return ['numero', 'Informe o número ou use S/N.'];
    if (!/\p{L}/u.test(loja.bairro)) return ['bairro', 'Digite o bairro.'];
  }
}

type Props = {
  etapa: PassoLoja;
  loja: Loja;
  invalido?: Campo;
  alterar: (campo: Campo, valor: string) => void;
};

export function CamposBarbearia({ etapa, loja, invalido, alterar }: Props) {
  function props(campo: Campo) {
    return {
      name: campo,
      value: loja[campo],
      'aria-invalid': invalido === campo,
      'aria-describedby': 'erro-cadastro',
      required: true,
    };
  }
  function texto(campo: Campo, rotulo: string, exemplo: string, max: number, autocomplete = 'off') {
    return (
      <label>
        {rotulo}
        <input
          {...props(campo)}
          placeholder={exemplo}
          maxLength={max}
          autoComplete={autocomplete}
          autoCapitalize="words"
          onChange={(e) => alterar(campo, e.target.value)}
        />
      </label>
    );
  }
  return (
    <div className="campos-loja">
      {etapa === 'loja' &&
        texto('nome', 'Nome da barbearia', 'Ex. Barbearia Tapajós', 90, 'organization')}
      {etapa === 'local' && (
        <div className="linha-loja">
          {texto('cidade', 'Cidade', 'Ex. Santarém', 80, 'address-level2')}
          <label>
            Estado
            <Seletor titulo="Estado"
              {...props('uf')}
              autoComplete="address-level1"
              onChange={(e) => alterar('uf', e.target.value)}
            >
              <option value="">UF</option>
              {estados.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </Seletor>
          </label>
        </div>
      )}
      {etapa === 'endereco' && (
        <>
          <div className="linha-loja">
            {texto('rua', 'Rua ou avenida', 'Av. das Palmeiras', 110, 'address-line1')}
            {texto('numero', 'Número', 'Nº ou S/N', 12)}
          </div>
          {texto('bairro', 'Bairro', 'Ex. Centro', 80, 'address-level3')}
        </>
      )}
    </div>
  );
}

export function RevisaoBarbearia({
  loja,
  email,
  ocupado,
  editar,
}: {
  loja: Loja;
  email: string;
  ocupado: boolean;
  editar: (passo: 'loja' | 'email') => void;
}) {
  return (
    <div className="revisao-loja">
      <button type="button" disabled={ocupado} onClick={() => editar('loja')}>
        <span>
          <strong>{loja.nome}</strong>
          {loja.rua.trim()}, {loja.numero.trim()} · {loja.bairro.trim()}
          <br />
          {loja.cidade.trim()} – {loja.uf}
        </span>
        <span>Editar</span>
      </button>
      <button type="button" disabled={ocupado} onClick={() => editar('email')}>
        <span>
          <strong>E-mail</strong>
          {email}
        </span>
        <span>Editar</span>
      </button>
    </div>
  );
}
