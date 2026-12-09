# PRD — Geo_Explorer_INDE

## Preparação de segurança para Vercel aprovada em 09/12/2026

Preparar a implantação no Vercel com runtime Node.js 24, adaptador específico e dependências sem os alertas conhecidos na revisão. Preservar os contratos de catálogo, o desdobramento exclusivo do IBGE e a consulta explícita de capacidades. Aplicar cache com atualização compartilhada, expiração sem uso de dados antigos após falha, limites de frequência e concorrência e leitura limitada dos catálogos. Corrigir a expiração de clientes no limitador. Limitar respostas do proxy a 4 MiB, abaixo do teto de resposta não transmitida em fluxo das Functions, e leitura direta no navegador a 32 MiB. Respostas maiores devem falhar de forma controlada, sem ampliar autorização de destinos ou desativar TLS globalmente.

Adicionar CSP compatível com OpenLayers e serviços OGC HTTP(S), proteção contra enquadramento, detecção de MIME e permissões desnecessárias; links de recursos dos metadados devem aceitar somente HTTP(S) sem credenciais. A exceção TLS localizada já aprovada permanece. Registrar procedimentos, evidências e limites operacionais em `deployment.md`. Aceitação: regressão da recuperação após 10 mil clientes; catálogo concorrente com uma atualização, erro, expiração e excesso de tamanho; bloqueio de links inseguros; cabeçalhos e fluxos WMS/WFS no navegador; `npm test`, `npm run check`, `npm run build` e auditoria de dependências. A publicação e as regras distribuídas do Firewall do Vercel exigem validação no projeto real, sem afirmar que limites por instância são globais.

## Consulta de informações por ponto aprovada em 09/12/2026

Esta aprovação incorpora GetFeatureInfo ao escopo atual e substitui as menções anteriores dessa operação como futura. As demais propostas continuam pendentes.

- R29. Oferecer botão de informação no canto superior direito do mapa, com nome acessível e estado pressionado, para ativar/desativar a consulta. Ativo, o próximo clique consulta as camadas selecionadas; a navegação do mapa continua disponível. Mostrar instrução de uso e painel de resultados por camada, protocolo e origem, com uma tabela por camada, atributos nos cabeçalhos das colunas e uma linha de valores por feição, carregamento, ausência de resultados e falha localizada. As tabelas devem ter cabeçalhos acessíveis e rolagem horizontal por toque ou teclado quando as colunas excederem a largura disponível. Campos ausentes aparecem como “—”, sem deslocar valores de outras colunas.
- R30. Para WMS, usar GetFeatureInfo somente quando anunciado e a camada tiver queryable verdadeiro, inclusive por herança. Respeitar endpoint GET, versão, projeção, estilo e INFO_FORMAT anunciado. Aceitar JSON, XML/GML, HTML e texto como dados; nunca executar conteúdo externo. Camadas não consultáveis ou com formato incompatível devem informar essa limitação. Usar transporte e proxy existentes, autorizando a operação somente para hosts WMS já catalogados.
- R31. Para WFS, identificar no ponto clicado as feições vetoriais presentes no mapa e apresentar seus atributos e identificador, excluindo a geometria. Funcionar com VectorLayer e VectorImageLayer, pontos, linhas, polígonos e feições sobrepostas. Não emitir GetFeature adicional; a consulta é limitada às feições carregadas, inclusive em visualizações parciais ou ainda carregando.
- R32. Um novo clique substitui a consulta anterior. Desativar o modo, fechar o painel, remover/reordenar camadas ou sair da tela cancela a consulta pendente e descarta resultados antigos. Erros e consultas vazias preservam as camadas no mapa. Exibir resultados com escape, sem HTML executável, e permitir fechar o painel e operar o botão por teclado em desktop e celular.

Aceitação: fixtures determinísticas cobrem WMS 1.1.1/1.3.0, herança de queryable e ausência de suporte; parâmetros de ponto/projeção e formato anunciado; respostas JSON/XML/HTML/texto, vazias, malformadas e exceções OGC; falha HTTP e cancelamento; WFS local com sobreposição, geometria omitida e renderizador de grande volume; ausência de nova consulta WFS; uso do botão, fechamento e layout móvel. O proxy mantém DNS público, allowlist, limites, TLS localizado e bloqueio de redirecionamentos.

## Incremento WFS aprovado em 07/10/2026

Esta decisão substitui as restrições a WFS como etapa futura neste documento: o visualizador passa a integrar WMS e WFS. WCS, edição e download continuam fora do escopo; a consulta GetFeatureInfo foi aprovada em 09/12/2026.

