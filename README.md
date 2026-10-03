# SAC24 Assistente

Extensão Chrome Manifest V3 com painel lateral em Vue 3 para extrair dados do SAC24, mantê-los no Google Sheets e executar ações de resolução.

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

## Fluxo da planilha

O add-on gerencia somente as abas `Violações` e `Jammers` da planilha `sac-addon-sheet`. Outras abas são ignoradas.

- **Inicialização e cabeçalhos incompatíveis**: Durante a conexão ou preparação, se uma aba gerenciada não existir, ela é criada com o esquema esperado e regras de dropdown. Se a aba contiver um cabeçalho diferente do esperado, células extras/obsoletas, ou linhas de dados sem cabeçalho, todos os valores da aba são reinicializados (limpos), o cabeçalho correto é gravado e as regras de dropdown são reinstaladas, preservando a identidade da aba (sem recriar a guia). Cabeçalhos compatíveis preservam os dados existentes.
- **Limpeza e dropdowns**: Cada extração e a limpeza via `SpreadsheetService.clear(spreadsheetId)` limpam apenas as linhas de dados das abas gerenciadas (`Violações` e `Jammers`), preservando cabeçalhos válidos e abas não relacionadas. Toda limpeza reaplica obrigatoriamente as regras de validação suspensas (dropdowns de `Solução` em `Violações` e de `Procedência` em `Jammers`), mesmo quando a área de dados já estiver vazia. Se uma aba acabou de ser reinicializada por cabeçalho incompatível, a extração reaproveita a preparação e não executa uma segunda limpeza ou aplicação duplicada de dropdowns.
- **Instruções de resolução**:
  - Para resolver violações, preencha as colunas `Solução` e `Descrição` diretamente em `Violações` e execute a resolução.
  - Para resolver jammers, preencha as colunas `Procedência` e `Justificativa` diretamente em `Jammers` e execute a resolução.
- **Ciclo de vida da coluna `Message` e retentativas**:
  - Qualquer linha com a coluna `Message` preenchida (seja com erro, `Success` ou `Checagem Manual`) é ignorada pelo add-on e seu conteúdo é preservado exatamente como está.
  - Para tentar novamente uma linha com erro ou timeout, o operador deve **limpar manualmente** o conteúdo da célula `Message` na planilha. Alterar apenas as instruções de resolução não torna a linha elegível.
  - O resultado `Checagem Manual` indica que a requisição de escrita ou a consulta de tarefa do SAC24 atingiu o tempo limite de 15 segundos. Antes de limpar a mensagem para uma nova tentativa, o operador deve **verificar manualmente no SAC24** se a ação foi efetivada pelo servidor.
  - Linhas com campos obrigatórios vazios ou inválidos recebem o motivo da validação na coluna `Message` e não acionam o SAC24.
  - Resoluções confirmadas recebem `Success` na coluna `Message`.
- **Journal interno de confirmação**: O histórico interno de etapas concluídas no SAC24 é mantido em armazenamento local do add-on, separado das linhas da planilha. Caso uma resolução com múltiplas etapas falhe no meio do caminho ou a gravação na planilha seja interrompida, o journal impede que etapas já confirmadas sejam repetidas no SAC24 após a mensagem ser limpa. A limpeza de dados da planilha não apaga o journal interno.

## Escopo atual

- Interface integralmente em PT-BR.
- Autenticação Google real com `chrome.identity` quando executada como extensão instalada.
- Restauração silenciosa da sessão Google e revogação do token no logout.
- Autenticação simulada somente na visualização independente pelo Vite ou por `file://`.
- Estados simulados são usados somente na visualização independente pelo Vite ou por `file://`.
- A extensão instalada conecta a planilha `sac-addon-sheet` e executa extrações e resoluções reais no SAC24.
- Filtros de período preenchidos com os últimos sete dias, tipos de violação e histórico.
- Filtros de região, estabelecimento, tipo de suspeita e status de tratamento para jammers.
- Catálogo fixo de estabelecimentos validado no SAC24; a seleção de região limita os estabelecimentos disponíveis.
- Contrato plano de violações compatível com `ViolationCsvRecord` do protótipo.
