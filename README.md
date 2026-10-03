# SAC24 Assistente

Extensão Chrome Manifest V3 com painel lateral em Vue 3. O primeiro milestone usa serviços simulados para validar a interface e os contratos antes da integração com Google OAuth, Google Sheets e SAC24.

## Desenvolvimento

Requisitos: Node.js 20.19+ ou 22.12+ e npm.

```bash
npm install
npm run dev
```

O servidor Vite serve a interface para desenvolvimento visual. APIs específicas da extensão só ficam disponíveis na versão carregada pelo Chrome.

## Gerar e carregar no Chrome

```bash
npm run build
```

1. Abra `chrome://extensions`.
2. Ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação**.
4. Selecione a pasta `addon/dist`.
5. Clique no ícone **SAC24 Assistente** para abrir o painel lateral.

O `manifest.json` e o service worker são copiados de `public/` para `dist/` durante o build.

## Identidade fixa e OAuth

O `manifest.json` contém uma chave pública fixa para manter a mesma identidade durante o desenvolvimento e os testes do OAuth:

```text
igiaibiafbkhjaigcojldfcngkpnkbpd
```

Use esse valor como **ID do item** ao criar o cliente OAuth do tipo **Extensão do Chrome** no Google Cloud Console. A chave no manifesto é pública e não é uma credencial secreta.

Não altere o campo `key` depois de configurar o cliente OAuth, pois qualquer mudança gera outro ID. Antes da publicação, confirme o ID atribuído ao item no Chrome Web Store e configure um cliente OAuth de produção para esse ID caso ele seja diferente do ID de desenvolvimento.

## Verificação

```bash
npm run test
npm run typecheck
npm run build
```

## Escopo atual

- Interface integralmente em PT-BR.
- Autenticação Google real com `chrome.identity` quando executada como extensão instalada.
- Restauração silenciosa da sessão Google e revogação do token no logout.
- Autenticação simulada somente na visualização independente pelo Vite ou por `file://`.
- Estados simulados da sessão SAC24 e da planilha `sac-addon-sheet`.
- Operações simuladas de Extração de Violações e Extração de Jammers.
- Filtros de período preenchidos com os últimos sete dias, tipos de violação e histórico.
- Filtros de região, estabelecimento, tipo de suspeita e status de tratamento para jammers.
- Catálogo fixo de estabelecimentos validado no SAC24; a seleção de região limita os estabelecimentos disponíveis.
- Contrato plano de violações compatível com `ViolationCsvRecord` do protótipo.
- Nenhuma autenticação, extração ou escrita real é executada neste milestone.
