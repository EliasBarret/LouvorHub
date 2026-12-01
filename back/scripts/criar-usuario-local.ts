import * as bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

// Cria (ou redefine a senha de) um usuário de teste para o login local de desenvolvimento.
// Uso: npm run dev:usuario-local

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

function fail(mensagem: string): never {
  console.error(`✖ ${mensagem}`);
  process.exit(1);
}

function isLocalDatabase(connectionString: string): boolean {
  try {
    return LOCAL_HOSTS.includes(new URL(connectionString).hostname);
  } catch {
    return false;
  }
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  const email = process.env.LOCAL_LOGIN_EMAIL?.trim().toLowerCase();
  const senha = process.env.LOCAL_LOGIN_SENHA;

  if (process.env.NODE_ENV === 'production') fail('Não execute em produção.');
  if (!connectionString) fail('DATABASE_URL não está definida.');
  if (!isLocalDatabase(connectionString)) {
    fail(
      'DATABASE_URL precisa apontar para localhost. Este script não roda em bancos remotos.',
    );
  }
  if (!email) fail('Defina LOCAL_LOGIN_EMAIL.');
  if (!senha || senha.length < 6)
    fail('Defina LOCAL_LOGIN_SENHA com no mínimo 6 caracteres.');

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    const senhaHash = await bcrypt.hash(senha, 10);
    await prisma.usuario.upsert({
      where: { email },
      update: {
        senhaHash,
        emailVerificado: true,
        tokenVerificacao: null,
        tokenExpiracao: null,
      },
      create: {
        nome: 'Usuário de Teste',
        email,
        senhaHash,
        emailVerificado: true,
      },
    });
    console.log(`✔ Usuário de teste pronto: ${email}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) =>
  fail(error instanceof Error ? error.message : String(error)),
);
