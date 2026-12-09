# Arquitetura do Geo_Explorer_INDE

O PRD em `src/docs/PRD.md` define o produto; `agents.md` define as regras de trabalho. Este documento distingue código existente, organização planejada e lacunas conhecidas. A documentação descreve limitações existentes sem autorizar sua reprodução.

## Tecnologias e escopo

A preparação de implantação de 09/12/2026 usa `adapter-vercel` e Node.js 24. `vite.config.ts` define CSP e duração máxima de 90 segundos; `vercel.json` define comandos de instalação/build e cabeçalhos de borda. `hooks.server.ts` complementa os cabeçalhos nas respostas da aplicação, sem substituir o sandbox do proxy. `inde/catalogo.server.ts` compartilha cache, validação, leitura limitada e contenção das duas rotas de catálogo. Contadores são locais à instância; proteção distribuída e verificações do projeto Vercel permanecem operacionais. Atividades, evidências e alerta residual de build: [deployment.md](deployment.md).

SvelteKit, Svelte, TypeScript, Tailwind CSS, shadcn-svelte, lucide-svelte e OpenLayers, nas versões de `package.json` e `package-lock.json`. WMS e WFS são integrados. WCS é uma possibilidade. Consulta por ponto está integrada: GetFeatureInfo WMS e identificação local WFS.

## Consulta de informações WMS e WFS

O botão de informação no canto superior direito ativa o modo de consulta. `components/openlayers/map/ConsultaInformacoes.svelte` escuta `singleclick`, apresenta resultados por camada, protocolo e origem e mantém modo, painel e cancelamento como estado local do componente. Cada camada apresenta uma tabela com atributos nas colunas e uma linha de valores por feição. `map/tabelaAtributos.ts` alinha os campos pela ordem de sua primeira ocorrência, preserva nomes repetidos e preenche campos ausentes com “—”. O painel tem até 720 px e cada tabela oferece rolagem horizontal; uma ação com ResizeObserver habilita foco para rolagem por teclado somente quando há transbordamento e descarta o observador ao desmontar. Cabeçalhos acessíveis, linhas alternadas e escape dos valores são preservados. Nenhum estado dessa interação é global. O usuário fecha o painel ou desativa o botão para encerrar. Recolher o painel de descoberta não desativa a consulta.

`ogc/informacoes.ts` seleciona formatos anunciados e transforma respostas em atributos de texto. Na inclusão WMS, `camadas/selecionadas.ts` guarda endpoint GET e INFO_FORMAT somente se a camada for queryable (incluindo herança) e anunciar GetFeatureInfo compatível. `map/consultaWMS.ts` usa ImageWMS para construir a URL segundo versão, projeção, resolução, coordenada e estilo, incluindo a ordem dos eixos e I/J ou X/Y. O endpoint de consulta pode ser diferente do endpoint GetMap. JSON, XML/GML, HTML e texto são interpretados como dados; scripts e elementos ativos nunca são inseridos no documento. Exceções OGC e respostas malformadas aparecem como falha localizada, preservando a seleção.

WFS usa `forEachFeatureAtPixel`, com tolerância de seis pixels, nas camadas vetoriais selecionadas. A detecção contempla VectorLayer e VectorImageLayer, geometrias sobrepostas e pontos, linhas e polígonos conforme desenhados. Atributos e identificador são extraídos da feição, omitindo a propriedade geométrica. Não há novo GetFeature. O painel informa que só consulta feições já carregadas; filtros, limites, carregamento pendente e dados parciais restringem a consulta local.

Um novo clique aborta o anterior. Fechar/desativar, remover/reordenar a seleção ou desmontar a tela aborta os pedidos e descarta respostas antigas. WMS usa até três pedidos simultâneos, prazo de 20 segundos por camada e FEATURE_COUNT=10, com indicação desse limite no painel. `request/get.ts` mantém a alternativa pelo proxy em falhas de rede. O proxy autoriza GetFeatureInfo apenas nos hosts WMS existentes, com LAYERS, QUERY_LAYERS e INFO_FORMAT explícitos e sem duplicação; mantém DNS público, limites e bloqueio de redirecionamentos.

