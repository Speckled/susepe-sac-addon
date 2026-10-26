# Chrome Web Store Listing — SAC24 Assistente

> Last Updated: 2026-10-03

## Store Listing

**Extension Name** [REQUIRED]
SAC24 Assistente

**Short Description** [REQUIRED]
Extração e sincronização assistida de dados do SAC24 com planilhas Google e resolução de monitoramento eletrônico.

**Detailed Description** [REQUIRED]
O SAC24 Assistente é uma ferramenta para servidores e operadores autorizados de monitoramento eletrônico que utilizam a plataforma SAC24.

A extensão funciona em um painel lateral integrado ao navegador, permitindo acompanhar o sistema SAC24 enquanto realiza a extração e a resolução de ocorrências de forma organizada e segura.

Principais Recursos:
- Extração de histórico de violações com filtros por período, tipos de alarme, região, estabelecimento e duração.
- Extração de eventos suspeitos (jammers) com filtros de região, categorias e status de tratamento.
- Sincronização direta com a sua planilha Google ("sac-addon-sheet"), organizando os dados automaticamente nas abas Violações e Jammers.
- Resolução simplificada de violações e jammers diretamente pela planilha, com justificativas e notificações automatizadas no SAC24.
- Proteção contra duplicidade e limites de tempo para evitar ações repetidas no sistema.

Como Usar:
1. Abra o painel lateral clicando no ícone da extensão.
2. Conecte sua Conta Google para autorizar o acesso à sua planilha de trabalho.
3. Acesse a plataforma SAC24 normalmente em sua aba do navegador.
4. Selecione a operação desejada no painel lateral e execute.
5. Para resoluções, preencha as colunas de solução ou procedência na sua planilha e dispare a resolução pelo painel.

Privacidade e Segurança:
A extensão não armazena nem transmite senhas ou cookies de sessão para servidores externos. Todo o processamento é executado localmente no navegador e os dados são sincronizados exclusivamente com a planilha Google do próprio usuário autorizado.

**Category** [REQUIRED]
Produtividade (Productivity)

**Single Purpose** [REQUIRED]
Auxiliar operadores autorizados a extrair dados de monitoramento do SAC24 para planilhas Google e executar ações de resolução de eventos.

**Primary Language** [REQUIRED]
Português (Brasil)

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|---|---|---|---|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Created | `icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 or 640×400 | ⬜ Not created | `store-assets/screenshot-1.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 or 640×400 | ⬜ Not created | `store-assets/screenshot-2.png` |
| Screenshot 3 [RECOMMENDED] | 1280×800 or 640×400 | ⬜ Not created | `store-assets/screenshot-3.png` |
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | `store-assets/promo-small.png` |
| Marquee Promo Tile | 1400×560 | ⬜ Not created | `store-assets/promo-marquee.png` |

### Screenshot Notes
- **Screenshot 1**: Painel lateral aberto exibindo o status da sessão SAC24 e conexão com o Google Sheets.
- **Screenshot 2**: Acordeão de Extração de Violações com filtros de data, tipo de alarme e duração.
- **Screenshot 3**: Planilha Google preenchida com as abas `Violações` e `Jammers` e dropdowns de validação.

## Permissions Justification

| Permission | Type | Justification |
|---|---|---|
| `identity` | permissions | Necessária para autenticar o operador via Google OAuth 2.0 e autorizar o acesso à planilha Google Sheets de destino. |
| `sidePanel` | permissions | Necessária para exibir a interface de operação em um painel lateral nativo do Chrome, mantendo o console do SAC24 visível e acessível. |
| `storage` | permissions | Necessária para registrar localmente (`chrome.storage.local`) os identificadores de etapas concluídas no SAC24, garantindo a idempotência e impedindo ações duplicadas. |
| `scripting` | permissions | Necessária para inspecionar de forma não mutável o estado da sessão no SAC24 na aba ativa. |
| `tabs` | permissions | Necessária para verificar se a aba ativa pertence ao domínio `rs.sac24.com.br` e confirmar a autenticação do operador no sistema. |
| `https://rs.sac24.com.br/*` | host_permissions | Necessária para consultar dados de violações e jammers e submeter resoluções através da sessão autenticada do operador. |
| `https://*.googleapis.com/*` | host_permissions | Necessária para autenticar e gravar/ler os dados na planilha `sac-addon-sheet` no Google Sheets e Google Drive. |
| `https://sheets.googleapis.com/*` | host_permissions | Necessária para criar, ler, atualizar e gerenciar regras de validação nas planilhas de destino. |
| `https://oauth2.googleapis.com/*` | host_permissions | Necessária para obter e revogar tokens de acesso OAuth do usuário Google. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** Yes

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|---|---|---|---|---|
| Personally identifiable info (Google email/name) | Yes | Yes (Google API only) | Identificação do operador e vinculação da planilha | No |
| Authentication info (OAuth token) | Yes | Yes (Google API only) | Acesso autorizado ao Google Sheets | No |
| Website content (SAC24 monitoring data) | Yes | Yes (User's Google Sheet only) | Extração e sincronização de dados operacionais | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
`https://<your-domain-or-github-pages>/privacy-policy.html`

## Distribution

**Visibility**: Unlisted (Não listado) ou Private (Restrito a domínio / grupo de testadores)
**Regions**: Brasil (ou All regions)

## Version History

| Version | Date | Changes | Status |
|---|---|---|---|
| 0.1.0 | 2026-10-03 | Versão inicial: extração de violações e jammers, ciclo de vida de duas abas e resolução integrada no Sheets. | Draft |