- R19. Oferecer seção WFS expansível com escolha de catálogo da mesma API adaptada da INDE, preservando instituição e departamentos exclusivos do IBGE. Selecionar catálogo não consulta GetCapabilities; o botão “Listar feições” inicia a descoberta. Permitir URL pública manual e busca por título ou nome.
- R20. Adicionar o FeatureType escolhido ao mapa vetorial OpenLayers e à mesma lista reativa de Camadas selecionadas usada pelo WMS. Manter origem, impedir duplicatas por serviço e nome, preservar seleção ao trocar catálogo e sincronizar remoção.
- R21. Acrescentar ao título de cada FeatureType a quantidade de feições obtida com GetFeature/resultType=hits. Exibir spinner individual acessível enquanto a contagem estiver pendente, substituindo-o pelo resultado ao terminar. Interpretar numberMatched no WFS 2 e numberOfFeatures nas versões anteriores; zero é válido e total desconhecido ou erro aparece como “quantidade indisponível”, sem bloquear inclusão. A contagem representa o total anunciado no momento da consulta, não necessariamente o número de geometrias devolvidas pelo servidor.
- R22. Respeitar versão e endpoint GET anunciado. Usar GeoJSON quando anunciado e GML no formato padrão nos demais casos. Reutilizar transporte, cancelamento e proxy existentes, sem ampliar autorização de destinos. Falhas de carregamento vetorial removem a entrada e permitem nova tentativa.
- R23. Na descoberta WFS, oferecer ícone “Abrir metadados” ao lado da inclusão somente quando o FeatureType anunciar MetadataURL HTTP(S) utilizável. Resolver endereços relativos contra GetCapabilities e abrir `/metadado` em nova aba, seguindo o WMS. Aceitar endereço por xlink:href ou texto nas versões anteriores; ausência ou URL inválida não oferece ação nem impede inclusão. Requisito aprovado em 07/12/2026.
- R24. Após incluir uma camada WFS, mostrar “Carregando feições…” enquanto GetFeature e a conversão vetorial estiverem pendentes. Identificar a camada nas selecionadas e no mapa. Sucesso, falha ou remoção encerram a indicação; cancelamento não gera erro. A contagem por hits continua independente do carregamento das geometrias.
- R25. Nas camadas WFS selecionadas, oferecer botão “Estilizar camada” com controles de cor da linha, tipo de linha (contínua, tracejada ou pontilhada), cor do preenchimento e opção sem preenchimento. Aplicar imediatamente à camada existente, sem novo GetFeature, preservando escolhas ao trocar catálogo, recolher painel e retornar pela Home. Em pontos, aplicar linha ao contorno e preenchimento ao símbolo. O estilo é local à sessão; não modifica o serviço. Requisitos R24–R25 aprovados em 07/12/2026; não incluem estilização de imagens WMS.
- R26. Durante a inclusão WFS, apresentar barra acessível com percentual calculado pelas feições efetivamente incorporadas ao mapa e pelo total conhecido. Para WFS 2.0.x com total superior a 1.000, consultar lotes com COUNT/STARTINDEX e atualizar o progresso entre os lotes. Não simular avanço por tempo ou por bytes. Total desconhecido mantém barra indeterminada; versões antigas e respostas pequenas permanecem em uma requisição, sem percentual intermediário artificial. Encerramento antecipado mantém o percentual real e o aviso de visualização parcial; remoção cancela os lotes seguintes e nova inclusão reinicia o progresso. Requisito aprovado em 08/12/2026.
- R27. Usar VectorImageLayer para navegação de camadas WFS volumosas, com limiar de 3.000 feições anunciadas ou efetivamente recebidas, definido pelo responsável, e VectorLayer abaixo desse limiar. Se o volume só for conhecido depois, promover a camada sem novo GetFeature e sem perder fonte, estilo, ordem ou progresso. Não rebaixar o renderizador durante a permanência da camada na seleção. Preservar inclusão, remoção e retorno pela Home. A imagem pode perder nitidez temporária durante o zoom; a melhoria pretendida é de navegação, não de download/parsing. Medir com dados simulados; o limiar não é uma garantia para toda geometria ou dispositivo. Requisito aprovado em 08/12/2026.

Aceitação: catálogo WFS só consulta por botão; FeatureTypes exibem quantidade; inclusão e remoção sincronizam mapa e selecionadas; troca de catálogo e recolhimento preservam seleção; falha de contagem não impede visualização; resposta inválida distingue erro de catálogo vazio. Testes devem simular os serviços. WFS 1.0.0, 1.1.0 e 2.0.x são os alvos deste incremento. Limites de volume impostos pelo servidor devem ser informados quando detectados; não se presume que uma resposta GetFeature contém todo o catálogo. O aviso de visualização parcial compara o número recebido com o total conhecido, inclusive quando a contagem chega depois das geometrias; remover a camada remove seu aviso. Esta correção e a consolidação dos contratos e carregadores foram solicitadas em 08/12/2026, preservando o escopo funcional.

