# Implantação no Vercel

Registro de preparação realizado em 09/12/2026. Esta entrega prepara o repositório; não publica a aplicação nem configura um projeto remoto do Vercel.

## Atividades realizadas

| Área | Alteração e finalidade |
| --- | --- |
| Dependências | SvelteKit atualizado de 3.0.0 para 3.5.2 e Vite de 8.3.2 para 8.4.2, corrigindo os alertas encontrados na avaliação inicial. `package-lock.json` atualizado. |
| Hospedagem | Substituição de `adapter-auto` por `@sveltejs/adapter-vercel` 7.0.5. Runtime `nodejs24.x`, duração máxima de 90 segundos e Node.js `24.x` em `engines`. O proxy depende de DNS, HTTP e HTTPS do Node; não usar Edge. |
| Build | `vercel.json` usa `npm ci` e executa `npm run check && npm test && npm run build`. Erros de tipos ou de testes impedem a geração da implantação. O inspector de desenvolvimento foi desabilitado. |
| Disponibilidade | Corrigida a expiração de identidades ao atingir 10 mil clientes no limitador do proxy. Novos clientes voltam a ser admitidos após a expiração, sem reiniciar a instância. |
| Catálogos | Leitura server-side compartilhada em `src/lib/inde/catalogo.server.ts`, usada pelas rotas geral e adaptada. Cache de cinco minutos, uma atualização simultânea, timeout de 20 segundos, sem redirecionamentos e até 1 MiB de entrada. Dados expirados não são reutilizados após falha. O corpo de respostas não OK é cancelado. |
| Contenção dos catálogos | Ambas as rotas compartilham limite por instância: 60 chamadas/minuto/cliente, pico de 10, quatro simultâneas por cliente e oito globais. Recusas retornam 429 com `Retry-After`. Catálogo adaptado tem teto de saída de 4 MiB. O desdobramento exclusivo do IBGE foi preservado. |
| Volume | Proxy limitado a 4 MiB por resposta, abaixo dos 4,5 MB de resposta das Functions. O transporte direto no navegador limita leitura a 32 MiB e cancela o fluxo ao exceder o orçamento; contabiliza bytes efetivos mesmo sem `Content-Length`. |
| Conteúdo externo | Recursos online extraídos do XML de metadados aceitam apenas URLs absolutas HTTP(S), sem credenciais. Textos continuam escapados pelo Svelte. |
| Cabeçalhos | CSP das páginas gerenciada pelo SvelteKit, com nonce/hash para scripts internos, sem `unsafe-inline` em scripts. `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'` e `form-action 'self'`. MIME `nosniff`, enquadramento `DENY`, referência `no-referrer` e câmera/microfone/geolocalização/pagamento/USB desabilitados. HSTS por um ano em HTTPS, sem afetar subdomínios. |
| Compatibilidade visual | Imagens HTTP(S), `blob:` e `data:` e conexões HTTP(S) permanecem permitidas pela CSP para os serviços OGC. Estilos inline são necessários à integração com OpenLayers. Essa permissão não autoriza scripts externos. Em HTTPS, o navegador ainda pode bloquear conteúdo HTTP misto; a alternativa pelo proxy exige host catalogado. |
| Tipos e legado | Substituídos dois imports de spinner de uma biblioteca ausente pelo ícone já disponível. Ajustados tipos opcionais no parser CSW e derivados reativos em dois cartões. Removidos logs de URL e erro externo do cartão WMS. Atualizada a expectativa do teste da Home para o texto que já existia na interface, sem alterar a página. |

As alterações locais anteriores a esta tarefa foram preservadas. As mudanças de escopo e os critérios de aceite constam no PRD; a arquitetura descreve as novas responsabilidades.

## Contratos HTTP preservados e limites adicionados

- `/api/inde/catalogos-servicos`: retorna a lista geral como JSON.
- `/api/inde/catalogos-servicos/ibge`: retorna a lista com os oito departamentos do IBGE e preserva as demais instituições.
- Nas duas rotas, uma falha HTTP da fonte preserva seu código de erro. Corpo inválido, tamanho excessivo ou falha de transporte retornam 502 com mensagem local, sem expor a resposta externa. Excesso de uso retorna 429 e `Retry-After`.
- `/api/get`: preserva separação WMS/WFS/metadados, hosts catalogados, bloqueio de credenciais, IP literal e portas não padrão, DNS público fixado na conexão, recusa de redirecionamentos e escrita OGC. Timeout total de 65 segundos e limite de 4 MiB; excessos de tamanho resultam em erro controlado 502. Conteúdo ativo continua neutralizado com `CSP: sandbox` e `nosniff`.
- O cache dos dados do catálogo e o cache de hosts do proxy possuem cinco minutos cada. Uma alteração na fonte pode levar quase dez minutos para se refletir na autorização. Não há uso de cache expirado após falha de atualização.