Referências: [GetFeatureInfo WMS 1.3.0](https://docs.ogc.org/is/06-042/06-042.pdf), [WMS 1.1.1](https://cite.ogc.org/teamengine/about/wms11/1.1.1/site/OGCTestData/wms/1.1.1/spec/wms1.1.1.html) e [ImageWMS no OpenLayers](https://openlayers.org/en/latest/apidoc/module-ol_source_ImageWMS-ImageWMS.html).

## Integração WFS

`components/openlayers/map/renderizacao.ts` centraliza o limiar de camada volumosa, definido em 3.000 feições pelo responsável. `map/renderizacaoVetorial.ts` escolhe VectorLayer ou VectorImageLayer com imageRatio=1, sem mudar ordem de desenho das feições nem outros parâmetros de renderização. `MapaExplorador.svelte` considera o total anunciado e o volume efetivamente recebido. Se o volume só for conhecido depois, substitui apenas a camada por uma VectorImageLayer, reaproveitando a mesma fonte, o estilo atual e o zIndex; não reinicia GetFeature nem o progresso. A camada anterior é descartada sem destruir a fonte compartilhada, e a remoção final descarta o renderizador ativo. Durante sua permanência no mapa, a camada promovida não é rebaixada; uma remontagem escolhe novamente segundo o volume disponível.

O carregamento das geometrias é identificado em `CamadaWFS.wfs.carregando`, separado da contagem por hits. A inclusão o inicia; o renderizador o conclui após interpretar e adicionar as feições. Selecionadas e aviso no mapa usam esse mesmo estado. Falha ou remoção retiram a entrada e a indicação, e a remontagem do mapa reinicia o carregamento.

`CamadaWFS.wfs.recebidas` guarda quantas feições já entraram na fonte vetorial. `components/openlayers/selectLayers/progresso.ts` calcula o percentual pelo total atual, e `ProgressoWFS.svelte` apresenta barra nativa acessível e texto nas selecionadas e no mapa. Ao criar uma nova fonte, o progresso volta a zero, mesmo se a carga anterior foi interrompida. Para WFS 2.0.x com total conhecido superior a 1.000 no início, `map/carregadores.ts` solicita páginas sequenciais de até 1.000 com COUNT/STARTINDEX e entrega cada lote ao mapa antes de buscar o próximo. Páginas vazias ou repetidas encerram a leitura com aviso parcial; IDs disponíveis evitam duplicação. Versões antigas e totais pequenos/desconhecidos preservam uma única requisição. O transporte e as regras do proxy não foram alterados.

`camadas/estiloVetorial.ts` define a configuração de cores, tipo de linha e preenchimento, sem dependência de OpenLayers. `camadas/selecionadas.ts` atualiza a entrada WFS por substituição, preservando estilo durante atualizações da quantidade e do carregamento. `EstiloCamadaWFS.svelte` edita esses valores nas selecionadas. `components/openlayers/estiloVetorial.ts` converte a configuração em Style/Stroke/Fill e símbolo de ponto; `MapaExplorador.svelte` aplica alterações à camada vetorial existente, sem novo GetFeature. Os valores permanecem na sessão enquanto a camada estiver selecionada.

Na descoberta, `ogc/wfs/descoberta.ts` também normaliza MetadataURL de cada FeatureType, aceitando endereços anunciados como xlink:href ou texto e resolvendo referências relativas. `DescobertaWFS.svelte` oferece o ícone de metadados somente para uma URL HTTP(S) válida e usa o mesmo link interno `/metadado` do WMS, em nova aba.

O incremento aprovado em 07/10/2026 reutiliza o catálogo adaptado já carregado em `/visualizador/ol`. `DescobertaWFS.svelte` oferece seleção, URL manual, busca e listagem explícita. `ogc/wfs/descoberta.ts` interpreta GetCapabilities, endpoint GET e formatos, constrói GetFeature e lê contagens XML por hits. A fila executa até três contagens com spinner individual e cancelamento ao mudar de serviço. Falha de contagem não bloqueia inclusão.

`camadas/selecionadas.ts` inclui e atualiza entradas `CamadaWFS` na mesma lista de WMS. O ID combina protocolo, serviço e FeatureType; nenhuma instância OpenLayers entra no estado de domínio. `MapaExplorador.svelte` reconcilia ImageLayer/ImageWMS e VectorLayer/VectorSource. `map/carregadores.ts` usa o transporte compartilhado e lê GeoJSON anunciado ou GML padrão, solicita EPSG:4326 e converte para EPSG:3857. A quantidade recebida fica na entrada compartilhada; o aviso de parcialidade e a barra usam esse mesmo valor e o total atual da seleção, funcionando em ambas as ordens de chegada. `CamadaSelecionada.svelte` aceita ambos os tipos, apresenta origem e total WFS, e reserva legenda para WMS. O proxy tem allowlist WFS própria formada por wfsGetCapabilities, aceitando GetCapabilities, GetFeature e DescribeFeatureType de leitura. Demais proteções são preservadas.

Detalhes, compatibilidade, limitações de volume e evidências estão em [implementacao-wfs.md](implementacao-wfs.md). A paginação automática fica restrita ao caso WFS 2.0.x descrito acima; total anunciado e quantidade recebida podem diferir. Não se presume completude de um GetFeature.

## Estrutura existente

| Área | Responsabilidade |
| --- | --- |
| `src/routes/` | Páginas, composição e endpoints SvelteKit. |
| `src/routes/api/inde/` | Catálogo da INDE e adaptação do IBGE por departamento. |
| `src/routes/api/get/` | Proxy de transporte HTTP. |
| `src/lib/inde/catalogos.ts` | Validação e normalização da lista de catálogos WMS. |
| `src/lib/ogc/wms/` | Modelos e parsing WMS; `descoberta.ts` é o caminho comum de parsing, listagem e filtro; a entrada de parsing em `wmsCapabilities.ts` delega a esse caminho. |
| `src/lib/metadata/` | Construção do link interno para leitura do registro anunciado em MetadataURL. |
| `src/lib/request/` | Transporte HTTP compartilhado, timeout e alternativa pelo proxy. |
| `src/lib/shared/` | Somente objetos de estado reativo global (Universal reactivity), incluindo `mapper_ol` e `layerManager.selectedLayers`. |
| `src/lib/camadas/` | Ações da seleção, ordenação e configuração de estilo independentes do renderizador. |
| `src/lib/types/` | Contratos de camadas selecionadas WMS/WFS. |
| `src/lib/components/openlayers/` | Apresentação e adaptação cartográfica. |
| `tests/e2e/` | Cenários Playwright com respostas HTTP simuladas. |

O parser ISO usado por `MetadataViewer.svelte` permanece nesse componente nesta etapa. Os parsers que usam DOMParser dependem de ambiente com DOM e não devem ser importados por endpoints server-side.

## Limite de responsabilidade de shared

`src/lib/shared/` guarda somente os objetos reativos globais definidos com runes em módulos `.svelte.ts`. A reatividade pode ser consumida fora de componentes (Universal reactivity); isso não torna a pasta um destino para todo código reutilizável. Os tipos necessários aos objetos são importados de seus módulos de responsabilidade.

Funções puras, constantes de configuração, contratos e ações que leem ou alteram esses objetos ficam fora de `shared`:

- `types/camadas.ts` define os contratos da seleção WMS/WFS.
- `camadas/selecionadas.ts` aplica inclusão, remoção, estilo e atualizações à única lista reativa; `camadas/ordenacao.ts` calcula a ordem sem mutação; `camadas/estiloVetorial.ts` define a configuração de estilo sem importar OpenLayers.
- `components/openlayers/selectLayers/progresso.ts` calcula o percentual de apresentação. A reatividade é estabelecida pelo `$derived` em `ProgressoWFS.svelte`, não pela função pura `percentualFeicoes`.
- `components/openlayers/map/renderizacao.ts` define o critério de volume usado pela adaptação cartográfica.
- `ogc/records.ts` contém as ações sobre os registros de processamento; o objeto `csvRecords` permanece em `shared/ogc/records.svelte.ts`.

As ações importam o estado; os módulos de estado não importam ações nem componentes. A reorganização preserva a mesma instância de estado, os cálculos e o comportamento da interface, sem alterar o escopo do PRD.

## Rotas e estado atual

| Rota | Situação observada |
| --- | --- |
| `/` | Home com apresentação do produto e acesso ao visualizador; cabeçalho compartilhado oferece somente Home e Visualizador. |
| `/visualizador/ol` | Lista única de catálogos, URL GetCapabilities editável, botão compacto de consulta, busca e linhas compactas; inclui camadas no mapa e no painel compartilhado de selecionadas. |
| `/metadado?link=...` | Apresenta o registro ISO anunciado em MetadataURL por meio de `MetadataViewer.svelte`, com acesso ao endereço original quando a leitura falha. |
| `/api/inde/catalogos-servicos` | Catálogo geral da INDE sem desdobramento do IBGE. |
| `/api/inde/catalogos-servicos/ibge` | Fonte obrigatória do visualizador: mantém demais instituições e desdobra IBGE em CGMAT, CCAR, CGED, CGEO, CETE, CMA/CREN, BDIA e PNADC. |
| `/api/get?url=...` | Proxy usado como alternativa de transporte. |

`MapaExplorador.svelte` inicializa e descarta o mapa OpenLayers no navegador. Reconcilia `layerManager.selectedLayers` com objetos cartográficos mantidos em um índice local do renderizador. `types/camadas.ts` define a união discriminada WMS/WFS: configurações obrigatórias por protocolo, sem `any` ou instâncias OpenLayers. `camadas/selecionadas.ts` centraliza inclusão, remoção e atualização da lista compartilhada. A troca de catálogo preserva a seleção; a volta pela Home reconstrói as camadas.

`map/carregadores.ts` concentra leitura WFS e carregamento de imagens WMS, incluindo cancelamento, validação do formato de imagem e liberação de URLs temporárias. O componente mantém montagem, reconciliação, estilo e avisos. Ao remover ou desmontar, são abortadas as requisições e descartadas as camadas e fontes. `map.svelte`, `facade_openlayers.ts`, `layerOL.ts`, `layerOLManager.ts` e seus consumidores legados foram removidos após conferir imports estáticos e dinâmicos: não eram alcançados pelas rotas ou pelos testes atuais. A seleção compartilhada e o índice local do renderizador permanecem separados porque representam dados e recursos com ciclos de vida diferentes.

Cada `CamadaSelecionada.svelte` oferece recolhimento individual e botões de subir e descer, mantendo título, contagem e remoção acessíveis no cabeçalho. Os detalhes usam `hidden`, preservando legenda aberta, imagem e editor de estilo durante o recolhimento. O estado local é mantido pela composição com chave por ID ao reordenar; uma nova montagem começa expandida. O carregamento de geometrias continua indicado mesmo com detalhes recolhidos.

`camadas/ordenacao.ts` calcula a troca de posição sem mutar itens ou a lista original e preserva a referência quando não há movimento válido. `moverCamada` aplica o resultado à mesma seleção compartilhada. O renderizador atualiza somente o `zIndex`: primeiro item acima dos seguintes, todos acima do mapa-base. Inclusão acrescenta ao fim da lista; remoção e remontagem recalculam os índices. Trocar a ordem não recria fontes ou requisições.

## Organização da entrega atual

A Home mantém navegação horizontal com apenas Home e Visualizador. O layout oculta o cabeçalho nas rotas do visualizador. O painel oferece Voltar para Home e Esconder painel no topo; o mapa oferece Mostrar painel quando recolhido. O painel é ocultado sem desmontar a descoberta ou o mapa, preservando estado. No celular sobrepõe o mapa; no desktop participa da largura disponível.

`SecaoExpansivel.svelte`, em `components/ui/accordion/`, usa as primitivas acessíveis Bits UI que fundamentam o Accordion shadcn-svelte. As seções WMS e Camadas selecionadas começam abertas. `DescobertaWMS.svelte`, em `components/openlayers/wms/`, recebe os dados do catálogo carregados pela página e concentra seleção, URL manual, GetCapabilities, busca, árvore e inclusão. A página compõe WMS e WFS, carrega uma vez o catálogo comum e apresenta mapa e camadas selecionadas. `ArvoreWMS.svelte` apresenta recursivamente listas aninhadas. `GrupoCamadasWMS.svelte` oferece abertura/fechamento com `aria-expanded`, pastas e recuo; não usa Accordion nos grupos internos. `AcoesCamadaWMS.svelte` oferece ações somente para nós com Name. Um único nó raiz sem Name é tratado como contêiner do serviço; grupos intermediários permanecem visíveis. `filtrarArvoreWMS` preserva ancestrais dos resultados, e a busca expande esses grupos. Nós nomeados com filhos continuam adicionáveis. A lista compartilhada de selecionadas e o transporte permanecem os mesmos.

O usuário escolhe um catálogo na lista única, que preenche a URL GetCapabilities, ou informa diretamente a URL de outro WMS. O botão de consulta aciona a leitura; selecionar ou editar não inicia a requisição. A fonte usada na leitura acompanha as camadas até a lista compartilhada, mesmo após trocar de catálogo ou limpar o campo. URLs manuais devem ser HTTP(S) e não conter credenciais. O proxy permanece restrito aos hosts autorizados pelo catálogo da INDE; um serviço externo fora dessa lista depende de acesso direto do navegador, inclusive da política CORS do servidor.

```mermaid
flowchart TB
    API[API adaptada INDE e IBGE por departamento] --> C[Lista unica de catalogos]
    C --> U[Campo URL GetCapabilities]
    E[URL manual de outro WMS] --> U
    U --> B[Botao de consulta]
    B --> HTTP[Transporte HTTP compartilhado]
    HTTP --> P[Parsing GetCapabilities]
    P --> D[Lista compacta e busca]
    D --> S[Estado compartilhado de selecionadas]
    S --> M[Adaptacao OpenLayers e GetMap]
    S --> L[Painel de camadas selecionadas]
    D --> META[Endereco MetadataURL quando disponivel]
    L --> META
    L --> LEG[Legenda do estilo]
```

### Responsabilidades e contratos

- Integração INDE normaliza catálogos e preserva departamentos e origem; não agrupa o IBGE em uma entrada única.
- O desdobramento por departamento é exclusivo do IBGE. As demais instituições mantêm a organização fornecida pela INDE.
- Domínio WMS interpreta versão, operações, camadas, estilos, MetadataURL, projeções e herança aplicável; fornece dados independentes do renderizador. Consolidar os parsers existentes em vez de duplicar regras de protocolo.
- Transporte centraliza requisições, falhas, timeout e cancelamento. Componentes não implementam proxies próprios.
- Estado compartilhado mantém a fonte única de camadas selecionadas. As entradas WMS carregam identificação estável por serviço e nome de camada, título, origem, endpoint, versão, estilo, metadados e legenda. Entradas WFS preservam tipo, FeatureType, versão, endpoint, formato anunciado, origem e quantidade quando disponível.
- A adaptação OpenLayers cria e remove objetos de mapa a partir dessa lista. Referências de OpenLayers permanecem no navegador e fora do domínio OGC; evitar proxy reativo profundo sobre instâncias do renderizador.
- Ações de inclusão e remoção atualizam mapa e lista conjuntamente; trocar o catálogo de descoberta não remove camadas selecionadas. Ao desmontar, liberar listeners e recursos; ao remontar, reconstruir camadas a partir do estado da sessão. Não há persistência após recarregar a página.
- Apresentação usa linhas compactas, ícones com nomes acessíveis e ações condicionadas aos dados disponíveis. Metadados abrem `/metadado` em nova aba; `MetadataViewer.svelte` interpreta registros ISO MD_Metadata da URL anunciada e oferece o endereço original em caso de falha. A descoberta CSW permanece fora desta entrega.

## Lacunas que precisam ser tratadas

O proxy valida hosts anunciados pelo catálogo adaptado, protocolo, credenciais e porta. `proxySeguro.ts`, exclusivo do servidor, verifica todas as respostas DNS e fixa o endereço público na conexão; não segue redirecionamentos. As requisições têm prazo de 65 segundos e limite de resposta de 4 MiB, adequado ao Vercel. A consulta ao catálogo tem prazo de 20 segundos e entrada limitada a 1 MiB. O transporte direto no navegador limita corpos a 32 MiB. Não há desativação global de TLS.

Conforme decisão do responsável, uma falha reconhecida de certificado pode gerar nova tentativa sem validação TLS apenas na conexão HTTPS com host validado pelo catálogo. DNS público, limite de resposta e bloqueio de redirecionamentos continuam obrigatórios. A exceção reduz a garantia de identidade do servidor. O proxy filtra operações WMS e leitura de metadados, impede conteúdo ativo de terceiros na origem da aplicação e mantém o catálogo de autorização em cache por cinco minutos com atualização concorrente única. Limites configuráveis de frequência e simultaneidade devolvem HTTP 429 com `Retry-After`. A configuração e a avaliação de carga estão em `src/docs/seguranca-proxy.md`.

`transporte.ts` combina cancelamento e timeout até o corpo completo. O helper `get.ts` usa o proxy somente para falhas de rede no navegador; erros HTTP não são repetidos. A URL codificada é recuperada por `searchParams.get` no servidor. GetMap e a legenda das camadas selecionadas utilizam esse transporte para carregar imagens; a legenda usa uma URL temporária local e libera seus recursos ao fechar ou desmontar o componente. Uma falha confirmada de GetMap remove a camada pela ação compartilhada `removerCamada`, sincronizando mapa, selecionadas e botão de inclusão para permitir nova tentativa. Cancelamentos por navegação ou substituição de imagem preservam a seleção; falhas de legenda também. Requisições de capabilities são canceladas ao mudar de catálogo ou desmontar a página; respostas antigas não substituem a descoberta atual.

Na inclusão inicial, GetMap usa `STYLES=` para solicitar o estilo padrão do servidor WMS; a ordem dos estilos anunciados em GetCapabilities não identifica qual é o padrão. Estilos com Name permanecem no modelo, incluindo herança. O painel de selecionadas prioriza a `LegendURL` anunciada no estilo da camada, mesmo quando a operação GetLegendGraphic também está disponível: identifica o estilo se houver uma só legenda e exige escolha explícita se houver várias. Somente na ausência de `LegendURL` utilizável a legenda é solicitada pela operação GetLegendGraphic sem o parâmetro opcional `STYLE`. A escolha da legenda não altera o estilo do GetMap nem afirma que um estilo nomeado é o padrão do mapa. Avisos de falha de GetMap desaparecem após dois segundos, independentemente da remoção automática da seleção; seus temporizadores são reiniciados por nova falha e descartados no sucesso ou desmontagem.

Na preparação de implantação de 09/12/2026, os imports legados da biblioteca de spinner ausente, os tipos opcionais de CSW e os avisos de estado inicial foram corrigidos; a verificação passou sem erros ou avisos. Não suprimir diagnósticos nem flexibilizar TypeScript estrito para contorná-los. A avaliação de sobrecarga está em `src/docs/seguranca-proxy.md`; as decisões futuras sobre volume e memória em WFS/WCS estão em `src/docs/reflexoes-dados-volumosos.md`, sem ampliar a entrega atual.

## Validação

Na preparação para Vercel de 09/12/2026, a verificação de tipos passou com zero erros e avisos; os 56 testes unitários e 86 cenários Playwright passaram. O build gerou a Function Node.js 24. As evidências, as conferências remotas pendentes e o alerta transitivo de build estão em [deployment.md](deployment.md). Os resultados abaixo registram incrementos anteriores.

Na consulta por ponto de 09/12/2026, passaram 48 testes unitários e os 84 cenários Playwright, incluindo 17 novos de consulta. Os testes cobrem versões WMS, parâmetros de pixel e BBOX, herança, formatos, respostas vazias/malformadas, exceções, atributos seguros, detecção local WFS, sobreposições, renderização volumosa, cancelamento, remoção e timeout. O build passou. Naquela validação, o check ainda apresentava 26 erros e dois avisos legados em cinco arquivos, sem novos diagnósticos. Capturas de desktop e celular foram inspecionadas; a revisão independente terminou sem pendências. Os testes usam serviços simulados, sem validar a disponibilidade dos serviços públicos reais. Os testes novos foram executados antes da implementação; os ajustes do parser HTML também tiveram falha reproduzida antes da correção.

Playwright está configurado em `playwright.config.ts`, com navegador local e cenários em `tests/e2e/`, usando fixtures XML e imagens. Há scripts `test`, `test:e2e` e `test:e2e:install`; não há script de lint. Testes unitários exercitam catálogo, transporte e política de destinos e certificados. A suíte de interface cobre o fluxo revisado e variantes WMS 1.1.1/1.3.0.

No incremento de painel e árvore de 7 de outubro, os 19 cenários Playwright e os oito testes unitários passaram. O servidor dos testes compila e inicia `vite preview`, para evitar interferência de recargas do ambiente de desenvolvimento. A compilação de produção passou, e naquela ocasião a verificação de tipos ainda apresentava os diagnósticos legados. A inspeção visual inclui desktop e celular.

A verificação inicial encontrou 178 erros e 15 avisos em 38 arquivos. Antes da consolidação de OpenLayers, havia 96 erros e 15 avisos em 22 arquivos, concentrados em módulos legados. Naquela entrega, os oito testes unitários e os 19 cenários Playwright passaram com respostas simuladas; foram inspecionadas capturas em desktop e celular.

Na consolidação de 08/12/2026, os 20 testes unitários e os 41 cenários Playwright passaram, incluindo aviso de parcialidade com contagem tardia, remoção, legenda, GML, cancelamento e remontagem. A regressão foi confirmada pela ausência do aviso ao reproduzir a regra anterior de comparar o total somente no término do GetFeature. A geração de produção passou. O `check` apresenta 26 erros e dois avisos em cinco arquivos fora da mudança: cartões legados WMS/WCS com dependência ausente, cartões de camada com aviso reativo e parser CSW com tipagem incompleta. Não há diagnóstico nos contratos, carregadores ou consumidores migrados; isso não equivale a uma aprovação global de tipos. As respostas externas são fixtures, sem comprovação da disponibilidade dos endpoints públicos.

Cada incremento começa por teste relevante com falha esperada e termina com nova execução, `npm run check` e, para integrações, `npm run build`. Validar o mapa e a interface em desktop e celular. Estado futuro e lacunas não devem ser apresentados como funcionalidades concluídas.

No incremento de organização das selecionadas de 08/12/2026, passaram 22 testes unitários e 44 cenários Playwright. Os cenários novos verificam recolhimento WMS/WFS, preservação de legenda e estilo, operação por teclado e em celular, remoção de item recolhido, ordenação entre protocolos e sobreposição por comparação de pixels, sem novo GetFeature ao reordenar. A ordem também foi verificada no retorno pela Home. O build passou e o `check` manteve os mesmos 26 erros e dois avisos fora dos módulos alterados. A revisão independente não encontrou pendências.

### Filtros WFS 2.0

Esta seção descreve os filtros existentes, incluindo a revisão visual de 08/12/2026.

`wfs/FiltrosWFS.svelte` abre um diálogo modal nativo por FeatureType, com abas Retângulo envolvente, Atributos e Relação espacial e limite comum. A abertura consulta o esquema pelo endpoint DescribeFeatureType anunciado em GetCapabilities; salvar inicia a contagem por hits com os critérios efetivos, sem baixar geometrias. A descoberta mantém opções efetivas e rascunhos separados por nome no serviço atual, inclusive quando a condição está desmarcada e não há limite. Limpar/trocar serviço descarta esses rascunhos, preservando as opções já copiadas para as selecionadas. Cancelar a edição preserva os valores salvos. O formulário aborta a consulta do esquema ao fechar e descarta respostas antigas.

`urlGetFeature` limpa parâmetros de consulta herdados e aplica COUNT, BBOX com CRS:84 explícito ou FILTER em WFS 2.0.x. BBOX e FILTER são alternativas; combinações usam FES no XML. `DescobertaWFS.svelte` centraliza contagens iniciais e recálculo ao salvar/limpar filtro em `contarFeicao`, com um pedido cancelável por FeatureType. A inclusão reaproveita a quantidade ou o estado pendente, sem repetir hits. Falha mantém total desconhecido e não impede inclusão. `mesmosFiltrosWFS` compara count, BBOX e FILTER, ignorando o rascunho; `atualizarQuantidadeWFS` só atualiza seleções com a mesma consulta efetiva, inclusive quando a contagem filtrada termina após adicionar. Pedidos substituídos são abortados e suas respostas descartadas. O total conhecido é limitado por count, e o carregador respeita o limite entre lotes e corta excedentes caso o servidor ignore COUNT. As selecionadas carregam a configuração para remontagem do mapa. Alterar filtros de uma camada incluída exige remoção e reinclusão. O transporte e o proxy permanecem os mesmos.

A linha de descoberta reserva espaço para o título e agrupa os ícones sem encolhimento. A indicação Filtros ativos fica abaixo dessa linha. A inclusão não apresenta o antigo texto temporário que disputava a largura com o título e provocava sua quebra em caracteres verticais.

Validação do incremento de filtros em 08/12/2026: 33 testes unitários e 19 cenários de interface WFS aprovados (filtros, fluxo e progresso), com serviços simulados. Inspeção das telas em desktop e celular; build aprovado. Naquela validação, o check ainda apresentava 26 erros e dois avisos legados, sem novos diagnósticos naquele incremento. A revisão independente identificou a contagem tardia com count isolado; a correção e seu teste de regressão foram incorporados. Não houve validação em serviços públicos reais.

#### Responsabilidades da revisão visual implementada

`FiltroAtributoWFS.svelte` apresenta Campo/Operador/Valor e tipos de entrada adequados; apenas a condição da aba ativa é serializada quando marcada. A navegação das abas aceita setas, Home e End. O uso comum não exige XML ou WKT.

`ogc/wfs/esquema.ts` interpreta o XSD do FeatureType solicitado: tipos complexos locais, herança local, atributos simples reconhecidos e propriedades geométricas GML. Não segue imports remotos; rejeita DTD, XML inválido, tipo ausente ou referências circulares. Não é um validador XSD completo. `ogc/wfs/filtros.ts` mantém modelos independentes do renderizador, valida valores e coordenadas e gera FES 2.0/GML com escape e namespaces explícitos. `descoberta.ts` lê operadores anunciados e monta DescribeFeatureType sem herdar filtros/limites de GetFeature. Falhas do esquema são localizadas, com nova tentativa e retângulo/count preservados.

`MapaFiltroWFS.svelte` gerencia mapa, fonte e interação Draw para retângulo, polígono e ponto. Converte EPSG:3857 para longitude/latitude e devolve somente coordenadas ao formulário; BBOX e GML usam CRS:84 explícito. Ao trocar de aba ou fechar, descarta recursos e observador de tamanho. Coordenadas digitadas também atualizam o retângulo; a ação Navegar no mapa dá foco para navegação por teclado. O estado do filtro não contém instâncias OpenLayers. O mapa de consulta continua consumindo a única lista compartilhada de selecionadas.

`proxyControles.ts` admite DescribeFeatureType somente como leitura WFS com TYPENAME/TYPENAMES explícito, rejeitando parâmetros ambíguos. Reutiliza autorização de hosts WFS, DNS público, bloqueio de redirecionamentos, limites e tratamento TLS existentes. Os testes da rota verificam preservação de esquema/Content-Type e recusa de host autorizado apenas para WMS.
