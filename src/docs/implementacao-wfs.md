# Implementação do visualizador WFS

## Consulta local por ponto aprovada em 09/12/2026

O botão de informação no canto superior direito do mapa ativa a consulta WMS/WFS. No WFS, o clique identifica feições já carregadas com tolerância de seis pixels e mostra identificador e atributos alfanuméricos, sem a geometria e sem novo GetFeature. Pontos, linhas, polígonos e sobreposições são detectados em VectorLayer e VectorImageLayer. Os resultados indicam camada e origem e informam que a consulta é local: filtros, limites, carga pendente ou parcial restringem os dados consultáveis. O modo e os resultados são locais ao componente, fora de `shared`. Detalhes na [arquitetura](architecture.md#consulta-de-informações-wms-e-wfs).

## Escopo autorizado em 07/10/2026

O responsável solicitou o mesmo percurso do WMS: escolher catálogo da instituição, escolher um FeatureType, adicionar ao mapa e apresentar na lista compartilhada Camadas selecionadas. Solicitou também quantidade de feições ao final de cada título e spinner individual durante a consulta GetFeature de contagem. R19–R22 no PRD registram esse incremento. WCS, edição, download e consulta WMS por ponto não foram incluídos.

## Fluxo e apresentação

1. A lista já carregada de `/api/inde/catalogos-servicos/ibge` alimenta as duas seções. `catalogosWFS` seleciona entradas com URL WFS válida e disponibilidade não explicitamente falsa, mantendo instituição e desdobramento do IBGE.
2. Selecionar catálogo preenche a URL. O botão com ícone de lupa e nome acessível **Listar feições** consulta GetCapabilities. O botão **Limpar URL WFS**, com ícone X, esvazia URL e seleção do catálogo, cancela consultas pendentes e limpa a descoberta, preservando as camadas já selecionadas. URL manual, busca por título/nome e nova tentativa seguem o padrão do WMS.
3. Cada FeatureType nomeado aparece em linha compacta. Até três consultas `GetFeature&RESULTTYPE=hits` executam simultaneamente. Enquanto uma contagem está pendente, a linha apresenta spinner e “contando feições…”. O spinner respeita preferência de movimento reduzido e tem nome acessível.

A ação de inclusão usa o ícone `layers-2` do Lucide com preenchimento na cor atual, com nome acessível identificado pelo título da feição e dica nativa “Adicionar feição ao mapa”. Quando já selecionada, a ação fica desabilitada e a dica muda para “Feição já adicionada ao mapa”.

Desde 07/12/2026, a linha também oferece um ícone de livro **Abrir metadados**, ao lado da inclusão, quando o FeatureType anuncia MetadataURL utilizável. O domínio resolve a primeira URL HTTP(S) válida contra o endereço GetCapabilities, aceitando xlink:href, OnlineResource ou texto das versões anteriores. Endereços com credenciais, protocolos não HTTP(S), vazios ou ausentes não geram ação. O componente reutiliza `urlDoMetadado` para abrir `/metadado?link=...` em nova aba, com as mesmas proteções e apresentação do WMS. A contagem de feições preserva esse endereço ao atualizar a linha. Nenhuma requisição extra de metadados é feita durante a listagem.

Validação desse incremento: os cenários de metadados por xlink:href e texto falharam antes da implementação por ausência do link. Após a alteração, os nove cenários WFS foram reportados como aprovados no servidor de desenvolvimento local, incluindo metadados ausentes/inválidos e regressões anteriores; o processo permaneceu no encerramento e foi interrompido depois de reportar os nove resultados. Os três testes unitários de requisições WFS passaram. `npm run check` manteve os 96 erros e 15 avisos preexistentes, sem diagnóstico nos arquivos alterados. O teste com preview encontrou falha de infraestrutura na disponibilidade do diretório gerado; a verificação de interface usou configuração temporária com servidor de desenvolvimento na porta 4187, sem alterar a configuração permanente do Playwright. A leitura de metadados reais de instituições externas continua sujeita à disponibilidade dos serviços.
4. O título recebe o total em português, inclusive zero. Total ausente, `unknown`, operação incompatível ou falha ficam como **quantidade indisponível**. Isso não impede adicionar o tipo ao mapa.
5. Inclusão cria uma entrada WFS identificada por serviço e nome. A mesma lista reativa contém WMS e WFS. O painel `CamadaSelecionada.svelte` mostra tipo, origem, título e quantidade, preservando spinner se a inclusão preceder a conclusão da contagem; legenda permanece uma ação WMS. Cancelamento ou falha encerra o estado pendente também nas selecionadas.
6. O mapa reconcilia a lista com camadas vetoriais. Remoção cancela o pedido, remove o objeto OpenLayers e a entrada compartilhada. Falha de leitura vetorial remove a entrada, avisa e permite repetir a inclusão.

Trocar catálogo cancela descoberta e contagens antigas; recolher o painel preserva os componentes. Selecionadas permanecem ao trocar catálogo e ao navegar pela Home, como no WMS. Ao concluir uma contagem já adicionada, a entrada é substituída preservando ID para atualizar o título sem recriar a camada cartográfica.

## Responsabilidades técnicas

| Arquivo | Responsabilidade |
| --- | --- |
| `src/lib/inde/catalogos.ts` | Adaptação dos registros WFS da API existente. |
| `src/lib/ogc/wfs/descoberta.ts` | Validação XML, parsing por localName independente de prefixo, endpoint GET, versões, formatos, URLs GetFeature, total e título. |
| `src/lib/components/openlayers/wfs/DescobertaWFS.svelte` | Seleção, busca, fila de contagens, spinner, cancelamento e inclusão. |
| `src/lib/camadas/selecionadas.ts` | Identidade, deduplicação, inclusão e atualização do total. |
| `src/lib/components/openlayers/map/MapaExplorador.svelte` | Ciclo de vida, reconciliação, estilo e avisos do mapa. |
| `src/lib/components/openlayers/map/carregadores.ts` | GetFeature e conversão GeoJSON/GML para EPSG:3857; carga e descarte de imagens WMS. |
| `src/lib/types/camadas.ts` | Contratos de seleção WMS/WFS sem instâncias OpenLayers. |
| `src/lib/components/openlayers/selectLayers/CamadaSelecionada.svelte` | Apresentação comum WMS/WFS e remoção. |
| `src/lib/request/proxyControles.ts` e `src/routes/api/get/+server.ts` | Autorização de operações de leitura e hosts WFS catalogados. |

As versões aceitas são 1.0.0, 1.1.0, 2.0.0 e 2.0.2. WFS 2 usa TYPENAMES e numberMatched; WFS 1 usa TYPENAME e numberOfFeatures. O endpoint é o HTTP GET anunciado, inclusive URLs relativas resolvidas contra GetCapabilities. Parâmetros OGC antigos são removidos da URL operacional; outros parâmetros do endpoint são preservados.

GeoJSON é solicitado somente quando anunciado em outputFormat. Na ausência, o leitor WFS do OpenLayers interpreta o GML padrão. Para WFS 2.0.2, o leitor usa a implementação GML de 2.0.0 disponível no OpenLayers, enquanto a requisição preserva VERSION=2.0.2. GetFeature solicita EPSG:4326 e o renderizador converte para EPSG:3857. A consulta de contagem mantém o formato padrão XML, sem solicitar geometrias. Não há GetLegendGraphic para vetores WFS neste incremento; a simbologia é a padrão do OpenLayers.

## Transporte e segurança

Reutiliza `get` e seu prazo de 65 segundos, cancelamento e alternativa de proxy para falha de rede/CORS. O proxy aceita WFS GetCapabilities e GetFeature com TYPENAME/TYPENAMES, rejeita operações de escrita e parâmetros duplicados relevantes. Hosts WFS são autorizados exclusivamente pelas URLs wfsGetCapabilities da API INDE. Permanecem validação de protocolo, credenciais, DNS público fixado, bloqueio de redirecionamentos, proteção de conteúdo, limites de tamanho, frequência e simultaneidade e exceção TLS local previamente aprovada.

## Carregamento e estilo aprovados em 07/12/2026

- Ao incluir uma camada, as selecionadas mostram **Carregando feições…** com spinner e o mapa mostra aviso com os títulos pendentes. Essa indicação cobre a leitura de GetFeature e a conversão/adaptação das geometrias. Ela não é a contagem por hits do catálogo. O sucesso encerra a indicação; falha segue a remoção e aviso existentes; remover a camada cancela a requisição e retira a indicação.
- O botão com paleta **Estilizar camada**, nas selecionadas WFS, abre controles de cor da linha, linha contínua/tracejada/pontilhada, cor do preenchimento e **Preencher geometria**. Cada alteração é aplicada imediatamente à camada existente sem solicitar novamente as feições.
- A largura da linha é de 2 pixels; tracejado usa segmentos 8/6 e pontilhado 2/6. Preenchimento mantém aproximadamente 25% de opacidade para preservar o contexto do mapa. Pontos usam círculo de raio 5 pixels com os mesmos contorno e preenchimento. Essas escolhas iniciais não incluem controles adicionais de espessura, tamanho ou opacidade.
- As escolhas são guardadas na entrada compartilhada durante a sessão, inclusive ao atualizar quantidade ou carregamento, trocar catálogo ou retornar pela Home. Remover e incluir novamente cria o estilo inicial. Não há persistência após recarregar a página nem modificação do serviço externo. WMS continua usando representação e legenda fornecidas pelo servidor.
- A indicação de carregamento não significa completude de um serviço paginado: uma resposta GetFeature ainda pode conter apenas parte das feições anunciadas.

### Validação de R24–R25

Os testes em `tests/e2e/estilo-wfs.spec.ts` foram escritos antes da implementação. Confirmaram as falhas esperadas por ausência do status de carregamento e do botão de estilo. Depois da implementação, verificaram espera por geometrias, conclusão, falha com nova tentativa disponível, remoção sem aviso de erro e edição de estilo com preservação após voltar pela Home. A verificação de estilo observa pixels do canvas: a linha fica vermelha, o tracejado reduz os pixels da linha e o preenchimento verde aparece e desaparece pelo controle. Também verifica que a edição não faz novo GetFeature.

Resultados locais: `npm test` aprovou 20 testes; `npm run build` terminou com sucesso; `npm run check` manteve 96 erros e 15 avisos preexistentes, sem diagnóstico nos arquivos do incremento. Os 13 cenários direcionados WFS reportaram aprovação. Na suíte completa, 38 dos 39 cenários reportaram aprovação; o cenário WMS de recuperação do catálogo excedeu o prazo de espera da mensagem de erro e passou ao ser repetido isoladamente. Não se alteraram seus testes nem os prazos para obter esse resultado.

Os testes usaram servidor de desenvolvimento com configuração temporária na porta 4187, removida após a verificação. O encerramento do processo de teste exigiu interrupção após a emissão dos resultados, como nas execuções anteriores; uma tentativa de usar servidor em processo separado também encontrou timeout de conexão e foi descartada como falha de infraestrutura. A revisão independente do estado, cancelamento e adaptação de estilo não encontrou problemas adicionais. A interoperabilidade e o tempo de resposta de serviços reais permanecem como verificação manual.

## Progresso por feições aprovado em 08/12/2026

R26 acrescenta `wfs.recebidas` à entrada compartilhada, atualizado somente após a incorporação do lote ao VectorSource. O percentual é `floor(recebidas / total × 100)`, limitado a 0–100. O componente `ProgressoWFS.svelte` reutiliza uma barra HTML nativa nas selecionadas e no mapa, com nome acessível, percentual e texto “recebidas de total”. A barra das selecionadas permanece após concluir, mostrando o resultado final. O aviso de parcialidade só aparece quando o carregamento termina, não entre os lotes.

Quando o total está disponível na inclusão, supera 1.000 e a versão é WFS 2.0.x, o carregador usa COUNT/STARTINDEX em páginas sequenciais de até 1.000. Cada página é interpretada e incorporada ao mapa antes da próxima consulta. Não são usados cronômetros nem bytes para simular percentual. Se o total chega depois de iniciada uma requisição única, o indicador passa a usar esse total, mas não reinicia o pedido para mudar o modo de leitura.

Sem total, a barra fica indeterminada durante a espera e depois dá lugar ao texto da quantidade recebida. Total zero é tratado sem divisão por zero. WFS 1.0/1.1 e totais pequenos continuam com uma única resposta: o indicador permanece no valor conhecido até receber as geometrias, sem percentual intermediário artificial. Isso preserva compatibilidade com serviços sem paginação padronizada.

Página vazia ou repetição consecutiva do mesmo conteúdo de feições interrompe a leitura e mantém percentual parcial. A comparação ignora metadados da coleção, e IDs presentes são deduplicados entre páginas. Sem IDs, uma repetição com ordem ou atributos alterados pode não ser reconhecida; não há garantia de consistência de um catálogo modificado durante a leitura. Uma falha em qualquer página mantém a política existente de remover a camada e permitir nova inclusão; remover ou navegar cancela o pedido e as páginas seguintes. Uma nova fonte sempre reinicia em zero.

Os testes de `tests/e2e/progresso-wfs.spec.ts` confirmaram primeiro a ausência da barra. A revisão independente encontrou dois problemas: repetição sem IDs com metadado variável e reinício com valor antigo ao retornar pela Home. Os testes de regressão confirmaram os percentuais incorretos antes da correção e depois passaram. Também são cobertos os marcos 40%/80%/100%, total desconhecido e remoção durante uma página pendente. Os testes puros de `tests/progresso-wfs.test.ts` verificam cálculo, zero, contagem desatualizada e parâmetros de paginação.

Validação de R26 em 08/12/2026: 24 testes unitários aprovados; 19 cenários de interface WFS reportados como aprovados, incluindo GML 2.0.2, estilo, metadados e cinco cenários de progresso. O processo Playwright permaneceu no encerramento e foi interrompido após os 19 resultados, como nas execuções anteriores. A configuração temporária de desenvolvimento na porta 4187 foi removida. `npm run build` terminou com sucesso. `npm run check` manteve 26 erros e 2 avisos em cinco arquivos legados, sem diagnóstico nos arquivos alterados; os números históricos acima pertencem às versões anteriores do repositório. Serviços públicos reais e grandes volumes ainda exigem validação manual.

A base técnica de COUNT/STARTINDEX e as diferenças entre versões estão na [documentação WFS do GeoServer](https://docs.geoserver.org/main/en/user/services/wfs/basics/).

## Renderização de camadas volumosas aprovada em 08/12/2026

R27 usa **VectorImageLayer a partir de 3.000 feições**, conforme limite solicitado pelo responsável. O limiar fica em `LIMIAR_CAMADA_VOLUMOSA`, em `components/openlayers/map/renderizacao.ts`. A quantidade anunciada orienta a criação inicial; se estiver ausente ou chegar depois, o total recebido também pode promover a camada. Menores volumes permanecem em VectorLayer. A promoção preserva a mesma VectorSource, as geometrias, o estilo atual, o zIndex e o progresso, sem GetFeature adicional. A camada anterior é descartada sem apagar a fonte; a remoção final libera a camada substituta e sua fonte.

Usa-se `imageRatio: 1`, mantendo os demais padrões e a ordem de desenho. Não se aplica o antigo `renderMode: 'image'`, que não pertence às opções de VectorLayer no OpenLayers 10.10.0 instalado. Atualizações de estilo funcionam nos dois tipos de camada. A imagem é escalada durante a animação do zoom, podendo perder nitidez temporária; pontos e textos também acompanham a rotação da imagem. O benefício esperado é na navegação, sem redução de download, parsing ou memória das feições.

### Medição reproduzível

Executar `npx playwright test --config playwright.benchmark.config.ts`. O teste em `tests/benchmarks/renderizacao-vetorial.spec.ts` não integra a suíte comum: ele usa Chromium com janela de 1024×768, pixelRatio=1, sem mapas de base externos, e conjuntos determinísticos de linhas de 20 vértices em EPSG:3857. Cada medição percorre dois movimentos de 900 ms com deslocamento e zoom. A ordem vetor/imagem/imagem/vetor dá duas repetições de cada alternativa por volume. O resultado JSON é anexado ao relatório Playwright. Não há asserção de uma taxa mínima de quadros, pois hardware e ambiente variam.

| Linhas | VectorLayer, média de quadros/s | VectorImageLayer, média de quadros/s |
| --- | --- | --- |
| 3.000 | 16,3 | 60,3 |
| 10.000 | 3,9 | 60,8 |

Valores observados nesta execução local, contando eventos postrender durante as animações. O tempo mediano entre quadros foi de cerca de 55,5 ms para vetor e 16,7 ms para imagem em 3.000 linhas; em 10.000, cerca de 250,3 ms e 16,7 ms. Esses dados não medem o carregamento WFS nem estabelecem um limiar universal por complexidade de geometria ou dispositivo. O limite de 3.000 é uma decisão explícita de produto.

### Verificação de R27

Os testes de `tests/renderizacao-vetorial.test.ts` confirmaram primeiro que a criação vetorial existente não selecionava imagem em grandes volumes. Após implementação e ajuste para 3.000, cobrem quantidade desconhecida, zero, 2.999, 3.000, 10.000, fonte já preenchida sem total anunciado e preservação da fonte/estilo. Os testes de interface em `tests/e2e/renderizacao-volumosa-wfs.spec.ts` cobrem total conhecido, total desconhecido e contagem tardia, verificam pixels de cor após editar o estilo e confirmam uma única consulta GetFeature, além da remoção. O caso sem total também usa largura móvel. A revisão independente não identificou problemas adicionais no ciclo de vida, estilo ou ordenação.

Resultados finais: 30 testes unitários aprovados, 13 cenários de interface reportados como aprovados (volume, progresso e estilo) e um benchmark concluído com oito medições. Como nas execuções anteriores, os processos Playwright ficaram no encerramento e foram interrompidos após emitir todos os resultados; a configuração temporária de interface foi removida, mantendo a configuração reproduzível do benchmark. `npm run build` terminou com sucesso. `npm run check` aponta os mesmos 26 erros e 2 avisos em cinco arquivos legados, sem novos diagnósticos nos arquivos deste incremento. O cenário sintético favoreceu a escolha de imagem, mas serviços reais e dispositivos diferentes ainda precisam de validação; para pontos simples, um limiar maior pode ser adequado. Por decisão do responsável, o limite permanece 3.000.

## Limitações de serviços e volume

Os registros de validação anteriores descrevem cada entrega no momento em que foi executada; não comprovam funcionalidades de incrementos posteriores.

- Total é o informado pelo servidor na consulta, não uma garantia de completude ou de disponibilidade dos dados.
- A paginação automática cobre WFS 2.0.x quando o total conhecido, limitado por `count` se informado, é superior a 1.000 na inclusão. Sem total conhecido, um `count` superior a 1.000 também permite lotes até o limite ou o fim dos resultados; o progresso permanece indeterminado enquanto o total não for conhecido. Nos demais casos, a leitura continua em uma resposta GetFeature. Servidores podem limitar a quantidade devolvida; quando o total conhecido excede o recebido, a aplicação anuncia visualização parcial. Muitos lotes também podem atingir limites de frequência do serviço ou do proxy. A consulta explícita por área está disponível no formulário; recarga automática segundo a área visível do mapa não foi incluída.
- Contagens grandes podem ser lentas e catálogos extensos podem atingir o limitador do proxy. Falhas individuais preservam as demais linhas, com total indisponível. Nova listagem permite repetir.
- Serviços que não respeitam SRSNAME ou usam geometrias/projeções incompatíveis exigem validação manual. Testes simulados não garantem interoperabilidade de todos os servidores públicos.
- O código legado WFS permanece fora da composição atual; a nova descoberta centraliza apenas o fluxo aprovado.

## Validação e referências

Os cenários determinísticos estão em `tests/e2e/fluxo-wfs.spec.ts`, `tests/wfs-requisicoes.test.ts` e testes do proxy. O teste de autorização WFS foi executado antes de alterar a política e falhou como esperado (`null` em lugar de `wfs`); após implementação, passou. A primeira tentativa de interface encontrou limitações de execução/porta, que não contam como falha esperada de comportamento.

A linha de base de `npm run check`, antes das mudanças funcionais, registrou **96 erros e 15 avisos em 22 arquivos legados**. O mesmo total permaneceu após a integração, sem diagnóstico nos novos módulos. O registro final da execução deve distinguir esse débito preexistente de falhas deste incremento.

### Resultado final da validação local

| Validação | Resultado |
| --- | --- |
| `npm test` | 20 testes aprovados. |
| Suíte Playwright completa | 30 cenários aprovados, incluindo regressões WMS, Home, metadados, painel e quatro cenários WFS. |
| Playwright WFS após revisão | Cinco cenários aprovados: spinner também nas selecionadas durante hits pendente, inclusão/remoção GeoJSON, WFS 1.1 com zero, total desconhecido, XML malformado e leitura GML WFS 2.0.2 em largura móvel. |
| `npm run build` | Aprovado. O adapter-auto continua exigindo definição do ambiente de produção, como antes. |
| `npm run check` | Executado; mantém os 96 erros e 15 avisos preexistentes em 22 arquivos, sem diagnósticos novos nos módulos integrados. |

O Playwright usou temporariamente a porta 4187 porque a porta padrão 4175 estava ocupada; a configuração permanente foi preservada. Revisão independente identificou e corrigiu a versão do leitor GML 2.0.2 e o estado pendente das selecionadas. A possível limitação de frequência do proxy em catálogos extensos foi mantida como limitação explícita, sem relaxar controles de segurança. Não houve validação contra servidores públicos reais; disponibilidade, projeções e volume de catálogos reais permanecem como validações manuais necessárias.

- [Referência WFS do GeoServer](https://docs.geoserver.org/main/en/user/services/wfs/reference/).
- [Formatos WFS do GeoServer](https://docs.geoserver.org/main/en/user/services/wfs/outputformats/).

## Revisão visual dos filtros implementada em 08/12/2026

O requisito de filtros no PRD foi revisado a partir das observações e figuras fornecidas pelo responsável. A tela agora usa abas **Retângulo envolvente**, **Atributos** e **Relação espacial**, com limite de feições comum e opção de aplicar somente o limite. A edição manual de XML foi removida.

O formulário consulta `DescribeFeatureType` no endpoint anunciado e apresenta campos, tipos e propriedades geométricas. Os filtros alfanuméricos usam Campo/Operador/Valor, com operadores em português restritos aos anunciados e compatíveis com o campo. As relações espaciais usam propriedade geométrica, relação anunciada e desenho de retângulo, polígono ou ponto. O retângulo da primeira aba também preenche coordenadas editáveis. FES 2.0 e GML são gerados internamente com escape de valores, namespaces de propriedades e CRS:84 explícito.

Os rascunhos permanecem ao trocar de aba e também ao salvar sem condição e sem limite; nesse caso, não aparece indicação de filtro ativo. Salvar aplica somente a condição da aba ativa e recalcula a quantidade por hits com o filtro efetivo, limitada por count, enquanto cancelar mantém a versão salva. Limpar e salvar recalcula o total sem filtro. A inclusão reaproveita o resultado ou a contagem pendente, sem repetir a consulta. Fechar o formulário aborta a leitura do esquema e impede que uma resposta antiga substitua uma nova edição. Falha de esquema tem nova tentativa e não bloqueia o retângulo ou count.

O parser XSD cobre declarações e herança locais, tipos simples reconhecidos e propriedades geométricas GML. Não resolve imports remotos nem todas as restrições possíveis de XSD; campos complexos/repetidos não reconhecidos não são oferecidos. O serviço mantém a validação final dos valores e dos operadores. Não foi acrescentada edição WKT, opcional no PRD. O mapa de edição descarta fonte, camadas, interação e observador ao fechar ou trocar de aba.

Na prova inicial, o teste do proxy recusava DescribeFeatureType; os testes dos geradores e da montagem da URL também confirmaram ausência do comportamento. O cenário Playwright de atributos falhou pela ausência da aba antes da implementação visual. Após a implementação, passaram 39 testes unitários e os 25 cenários Playwright de filtros, fluxo e progresso emitiram resultado aprovado. O processo Playwright foi interrompido durante o encerramento do servidor, após esses resultados, como nas execuções anteriores deste ambiente. A revisão independente encontrou e corrigiu a atualização do operador ao trocar campo e a preservação dos rascunhos ao salvar sem filtro efetivo. Foram inspecionadas capturas em desktop e celular, com mapas externos bloqueados pelas fixtures. O build final passou; a verificação de tipos mantém os 26 erros e dois avisos legados, sem novos diagnósticos nos módulos alterados. A compilação avisa sobre um pacote JavaScript acima de 500 kB; não foi alterado o limite do aviso.

Os testes do proxy verificam DescribeFeatureType com tipo explícito, rejeição de parâmetros ambíguos, preservação do esquema/Content-Type e recusa de hosts fora da autorização WFS, inclusive hosts autorizados apenas para WMS. DNS público, bloqueios de redes privadas e redirecionamentos, timeout, limites e exceção TLS permanecem sob as regras existentes. A disponibilidade dos serviços e a interoperabilidade dos operadores ainda precisam de validação manual em serviços reais; resultados simulados não comprovam isso.

### Correções de contagem e apresentação após salvar filtros

Em 08/12/2026, foram reproduzidos dois defeitos: salvar não recalculava o título, pois hits ocorria somente na inclusão; e o texto temporário Preparando consulta disputava a linha com título, ícones e aviso de filtro ativo. Na captura de 320 px, o título ficou disposto em caracteres verticais. Os testes de regressão falharam antes da correção: quantidade esperada ausente e redução de largura superior a 120 px durante a espera.

O recálculo agora começa ao salvar e usa a mesma rotina das contagens iniciais. Cada FeatureType mantém um pedido cancelável; resultados substituídos não atualizam o filtro atual nem selecionadas com outros critérios. A inclusão é imediata e preserva o indicador de contagem pendente nas selecionadas. O aviso de filtro ativo fica abaixo do título e das ações, que mantêm espaço estável durante a espera. A documentação do PRD foi atualizada antes dessa mudança.

Validação: 40 testes unitários aprovados e 29 cenários de interface emitiram resultado aprovado, verificando salvar/limpar antes de incluir, ausência de hits duplicados na inclusão, contagem filtrada tardia nas selecionadas, descarte de resposta substituída e estabilidade da largura em 1280 e 320 px, além dos fluxos anteriores de filtros, carregamento e progresso. O processo Playwright foi interrompido no encerramento após esses resultados, como nas execuções anteriores deste ambiente. A revisão independente não encontrou pendências. O build passou; o check mantém os 26 erros e dois avisos legados, sem novos diagnósticos nos arquivos alterados. Os serviços externos foram simulados.