Aplicação de descoberta, busca e visualização de geosserviços da INDE, com evolução incremental.

## Organização das camadas selecionadas aprovada em 08/12/2026

Cada item WMS ou WFS pode ser recolhido individualmente, mantendo título, indicador de contagem e controles de ordenar e remover disponíveis. Recolher esconde os detalhes e ações de legenda, metadados e estilo, sem ocultar a camada no mapa nem perder os valores editados. Ao reabrir, os detalhes voltam ao estado anterior. O recolhimento é local ao componente e permanece durante reordenação e ocultação do painel.

Os botões “Mover para cima” e “Mover para baixo”, acessíveis por teclado, alteram a única lista compartilhada. O primeiro item da lista fica por cima dos demais no mapa; o último fica mais próximo do mapa-base. Os botões ficam desabilitados nos respectivos extremos. A ordem é preservada ao trocar catálogo, recolher o painel e retornar pela Home, sem recarregar dados ao reordenar. A inclusão acrescenta a camada ao fim da lista. Esta aprovação cobre a ordenação antes proposta em R12; visibilidade e transparência continuam futuras.

Aceitação: recolher e expandir itens WMS/WFS preserva legenda e estilo; reordenar atualiza lista e sobreposição, inclusive entre protocolos; os extremos não permitem movimento inválido; remover um item recolhido funciona normalmente. Testes usam respostas externas determinísticas e verificam a renderização e a ausência de novo GetFeature durante a reordenação.

| Informação | Valor |
| --- | --- |
| Data de criação | 6 de outubro de 2026 |
| Produto | Geo_Explorer_INDE |
| Entrega | Primeiro visualizador WMS |
| Natureza | Requisitos de produto, anteriores ao planejamento da implementação |

## Visão geral do produto

O Geo_Explorer_INDE é uma aplicação web para facilitar a descoberta, consulta e visualização interativa de geosserviços padronizados pela OGC e publicados pelas instituições participantes da Infraestrutura Nacional de Dados Espaciais (INDE), incluindo o IBGE.

A aplicação atua como um agregador de endereços de serviços e um cliente de exploração no navegador. Os dados e serviços permanecem sob responsabilidade das instituições publicadoras. A interface deve atender tanto pessoas sem conhecimento de geoprocessamento quanto profissionais que precisam consultar detalhes técnicos.

A próxima entrega permite escolher diretamente um catálogo em uma lista única, clicar em “Listar camadas”, buscar dentro dele e adicionar camadas ao mapa e à lista compartilhada de selecionadas. O OpenLayers permanece como cliente cartográfico. O catálogo adaptado existente preserva as subdivisões dos serviços do IBGE. Consulta por clique WMS/WFS foi aprovada em 09/12/2026, conforme os requisitos de consulta de informações por ponto.

## Objetivos e impacto

### Ajuste aprovado em 7 de outubro de 2026

Ao acessar os metadados de uma camada WMS, abrir a rota interna `/metadado` com o endereço anunciado em `MetadataURL`. `MetadataViewer.svelte` deve buscar e apresentar o registro de forma legível, tanto a partir da descoberta quanto da lista de camadas selecionadas. Se o registro estiver indisponível ou não puder ser interpretado, informar a falha e oferecer o endereço original. A ação continua ausente quando não há `MetadataURL` utilizável.

Antes da publicação pública, o proxy `/api/get` deve aceitar apenas operações WMS necessárias ao visualizador e a leitura de registros de metadados, em destinos autorizados pelo catálogo adaptado. Respostas de terceiros não podem executar conteúdo ativo na origem da aplicação; preservar os códigos HTTP e tipos de conteúdo seguros necessários a GetCapabilities, GetMap, GetLegendGraphic e metadados XML. Aplicar cache curto e compartilhado ao catálogo usado na autorização, com uma atualização concorrente, e limitar frequência e simultaneidade por cliente e por instância. Ao recusar por limite, devolver HTTP 429 e `Retry-After`; liberar vagas em sucesso, erro e cancelamento. Os limites iniciais devem ser configuráveis conforme a hospedagem, sem confiar diretamente em `X-Forwarded-For` enviado pelo cliente.

Uma falha confirmada de GetMap remove a camada do mapa e da lista compartilhada de selecionadas, liberando uma nova tentativa de inclusão. O aviso desaparece automaticamente após dois segundos e permanece visível durante esse prazo mesmo após a remoção automática. Cada nova falha tem seu próprio prazo; cancelamentos por navegação ou substituição de requisição não removem a seleção nem geram aviso. Uma falha de legenda continua preservando a camada.

