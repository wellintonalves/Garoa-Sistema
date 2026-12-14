import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
  const url = new URL(process.env[key] ?? '');
  assert.equal(process.env.ALLOW_LOCAL_SECURITY_TEST, '1');
  assert.equal(url.protocol, 'postgresql:');
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.port, '55439');
  assert.equal(url.pathname, '/valen_security_test');
  assert.equal(url.username, 'valen_test');
  assert.equal(url.search, '');
}
process.env.JWT_SECRET = randomUUID();
process.env.JWT_SECRET_CLIENTE = randomUUID();
process.env.JWT_SECRET_BARBEIRO = randomUUID();
delete process.env.RESEND_API_KEY;
const db = new PrismaClient();
const nome = `teste-admin-${randomUUID()}`;
const email = `${nome}@example.invalid`;

async function main() {
  const { AuthService } = await import('../src/services/auth.service');
  try {
    const dados = { nome, email, senha: randomUUID(), aceiteDocumentos: { aceito: true, termosVersao: '2026-09-15', privacidadeVersao: '2026-09-15' }, papel: 'ADMIN' as const };
    const resultados = await Promise.allSettled([
      AuthService.registrar(dados),
      AuthService.registrar({ ...dados, email: ` ${email.toUpperCase()} ` }),
    ]);
    assert.equal(resultados.filter(r => r.status === 'fulfilled').length, 1);
    const rejeitado = resultados.find(r => r.status === 'rejected');
    assert.ok(rejeitado && rejeitado.status === 'rejected');
    assert.equal(rejeitado.reason.status, 409);
    assert.equal(await db.usuario.count({ where: { email, papel: 'ADMIN' } }), 1);
    assert.equal(await db.barbearia.count({ where: { nome: `Barbearia do ${nome}` } }), 1);
    await assert.rejects(AuthService.registrar(dados), { status: 409 });
    const outra = await db.barbearia.create({ data: { nome: `Barbearia do ${nome}`, slug: `${nome}-cliente` } });
    await AuthService.registrarCliente({ ...dados, papel: 'CLIENTE', barbeariaId: outra.id });
    assert.equal(await db.usuario.count({ where: { email } }), 2);
    const login = await AuthService.login(dados);
    assert.equal(login.usuario.papel, 'ADMIN');
    const { default: app } = await import('../src/app');
    const server = app.listen(0, '127.0.0.1');
    try {
      await once(server, 'listening');
      const port = (server.address() as AddressInfo).port;
      const barbearia = {
        nome: `Estúdio ${nome}`, cidade: 'Santarém', uf: 'PA',
        rua: 'Av. das Palmeiras', numero: '125', bairro: 'Centro',
      };
      const response = await fetch(`http://127.0.0.1:${port}/auth/register`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...dados, barbearia, email: ` ${email.toUpperCase()} ` }),
      });
      assert.equal(response.status, 409);
      assert.match((await response.json() as { erro: string }).erro, /já está cadastrado/);
      assert.equal(await db.barbearia.count({ where: { nome: `Barbearia do ${nome}` } }), 2);
      console.log('PASS HTTP: rota real recusa duplicidade com 409, sem criar barbearia nem enviar verificação.');
      const { EmailService } = await import('../src/services/email.service');
      const enviarOriginal = EmailService.enviarCodigoVerificacao;
      let codigo = '';
      let verificacoes = 0;
      EmailService.enviarCodigoVerificacao = async (_email,_nome,otp) => { verificacoes++; codigo = otp; };
      try {
        const novo = { ...dados, barbearia, email: `novo-${email}` };
        const cadastro = await fetch(`http://127.0.0.1:${port}/auth/register`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(novo),
        });
        assert.equal(cadastro.status, 202);
        const { cadastroId } = await cadastro.json() as {cadastroId:string};
        assert.equal(await db.usuario.count({ where: {email:novo.email} }),0);
        assert.equal(await db.barbearia.count({ where: { nome: barbearia.nome } }), 0);
        const confirmar = await fetch(`http://127.0.0.1:${port}/verificacao/confirmar`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({usuarioId:cadastroId, codigo}),
        });
        assert.equal(confirmar.status, 200);
        assert.equal(verificacoes, 1, 'cadastro mantém chamada de verificação; envio externo simulado');
        const entrada = await fetch(`http://127.0.0.1:${port}/auth/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(novo),
        });
        assert.equal(entrada.status, 200);
        const autenticado = await entrada.json() as { token: string; usuario: { email: string; barbeariaId: string } };
        assert.ok(autenticado.token);
        const unidade = await db.barbearia.findUniqueOrThrow({ where: { id: autenticado.usuario.barbeariaId } });
        assert.equal(unidade.nome, barbearia.nome);
        assert.equal(unidade.endereco, 'Av. das Palmeiras, 125 - Centro, Santarém - PA');
        assert.equal(autenticado.usuario.email, novo.email);
        assert.equal(await db.usuario.count({ where: { email: novo.email, barbeariaId: autenticado.usuario.barbeariaId } }), 1);
        console.log('PASS HTTP: novo ADMIN recebe 202, verificação é chamada e login retorna 200 com a barbearia correta.');
      } finally {
        EmailService.enviarCodigoVerificacao = enviarOriginal;
      }
    } finally {
      await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
    }
    console.log('PASS PostgreSQL: concorrência real, um ADMIN/uma barbearia, resposta 409, cliente com mesmo email e login preservado.');
  } finally {
    // Somente fixtures com nome aleatório exclusivo deste teste, em postgres-dev.
    await db.barbearia.deleteMany({ where: { nome: { in: [`Barbearia do ${nome}`, `Estúdio ${nome}`] } } });
    assert.equal(await db.usuario.count({ where: { email } }), 0);
    assert.equal(await db.barbearia.count({ where: { nome: `Barbearia do ${nome}` } }), 0);
    console.log('PASS limpeza: nenhuma fixture remanescente.');
    await db.$disconnect();
    const { prisma } = await import('../src/lib/prisma');
    await prisma.$disconnect();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