## Alerta residual de dependência de build

A auditoria completa ainda identifica um pacote com severidade alta na cadeia `@sveltejs/adapter-vercel → @vercel/nft → @mapbox/node-pre-gyp → tar` (7.5.24). As versões atuais consultadas do adaptador, rastreador e consumidor ainda exigem `tar` 7. `npm audit fix` não resolveu essa cadeia.

Uma substituição transitiva por `tar` 8 foi avaliada e removida após a revisão independente identificar incompatibilidade: `node-pre-gyp` espera um fluxo em `tar.extract()`, enquanto a versão 8 retorna uma promessa. Não manter um override incompatível apenas para eliminar o alerta.

O fluxo de build inspecionado usa o rastreador de dependências para localizar binários; não identificamos chamadas aos comandos de instalação, empacotamento ou extração de TAR do `node-pre-gyp`. Não foi identificado acesso às rotinas vulneráveis pelas rotas da aplicação. Isso delimita o risco observado, sem provar ausência absoluta de exploração. Executar builds somente em ambiente isolado, de código revisado, sem arquivos TAR fornecidos por usuários. Atualizar a cadeia quando os mantenedores publicarem uma correção compatível. Uma política que exija auditoria completa sem alertas continua bloqueada por essa dependência.

`npm audit --omit=dev` é informado separadamente e não substitui a auditoria completa: SvelteKit consta em `devDependencies`, mas gera código executado em produção.

## Preparar o projeto no Vercel

1. Importar o repositório, selecionar **SvelteKit** e usar a raiz do projeto. Selecionar Node.js 24; manter os comandos de `vercel.json` e a saída definida pelo adaptador, sem apontar para um diretório estático `build`.
2. Usar Fluid Compute e confirmar suporte a `maxDuration: 90` no plano contratado. A duração precisa comportar o prazo do proxy e a finalização da resposta. Não reduzir o prazo da Function abaixo do timeout da aplicação.
3. Criar primeiro uma implantação Preview com acesso restrito. Configurar domínio e HTTPS antes de publicar em Production. O Vercel fornece o certificado do domínio; os cabeçalhos estão em `vercel.json` para a borda e no hook para respostas da aplicação. CSP é gerada pelo SvelteKit e não deve ser substituída por um cabeçalho fixo na plataforma.
4. No Firewall do projeto, configurar contenção distribuída para `/api/get`, `/api/inde/catalogos-servicos` e `/api/inde/catalogos-servicos/ibge`. Começar com a política local de 60 chamadas/minuto/IP e ajustar com tráfego simulado e navegação com várias camadas. Confirmar disponibilidade do recurso no plano, comportamento 429, exceções necessárias e limites de custo/uso. Esta configuração de conta não é criada por `vercel.json`.
5. Validar que `getClientAddress()` diferencia clientes reais atrás da infraestrutura do Vercel. Não trocar pela leitura direta de `X-Forwarded-For` fornecido pelo visitante. Usuários na mesma rede podem compartilhar IP.
6. Configurar métricas e alertas de 429, 502/504, duração, memória, invocações e custos. Não registrar URLs completas com parâmetros sensíveis, tokens nem respostas externas. Testar reversão para uma implantação anterior.

### Variáveis de ambiente opcionais

O projeto não exige segredo de aplicação para os catálogos públicos. As seguintes variáveis ajustam apenas o proxy; valores ausentes ou inválidos usam os padrões. Manter valores conservadores até medir o ambiente.

| Variável | Padrão |
| --- | --- |
| `PROXY_REQUISICOES_POR_MINUTO` | 60 |
| `PROXY_PICO` | 10 |
| `PROXY_SIMULTANEAS_CLIENTE` | 4 |
| `PROXY_SIMULTANEAS_GLOBAIS` | 8 |
| `PROXY_SIMULTANEAS_HOST` | 4 |