No visualizador, ocultar o cabeçalho horizontal. O painel lateral oferece Home e recolhimento no topo; um controle sobre o mapa permite reabri-lo sem perder descoberta ou seleção. As seções WMS, WFS e Camadas selecionadas são expansíveis. A lista WMS preserva recursivamente os grupos do GetCapabilities: nós sem Name organizam seus descendentes e não podem ser adicionados; nós com Name mantêm ações de inclusão e metadados, inclusive quando possuem filhos. Catálogos sem grupos intermediários mantêm a lista simples. A busca preserva os ancestrais dos resultados. Esta decisão substitui a exigência de cabeçalho horizontal dentro do visualizador; a Home mantém sua navegação. O incremento WFS segue R19–R22.

- **Descoberta centralizada:** reunir o acesso aos catálogos WMS fornecidos pela API adaptada da INDE, sem exigir instalação de software de geoprocessamento de desktop.
- **Busca acessível:** permitir encontrar camadas no catálogo escolhido com linguagem simples e identificação clara da instituição de origem.
- **Interpretação dos dados:** apresentar informações disponíveis no GetCapabilities, acesso aos endereços de metadados e legenda quando disponíveis. Consulta por ponto será acrescentada posteriormente.
- **Visualização interativa:** permitir explorar a representação cartográfica das camadas e compreender as informações retornadas pelo serviço.
- **Tratamento compreensível de falhas:** distinguir serviços indisponíveis, resultados vazios e recursos não suportados durante a exploração, sem prometer monitoramento contínuo dos servidores.

O impacto esperado é reduzir o esforço necessário para passar da descoberta de um catálogo à compreensão de uma camada no mapa. Os exemplos de aceitação deste documento definem os sinais verificáveis da primeira entrega; não há promessa de desempenho independente dos serviços externos.

## Evolução prevista e possibilidades

| Área | Tratamento neste produto |
| --- | --- |
| WMS | Próxima entrega: descoberta, busca por catálogo, inclusão no mapa, lista compartilhada, acesso a metadados e legenda. Consulta por ponto com GetFeatureInfo quando suportado. |
| WFS | Incremento aprovado: descoberta, contagem com spinner, inclusão vetorial e lista compartilhada conforme R19–R22. |
| WCS | Possibilidade futura, sem compromisso de implementação. |
| Metadados ISO associados a WMS | Leitura amigável dos registros interpretáveis anunciados em MetadataURL pela rota `/metadado`. |
| CSW | Descoberta e análise de registros de catálogo permanecem como possibilidade futura. |
| Diagnósticos de links e qualidade, estatísticas e relatórios CSV/PDF | Possibilidades a avaliar; não constituem requisitos atuais. |
| Outros renderizadores e bibliotecas cartográficas | Não há adoção aprovada de MapLibre GL, Proj4 ou deck.gl; o cliente desta entrega é OpenLayers. |

O texto de referência do projeto DBDG INDE contribui com a visão de descoberta centralizada e interpretação dos serviços. Seu escopo completo, suas versões de dependências e suas afirmações de desenvolvimento não são transferidos automaticamente para o Geo_Explorer_INDE. A arquitetura e as dependências deste projeto estão documentadas em `src/docs/architecture.md` e nos arquivos de configuração existentes.

## Objetivo e escopo

**Objetivo:** permitir que pessoas encontrem camadas das instituições participantes da INDE, visualizem mapas e interpretem legendas e informações associadas em uma interface simples.

**Autoridade de produto:** requisitos da conversa com o responsável pelo projeto. Este documento cobre o visualizador WMS e o incremento WFS aprovado em R19–R22. Outros protocolos pertencem a etapas futuras.

**Pontos em aberto para incrementos posteriores:** visibilidade, transparência e enquadramento por extensão. A ordem de sobreposição foi aprovada em 08/12/2026. Não bloqueiam a próxima entrega.

## Requisitos de produto

### Contexto e problema

A INDE reúne endereços de geosserviços de diversas instituições. Para explorar seus dados, o usuário precisa descobrir um serviço, conhecer suas camadas e interpretar o mapa resultante. O produto deve tornar esse percurso acessível sem exigir conhecimento dos nomes das operações OGC.

O projeto já contém uma base em Svelte/SvelteKit e OpenLayers, componentes para WMS e uma API local que adapta o catálogo da INDE. Essa adaptação desdobra a entrada geral do IBGE em catálogos específicos e mantém as demais instituições. A existência dos componentes não implica funcionamento verificado.

### Público

- A1. Pessoa sem formação em geoprocessamento, que deseja encontrar e explorar dados em um mapa.
- A2. Pessoa com experiência em geoprocessamento, que também precisa acessar identificação, origem e detalhes técnicos das camadas.

Analistas de geoinformação e pesquisadores são exemplos de A2: desejam encontrar dados, interpretar atributos retornados e explorar sua representação no mapa. Desenvolvedores e integradores podem utilizar os detalhes técnicos sob demanda, sem que isso implique ferramentas de validação de esquemas ou inspeção avançada nesta entrega. Gestores de catálogo e auditores aparecem como público potencial de uma evolução de diagnóstico, ainda sem casos de uso aprovados para essa área.

