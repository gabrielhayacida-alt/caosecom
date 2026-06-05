# Banco de Dados CAOS

O site hoje funciona no navegador usando `localStorage`. Esta pasta adiciona a base para usar um Postgres real, sem backend de pagamento ainda.

## Como conectar

### Opção local já preparada

O projeto tem um PostgreSQL local portátil em `postgres-local`.

Para ligar o banco:

1. Abra `iniciar-caos-com-banco.bat`.
2. Deixe as janelas do PostgreSQL e da API abertas enquanto usa o site.
3. A conexão local já está em `.env`.

Dados locais:

- Banco: `caos_ecom`
- Usuário: `postgres`
- Senha: `caos123`
- Porta: `5433`

Para conferir as tabelas, abra `verificar-banco-caos.bat`.

### Opção com banco online

1. Crie um banco Postgres em Supabase, Neon, Railway, Render ou outro provedor.
2. Abra o painel SQL do provedor e rode o arquivo `database/schema.sql`.
3. Copie `.env.example` para `.env`.
4. Troque `DATABASE_URL` pela URL real do seu Postgres.
5. Instale o driver do banco:

```bash
npm install pg
```

6. Rode a API:

```bash
npm run api
```

A API ficará em `http://127.0.0.1:8787`.

## O que fica salvo

- Produtos
- Fotos dos produtos
- Estoque por tamanho
- Clientes
- Carrinho por cliente
- Pedidos
- Emails que pegaram cupom de desconto

## Importante

O arquivo `server/api-server.mjs` ainda é uma API simples para desenvolvimento. A senha usa hash simples apenas para simular login local. Antes de vender de verdade, conecte autenticação real com Supabase Auth, Firebase, Shopify Customer Accounts ou um backend próprio com bcrypt/argon2.