Os contadores e caches ficam em memória por instância e são transitórios. Escalonar Functions multiplica os limites; reinícios descartam os contadores. Eles não substituem proteção distribuída na borda. O teto de oito respostas de 4 MiB representa até 32 MiB só de conteúdo, antes de buffers, cópias, catálogo e demais custos; não é uma medição de memória.

## Validações e evidências

Os testes não acessam servidores públicos da INDE. Os cenários novos de catálogo, recuperação do limitador e limite de corpo foram executados antes da correção e falharam pelos comportamentos esperados: duas consultas concorrentes à fonte, aceitação de catálogo excessivo, recusa permanente do novo cliente e aceitação de corpo direto acima de 32 MiB. Os testes de interface verificam cabeçalhos e links inseguros com fixtures determinísticas.

| Verificação | Resultado desta entrega |
| --- | --- |
| `npm test` | 56 testes aprovados. |
| `npm run check` | Zero erros e zero avisos. |
| `npm run build` | Aprovado; gera `.vercel/output` com Function Node.js 24 e duração de 90 segundos. |
| Playwright completo | 86 cenários aprovados em 1,5 minuto, com encerramento normal e código zero. Inclui catálogo, busca, inclusão, remoção, legenda, GetFeatureInfo WMS, consulta local WFS, CSP e links de metadados. |
| `npm audit --omit=dev` | Zero vulnerabilidades reportadas. |
| `npm audit` | Um pacote transitivo de build com severidade alta (`tar`); limitação descrita acima. |
| Revisão independente | Identificou o override incompatível e o cancelamento de corpo não OK; ambos corrigidos. |

A inspeção da saída local da Function percorreu 281 arquivos e não encontrou arquivos das dependências `tar`, `@mapbox/node-pre-gyp` ou `@vercel/nft`. A configuração gerada confirma `runtime: nodejs24.x` e `maxDuration: 90`. Essa inspeção é do artefato local; a implantação remota ainda precisa ser conferida.

O cenário de links de metadados teve seu seletor acessível corrigido para considerar também a URL exibida no nome do link. Em seguida, foi reexecutado com a filtragem temporariamente removida: falhou pela presença do link `javascript:`. A proteção foi restaurada e a suíte completa passou. As primeiras tentativas restritas de Playwright não encerraram normalmente; a execução final com servidor local e Chromium autorizados terminou com sucesso.

A descoberta de consumidores externos via Postman não pôde ser realizada: a sessão CLI não está autenticada. Os contratos foram verificados pelos consumidores locais e testes existentes; não foi criado workspace externo nem publicada coleção. A validação HTTP usa fixtures locais existentes, não uma simulação Postman ou prova de disponibilidade da INDE.

### Conferências obrigatórias no Preview

- Verificar cabeçalhos HTTPS nas páginas, erros e endpoints; confirmar ausência de violações CSP ao selecionar catálogo, buscar, incluir/remover WMS e WFS, abrir legenda e consultar por ponto.
- Testar duas origens de cliente, limites 429 e recuperação após timeout/aborto. Não usar instituições públicas como alvo de carga.
- Com serviço controlado, verificar resposta de 4 MiB e recusa acima desse teto, catálogo maior que 1 MiB e falhas TLS. Medir memória e latência com 1, 4 e 8 camadas.
- Conferir o catálogo real, certificados e serviços HTTP legados. Respostas grandes que funcionam por CORS direto podem falhar pelo teto menor do proxy. Paginação WFS depende da versão e do total conhecido; não garante que toda página fique abaixo do teto de bytes.
- A exceção TLS localizada permanece conforme decisão anterior do responsável: após determinados erros de certificado, permite uma repetição HTTPS sem autenticar o certificado, somente para destino autorizado, com DNS público e sem redirecionamento. Ela reduz a garantia de identidade do servidor; registrar esse risco na aprovação operacional.

## Referências

- [Adaptador Vercel do SvelteKit](https://svelte.dev/docs/kit/adapter-vercel).
- [Configuração CSP do SvelteKit](https://svelte.dev/docs/kit/@sveltejs-kit-vite#csp).
- [Limites das Vercel Functions](https://vercel.com/docs/functions/limitations).
- [Duração das Vercel Functions](https://vercel.com/docs/functions/configuring-functions/duration).
- [Exemplo dos alertas de tar na auditoria](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4).

Nenhuma implantação remota foi realizada. Publicação pública depende das conferências do Preview, da proteção distribuída e da decisão operacional sobre o alerta residual de build.