### Decisões confirmadas

- Atender público misto, com linguagem simples e detalhes técnicos disponíveis sob demanda.
- Evoluir de forma incremental, integrando WMS e o incremento WFS de R19–R22; WCS é uma possibilidade futura, ainda sem compromisso de implementação.
- Usar uma lista única de catálogos, identificados pela instituição e subdivisão. Não exigir uma seleção anterior de instituição. Executar GetCapabilities somente ao clicar em “Listar camadas”, após escolher o catálogo.
- Usar `/api/inde/catalogos-servicos/ibge`, a API adaptada existente da INDE que desdobra o IBGE por departamento e mantém as demais instituições. Não substituir essa fonte pela rota de catálogo geral sem adaptação.
- Diferenciar por departamento somente o IBGE; apresentar os catálogos das demais instituições conforme fornecidos pela INDE, sem criar subdivisões adicionais.
- Contemplar GetCapabilities, GetMap, legenda e GetFeatureInfo quando anunciado para camada consultável.
- Usar uma lista compacta com título e ações por camada; manter uma seção própria de camadas selecionadas.
- Manter a lista de selecionadas em estado reativo compartilhado do Svelte, com tipo explícito WMS ou WFS.
- Oferecer página inicial com menu horizontal Geo_Explorer_INDE e somente Home e Visualizador; no visualizador, usar navegação no painel lateral.

### Requisitos de descoberta

- R1. Apresentar todos os catálogos WMS em uma lista única a partir da API local, com instituição e subdivisão identificáveis, preservando as subdivisões do IBGE e sem seleção prévia de instituição.
- R2. Após escolher um catálogo, preencher um campo editável com sua URL WMS GetCapabilities. Permitir também informar diretamente a URL pública HTTP(S) de outro serviço WMS. Somente o botão compacto de consulta, com nome acessível “Listar camadas”, inicia GetCapabilities; a seleção e a edição isoladas não fazem a requisição. Listar camadas exibíveis e distinguir grupos sem nome. A origem das camadas externas deve ser identificada na lista compartilhada; o proxy continua restrito aos destinos autorizados pela INDE.
- R3. Permitir busca textual pelo título e nome das camadas dentro do catálogo selecionado; busca vazia apresenta a lista completa desse catálogo.
- R4. Exibir estados de carregamento, catálogo sem camadas, busca sem resultados e falha de acesso, com possibilidade de tentar novamente.

### Requisitos de visualização e interpretação

- R5. Oferecer um botão de inclusão ao lado do nome de cada camada exibível. Ao clicar, adicioná-la ao mapa por GetMap e à lista compartilhada de camadas selecionadas, mantendo essas duas representações sincronizadas.
- R6. Identificar as camadas exibidas pelo título, instituição e catálogo de origem.
- R7. Permitir visualizar a legenda pelo GetLegendGraphic anunciado ou pela LegendURL do estilo da camada. Identificar o estilo da legenda anunciada e solicitar escolha quando houver várias; não presumir que a ordem dos estilos define o padrão do mapa. Informar quando a legenda não estiver disponível.
- R8. Permitir consultar informações alfanuméricas por clique no mapa via GetFeatureInfo, quando suportado e a camada for consultável.
- R9. Distinguir estados e falhas da consulta por ponto, sem impedir a visualização do mapa.
- R10. Apresentar detalhes técnicos sob demanda, incluindo nome da camada e endereço do serviço; a navegação atual usa rótulos como “Camadas”, “Metadados” e “Legenda”.
- R11. Manter as camadas selecionadas ao trocar o catálogo de descoberta, permitindo combinar camadas WMS de catálogos diferentes.
- R15. Quando MetadataURL/OnlineResource anunciar um endereço utilizável, abrir `/metadado` em nova aba a partir da descoberta ou da lista de selecionadas. A página apresenta o registro ISO interpretável por `MetadataViewer.svelte`; em caso de falha ou formato não interpretável, informa o problema e oferece acesso ao endereço original. Sem endereço utilizável, não exibir a ação.
- R16. Manter uma única lista reativa compartilhada entre descoberta, mapa e painel de selecionadas. Cada entrada identifica tipo WMS ou WFS, origem e camada. A remoção retira a camada do mapa e da lista.
- R17. Oferecer Home como página de entrada, com barra horizontal e apenas Home e Visualizador. No visualizador, ocultar essa barra e oferecer retorno à Home no topo do painel lateral.
- R18. Exibir camadas em linhas compactas, preservando a hierarquia de grupos expansíveis do GetCapabilities e ancestrais dos resultados de busca. Grupos sem Name não são adicionáveis; nós com Name mantêm ações, inclusive se tiverem filhos. Na descoberta, oferecer metadados quando disponíveis e inclusão no mapa; nas selecionadas, metadados, legenda e remoção. O painel e suas seções WMS e Camadas selecionadas podem ser recolhidos sem perder o estado.

