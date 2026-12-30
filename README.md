# Biblioteca Digital

Repositório do site e backend da Biblioteca Digital.

## Arquivos
- `index.html`: vitrine pública e catálogo.
- `admin-apis.html`: painel de gerenciamento das integrações.
- `server.js`: servidor Node.js/Express e rotas da Central de APIs.
- `products.json`: catálogo público de e-books.

## Executar
Requer Node.js 20 ou superior.

```bash
npm install
API_ADMIN_TOKEN='crie-um-token-forte' npm start
```

Abra `/admin-apis.html` para gerenciar integrações e `/health` para verificar o servidor.

## Hospedagem
GitHub armazena o código, mas não executa o backend Node.js. Conecte este repositório a um serviço Node.js, como Render, com `npm install` no Build Command e `npm start` no Start Command.
Configure `API_ADMIN_TOKEN` como variável secreta e use disco persistente com `DATA_FILE=/var/data/apis.json` para manter as integrações após reinicializações.

Não coloque tokens, chaves privadas ou arquivos `.env` no GitHub. A integração de cada gateway de pagamento ou webhook precisa de configuração e validação próprias.