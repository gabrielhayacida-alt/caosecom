# Melhorias pendentes para lancamento

## Precisa de decisao ou servico externo

- Pagamento real: integrar Stripe, Shopify, Mercado Pago, PayPal ou outro provedor antes de aceitar pedidos reais.
- Frete real: conectar tabela de frete, transportadora ou regra oficial de entrega.
- Autenticacao forte: mover login de cliente/admin para backend com sessao segura, HTTPS e senhas com bcrypt/argon2. A trava atual do admin e apenas uma protecao simples de desenvolvimento.
- Imagens em producao: gerar WebP/AVIF, tamanhos responsivos e hospedar imagens em storage/CDN. Hoje as imagens de produto ainda sao grandes.
- Upload de produtos: trocar imagens salvas como base64 por upload em storage, para o banco/localStorage nao ficar pesado.
- E-mail real: preencher SMTP_HOST, SMTP_USER, SMTP_PASS e SMTP_FROM no `.env` para envio de carrinho abandonado e mensagens.
- Deploy: publicar em um dominio com HTTPS e configurar `ALLOWED_ORIGIN` com o dominio real.
- Privacidade: adicionar politica de privacidade e aviso de uso de e-mail/cupom antes de campanhas reais.
- Analytics: adicionar medicao de visitas, conversao, cliques no checkout e abandono de carrinho.

## Melhorias futuras no proprio site

- Criar pagina de sucesso apos checkout, com numero do pedido e resumo.
- Mostrar estados de estoque baixo/esgotado com mais destaque.
- Adicionar guia de medidas nas paginas de produto.
- Padronizar idioma do site inteiro, escolhendo PT-BR, ingles ou japones como principal.
- Separar dados mockados de dados reais no painel admin.
- Adicionar confirmacao antes de excluir produtos/promocoes no admin.