### Propostas para revisão

Os requisitos abaixo completam o uso cotidiano do mapa, mas ainda precisam de confirmação do responsável pelo produto.

- R12. A ordenação da lista e da sobreposição foi aprovada em 08/12/2026. Mostrar e ocultar camadas e ajustar transparência permanecem propostas para incremento posterior. A remoção já pertence ao escopo confirmado de R16.
- R13. Oferecer navegação de mapa com zoom e deslocamento, além de enquadrar uma camada quando sua extensão geográfica estiver disponível.
- R14. A proposta de camada ativa foi substituída em 09/12/2026: consultar as camadas selecionadas, com resultados agrupados por camada e origem, conforme R29–R32.

### Fluxo principal

- F1. **Entrada:** o usuário abre Home e acessa Visualizador. **Percurso:** escolhe um catálogo na lista única, clica em “Listar camadas”, busca uma camada e clica no ícone de inclusão. **Resultado:** a camada aparece no mapa e na lista compartilhada de selecionadas.
- F2. **Entrada:** a lista de descoberta ou de selecionadas está visível. **Percurso:** o usuário acessa metadados quando anunciados; nas selecionadas, abre a legenda ou remove a camada. **Resultado:** acessa o recurso correspondente ou remove a camada da lista e do mapa.

```mermaid
flowchart TB
    H[Home: acessar Visualizador] --> A[Escolher catalogo na lista unica]
    A --> B[Clicar em Listar camadas: GetCapabilities]
    B --> C[Buscar dentro do catalogo]
    C --> D[Adicionar ao mapa: GetMap]
    D --> E[Consultar legenda: GetLegendGraphic ou referencia anunciada]
    D --> S[Lista compartilhada de camadas selecionadas]
    C --> M[Acessar metadados quando anunciados]
    S --> M
    S --> E
    S --> R[Remover da lista e do mapa]
```

**Composição confirmada:** barra horizontal Home/Visualizador apenas na Home. O visualizador ocupa a tela com mapa e painel lateral recolhível, cujo topo oferece Home e fechar. As seções WMS e Camadas selecionadas usam Accordion. Dentro do WMS, grupos usam uma árvore compacta com recuo, pastas e controles de abrir/fechar, sem Accordions por grupo; camadas mantêm título e ícones de ação. As referências não autorizam outras ferramentas ou protocolos.

### Exemplos de aceitação

Os cenários de aceitação relevantes devem orientar testes escritos e executados antes da implementação de cada incremento, com confirmação da falha esperada e posterior aprovação. Os fluxos de interface podem ser cobertos com Playwright; as respostas dos serviços externos devem ser simuladas para manter os testes determinísticos.

- AE1. **Cobre R1–R3.** Há uma única seleção de catálogo. Escolher IBGE/CCAR não consulta GetCapabilities até clicar em “Listar camadas”; depois, a busca filtra somente as camadas desse catálogo.
- AE2. **Cobre R4.** Se GetCapabilities falhar, a interface identifica o catálogo com problema e oferece nova tentativa, sem apresentar a falha como lista vazia.
- AE3. **Cobre R5–R6, R16.** Ao clicar em adicionar, o mapa exibe a representação recebida e a lista compartilhada mostra a mesma camada com título e origem. Removê-la retira ambas as representações.
- AE4. **Cobre R7.** A LegendURL anunciada no estilo da camada tem prioridade, com identificação do estilo e escolha quando houver mais de uma. Sem LegendURL utilizável, a legenda é solicitada pela operação GetLegendGraphic sem STYLE, quando disponível. Se não houver legenda, a interface informa a ausência e mantém o mapa utilizável.
- AE5. **Cobre R8–R9.** Uma camada não consultável pode ser visualizada, mas não oferece consulta de atributos.
- AE6. **Cobre R8–R9.** Consulta vazia e falha de comunicação produzem mensagens distintas.
- AE7. **Cobre R10.** O usuário consegue encontrar, adicionar e explorar uma camada sem preencher manualmente uma URL ou conhecer nomes de operações OGC.
- AE8. **Cobre R11, R16.** Trocar de catálogo mantém as camadas já selecionadas no mapa e na lista compartilhada.
- AE9. **Cobre R15, R18.** Camada com MetadataURL utilizável abre `/metadado` na descoberta e nas selecionadas; o registro interpretável aparece de forma legível e um registro inválido mostra uma falha recuperável. Sem endereço, a ação não é oferecida.
- AE10. **Cobre R17.** A entrada do sistema é Home, cujo menu oferece somente Home e Visualizador. O visualizador não exibe esse menu e oferece Voltar para Home no painel.
- AE11. **Cobre R18.** Esconder e reabrir o painel preserva catálogo, busca e selecionadas, e libera a largura para o mapa. As seções podem ser abertas e fechadas pelo teclado. Grupos aninhados respeitam a árvore WMS; a busca mantém seus ancestrais e expande os resultados.

