# Geo_Explorer_INDE

Aplicação web para descobrir e visualizar camadas WMS e feições WFS de geosserviços publicados por instituições participantes da Infraestrutura Nacional de Dados Espaciais (INDE). O projeto está **em desenvolvimento e testes**. A implementação atual usa SvelteKit, Svelte, TypeScript, Tailwind CSS e OpenLayers.

## Aviso de desenvolvimento, testes e isenção de garantias

Esta aplicação está **em desenvolvimento e testes** e pode conter erros, apresentar resultados incompletos ou ficar indisponível. É fornecida **no estado em que se encontra, sem garantias de uso, funcionamento, disponibilidade, precisão ou adequação a qualquer finalidade**. O uso é por conta e risco do usuário. Antes de usar mapas ou metadados em análises ou decisões, valide os resultados de forma independente junto às fontes responsáveis.

## O que já funciona

- Em WFS 2.0, o ícone **Filtrar** abre abas de retângulo envolvente, atributos e relação espacial, com limite de feições comum. É possível desenhar no mapa; os campos vêm de DescribeFeatureType e o XML é gerado internamente. Se a leitura do esquema falhar, retângulo e limite continuam disponíveis. Para alterar filtros de uma camada já incluída, remova e inclua novamente.

- Camadas WFS exibem “Carregando feições…” e barra de progresso durante a leitura das geometrias. Com total conhecido, a barra mostra recebidas/total e percentual. WFS 2.0 com total conhecido ou limite `count` superior a 1.000 é carregado em lotes, respeitando o menor dos dois quando ambos estão disponíveis. Outros casos mantêm uma resposta, sem avanço intermediário simulado. Nas selecionadas, o botão de paleta permite alterar cor e tipo da linha, cor do preenchimento ou deixar sem preenchimento, sem baixar novamente os dados.
- A partir de 3.000 feições anunciadas ou recebidas, o WFS usa VectorImageLayer para melhorar a navegação. Camadas menores usam VectorLayer. A troca preserva dados e estilo, sem novo download; durante zoom, a imagem pode ficar temporariamente menos nítida.

- A Home oferece acesso ao visualizador.
- O visualizador apresenta uma lista única de catálogos obtida pela rota adaptada da INDE. O IBGE é desdobrado por departamento; as demais instituições mantêm os catálogos fornecidos pela fonte.
- A escolha do catálogo preenche a URL WMS GetCapabilities. É possível informar a URL de outro serviço WMS no mesmo campo; o botão de consulta lê `GetCapabilities`. A busca filtra as camadas e preserva a hierarquia dos grupos WMS.
- Camadas com `Name` podem ser adicionadas ao mapa. A lista compartilhada **Camadas selecionadas** permite consultar a legenda e remover a camada. Uma falha de `GetMap` retira a camada do mapa e da lista, permitindo nova tentativa.
- Quando a camada anuncia `MetadataURL`, a ação **Metadados** abre `/metadado` para apresentar registros ISO interpretáveis. Se a leitura falhar, a página oferece o endereço original.
- A requisição inicial de `GetMap` usa o estilo padrão do servidor (`STYLES=`). A legenda padrão é solicitada por `GetLegendGraphic` quando o serviço anuncia essa operação em formato compatível.

O escopo integrado é **WMS e WFS**. Na seção WFS, escolha o catálogo, clique em **Listar feições**, busque um tipo e adicione ao mapa. Cada título apresenta a quantidade obtida por GetFeature, com spinner individual durante a contagem. A mesma lista **Camadas selecionadas** reúne os dois protocolos e permite remover as entradas. A consulta por clique está disponível no botão de informação no canto superior direito do mapa: WMS usa `GetFeatureInfo` quando suportado; WFS apresenta os atributos das feições já carregadas. Os resultados identificam camada e origem; clique novamente para consultar outro ponto ou desative o botão para encerrar. WCS e descoberta CSW pertencem a etapas futuras.

## Executar localmente

Requisitos: Node.js 24 e npm 10 ou superior. A implantação usa o runtime Node.js 24 do Vercel.

```sh
npm install
npm run dev
```

Abra o endereço local exibido pelo Vite. Na Home, entre em **Visualizador**, escolha um catálogo, clique em **Listar camadas**, busque uma camada e use a ação ao lado do nome para adicioná-la ao mapa. O painel lateral pode ser recolhido e reaberto. A ação de metadados só aparece quando o serviço anuncia um endereço utilizável.

## Verificações

```sh
npm test
npm run test:e2e:install
npm run test:e2e
npm run check
npm run build
npm run preview
```

`npm test` executa os testes unitários. A instalação do navegador Chromium para Playwright (`test:e2e:install`) é necessária antes da primeira execução dos testes de interface. `npm run check` verifica Svelte e TypeScript. `npm run build` gera a aplicação, e `npm run preview` permite conferir localmente essa versão. Não há script `lint` configurado no `package.json`.

Os testes de interface usam respostas simuladas dos serviços externos. Resultados aprovados nesses testes não comprovam a disponibilidade dos catálogos públicos. O projeto usa `adapter-vercel` com Node.js 24. Configuração, atividades, alerta residual de dependência de build e conferências antes da publicação estão em [implantação no Vercel](src/docs/deployment.md).

## Dados externos e limitações

Os catálogos, mapas e metadados vêm de instituições externas. Endereços podem estar indisponíveis, lentos, incompletos ou responder em formatos incompatíveis. A aplicação tenta o proxy do servidor quando uma requisição direta do navegador falha por rede ou CORS. O proxy restringe os destinos aos catálogos autorizados e aplica limites de tempo e tamanho; serviços informados manualmente fora da INDE dependem de acesso direto permitido pelo navegador e pelo servidor de origem. Há uma exceção localizada para falhas reconhecidas de certificado em destinos autorizados, explicada em [segurança do proxy](src/docs/seguranca-proxy.md). A leitura amigável de metadados cobre registros ISO interpretáveis; registros publicados apenas como HTML podem exigir abertura pelo endereço original.

## Documentação do projeto

- [PRD](src/docs/PRD.md): escopo, requisitos e critérios de aceite.
- [Arquitetura](src/docs/architecture.md): rotas, componentes, integrações e limitações conhecidas.
- [Plano de implementação WMS](src/docs/implementacao-wms.md): incrementos e registros de validação.
- [Implementação WFS](src/docs/implementacao-wfs.md): fluxo, contagem, spinner, contratos, segurança, testes e limitações de volume.
- [Segurança do proxy](src/docs/seguranca-proxy.md): limites atuais e pontos para avaliação antes de publicar.
- [Implantação no Vercel](src/docs/deployment.md): atividades de segurança, configuração e validações para publicação.
- [Reflexões sobre dados volumosos](src/docs/reflexoes-dados-volumosos.md): questões futuras para WFS e WCS.
- [AGENTS.md](AGENTS.md): orientações de trabalho neste repositório.