### Limites da primeira entrega

A descoberta usa uma lista única de catálogos e listagem explícita por botão, com WFS aprovado em R19–R22. Busca global entre instituições, visualizadores WCS/CSW, download de dados, edição de feições e análises espaciais ficam fora da entrega. Contas, persistência de mapas e compartilhamento de mapas entre usuários não integram o escopo; o estado compartilhado entre componentes de R16 é obrigatório e não equivale a esse compartilhamento externo.

Também ficam fora desta entrega monitoramento de saúde dos nós, varredura de links, diagnóstico de registros CSW, validação de esquemas, estatísticas de palavras-chave, busca espacial global de catálogos por BBOX e exportação de inventários ou relatórios CSV/PDF. Essa exclusão não se aplica à consulta de feições WFS por BBOX aprovada em R28. O produto atual é de leitura e consulta, sem autenticação, controle de permissões ou banco de dados próprio como requisito. Não há garantia de disponibilidade nem responsabilidade pela correção dos serviços de terceiros. O modelo de persistência de futuras funcionalidades será decidido quando seu escopo for definido.

### Dependências e qualidade

Os serviços são operados por instituições externas e podem ter disponibilidade, formatos e capacidades diferentes. O visualizador deve respeitar essas capacidades e apresentar falhas de forma localizada, mantendo os demais recursos utilizáveis.

GetFeatureInfo é opcional no WMS. GetLegendGraphic não é garantido em todo serviço WMS; a legenda também pode ser anunciada nos metadados do estilo. GetMap retorna uma representação do mapa, não um conjunto de feições para edição ou download.

A interface deve oferecer rótulos claros, controles acessíveis por teclado e estados compreensíveis sem depender exclusivamente de cor. Não se estabelece prazo de resposta dos servidores externos; tempos de espera e limites operacionais serão definidos no planejamento.

A avaliação em `src/docs/seguranca-proxy.md` registra limites atuais de transporte e uma proposta de proteção contra sobrecarga, ainda dependente da hospedagem. Nas etapas futuras de WFS/WCS, avaliar também volume, memória e processamento no navegador; os limites atuais de WMS não serão automaticamente reutilizados.

### Questões em aberto

**Para incrementos posteriores:** visibilidade e transparência de R12 e enquadramento por extensão de R13. A ordenação de R12 está aprovada. Essas questões não bloqueiam a próxima entrega.

**Resolver na implementação planejada:** compatibilidade de versões e projeções WMS, tratamento de respostas externas, acesso aos serviços e consolidação dos componentes existentes, conforme `src/docs/implementacao-wms.md`. Formatos e comportamento de GetFeatureInfo seguem os requisitos aprovados de consulta por ponto. Verificar os endpoints reais e seu comportamento; testes com respostas simuladas não comprovam sua disponibilidade.

### Referências

- Trecho do PRD do projeto DBDG INDE, fornecido pelo responsável pelo produto nesta conversa: referência para visão geral, objetivos e públicos potenciais, conciliada com o escopo incremental deste documento.

- API adaptada: `src/routes/api/inde/catalogos-servicos/ibge/+server.ts`.
- Componentes existentes: `src/lib/components/openlayers/wms/` e `src/lib/ogc/wms/wmsCapabilities.ts`.
- [Catálogo de Geosserviços da INDE](https://inde.gov.br/CatalogoGeoservicos).
- [Especificação OGC WMS 1.3.0](https://docs.ogc.org/is/06-042/06-042.pdf).
- [Referência WMS do GeoServer](https://docs.geoserver.org/latest/en/user/services/wms/reference/).
- [GetLegendGraphic no GeoServer](https://docs.geoserver.org/latest/en/user/services/wms/get_legend_graphic/index.html).

## Filtros WFS 2.0 aprovados em 08/12/2026

- R28. Na descoberta WFS 2.0.x, cada FeatureType oferece ícone “Filtrar” que abre uma tela de opções antes da inclusão. Permitir limite inteiro positivo de feições (`count`), retângulo envolvente (`bbox`) em longitude/latitude com CRS:84 explícito, ou filtros alfanuméricos e espaciais (`filter`). O XML FES 2.0 deve ser gerado internamente, sem exigir conhecimento de XML. `count` pode acompanhar qualquer modo; `bbox` e `filter` são alternativas. Versões anteriores preservam o fluxo atual.
- Revisão visual de R28 solicitada em 08/12/2026: substituir o seletor de modo por abas **Retângulo envolvente**, **Atributos** e **Relação espacial**, mantendo **Limite de feições** sempre visível fora das abas. Trocar de aba preserva os valores em edição, mas somente a aba ativa fornece a condição aplicada. Deve ser possível aplicar apenas o limite, sem condição. Abas e ações devem oferecer operação por teclado e indicação acessível da seleção.
- **Retângulo envolvente:** oferecer mapa com ação **Desenhar retângulo**, preencher as coordenadas automaticamente e permitir ajustá-las ou limpar o desenho. Converter a extensão do mapa para longitude/latitude em CRS:84, sem confundir a projeção de exibição com as coordenadas enviadas. Manter validação dos limites geográficos e da ordem mínimo/máximo; o desenho não atravessa o antimeridiano nesta etapa.
- **Atributos:** consultar `DescribeFeatureType` do FeatureType escolhido para preencher **Campo**, **Operador** e **Valor**. Reconhecer o tipo do atributo e validar texto, número ou data conforme o esquema. Exibir operadores compreensíveis em português, compatíveis com o campo e com as capacidades anunciadas pelo serviço; gerar e codificar FES 2.0 internamente, escapando nomes e valores. Não oferecer propriedades geométricas como valores alfanuméricos.
- **Relação espacial:** usar a mesma estrutura propriedade → operador → valor, com uma propriedade geométrica obtida por `DescribeFeatureType`, uma relação suportada pelo serviço e uma geometria de referência desenhada no mapa. Apresentar rótulos em português para as relações. WKT pode ser uma entrada avançada opcional; não pode ser obrigatório para o fluxo comum. Gerar a condição FES 2.0 e a geometria GML com CRS explícito internamente.
- A consulta de atributos apresenta carregamento, falha localizada e ação de nova tentativa. Se `DescribeFeatureType` falhar ou retornar esquema incompatível, manter o filtro por retângulo e o limite disponíveis; não exigir XML como alternativa. Cancelar consultas pendentes e ignorar respostas antigas ao trocar de serviço, FeatureType ou fechar a tela. Reutilizar transporte e proxy existentes, incluindo validação do destino; eventual autorização de `DescribeFeatureType` deve ser limitada à leitura WFS em hosts já autorizados, preservando os controles de segurança.
- As opções são individuais por FeatureType e serviço. Abrir as abas pode consultar o esquema; **Salvar filtros** valida e guarda as opções e recalcula imediatamente a quantidade por GetFeature/resultType=hits com o filtro efetivo. Mostrar spinner durante a contagem e aplicar `count` ao total exibido. A inclusão no mapa reaproveita a contagem concluída ou pendente, sem repeti-la. Cancelar preserva os valores salvos anteriores; limpar remove os valores em edição e salvar recalcula o total sem filtro. Respostas de consultas substituídas não podem sobrescrever o filtro atual ou uma camada com critérios diferentes. Para modificar uma camada já incluída, remover e incluir novamente. O carregamento e a contagem usam o mesmo filtro; `count` limita o total entre todos os lotes, inclusive quando o total é desconhecido. O progresso considera o total filtrado limitado por `count`. Falha de contagem não bloqueia inclusão. Preservar filtros na seleção durante recolhimento e retorno pela Home. Ajuste solicitado em 08/12/2026.
- A linha do FeatureType deve manter título e ícones legíveis durante contagem e inclusão, inclusive em telas estreitas. Avisos de filtro ativo ficam fora da linha de ações; a espera não pode comprimir o título em caracteres verticais nem provocar expansão transitória do painel por esse motivo.

Aceitação: testes determinísticos verificam as três abas em desktop e celular; desenho do retângulo e conversão de coordenadas; leitura dos atributos e propriedades geométricas de `DescribeFeatureType`; montagem de condições alfanuméricas e espaciais sem edição de XML; validação por tipo e escape dos valores; indisponibilidade ou resposta malformada do esquema com retângulo ainda utilizável; cancelamento e descarte de respostas antigas; preservação dos rascunhos entre abas e aplicação somente da condição ativa; limpeza e cancelamento da edição. Preservar testes de count com paginação e total desconhecido, contagem tardia, parâmetros antigos da URL, remoção e reinclusão. Usar fixtures de capacidades, esquema e feições; não depender de servidores públicos.

Situação: a revisão visual está implementada, substituindo o seletor de modo e a edição manual de XML. O formulário consulta `DescribeFeatureType`, oferece abas e desenho de retângulo, polígono ou ponto e gera FES 2.0/GML internamente. As figuras fornecidas pelo responsável serviram como referências visuais. Composição de várias condições e combinação simultânea entre abas não integram esta revisão. A entrada avançada WKT opcional não foi incluída; o desenho é o fluxo da geometria de referência. O parser cobre declarações locais e tipos simples reconhecidos, sem baixar imports ou validar todas as restrições de um esquema XSD; casos incompatíveis mantêm limite e retângulo disponíveis.
