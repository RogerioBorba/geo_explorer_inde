# Avaliação de sobrecarga do proxy

## Preparação para Vercel em 09/12/2026

A hospedagem alvo agora é Vercel com Node.js 24. O proxy recebe no máximo 4 MiB por resposta e mantém prazo de 65 segundos; a Function tem duração configurada de 90 segundos. As duas rotas de catálogo compartilham leitura limitada a 1 MiB, cache de cinco minutos e contenção de chamadas. O cache de hosts também tem cinco minutos: uma alteração da fonte pode levar quase dez minutos para refletir na autorização. A expiração após dez mil identidades foi corrigida. Contenção distribuída, carga e conferências no ambiente real continuam pendentes; detalhes e evidências em [deployment.md](deployment.md).

## Incremento WFS de 07/10/2026

O proxy admite WFS GetCapabilities, GetFeature e, desde a revisão visual de 08/12/2026, DescribeFeatureType. As duas últimas operações exigem TYPENAME/TYPENAMES não vazio; duplicações ou presença simultânea das duas grafias são recusadas. A autorização usa um conjunto separado de hosts, formado somente pelas URLs wfsGetCapabilities anunciadas na API adaptada INDE; autorização WMS ou de metadados não autoriza WFS. Operações de escrita continuam recusadas. As três contagens simultâneas do cliente não substituem os limites de frequência, concorrência, tamanho e tempo do servidor. Falhas ou HTTP 429 na contagem aparecem como quantidade indisponível, preservando descoberta e inclusão. Os controles de DNS público, protocolo, credenciais, redirecionamento, conteúdo e exceção TLS local continuam vigentes. Fluxo e limitações: [implementacao-wfs.md](implementacao-wfs.md).

Avaliação iniciada em 6 de outubro de 2026 e atualizada para Vercel em 9 de dezembro de 2026. Não é um teste de carga em produção. A quantidade de usuários ainda não foi dimensionada.

## Situação observada

O navegador tenta o serviço diretamente; em falhas de rede, recorre a `/api/get`. A imagem WMS usa `ImageWMS`: não abre uma requisição por mosaico, mas deslocamento, zoom e camadas simultâneas podem gerar várias imagens. Pedidos substituídos são cancelados. O corpo completo fica em memória no transporte para que o prazo também cubra sua leitura.

O proxy valida o destino com o catálogo adaptado, mantido em cache por cinco minutos com uma única atualização simultânea por instância. Falha na atualização não mantém uma autorização expirada. Uma conexão tem prazo de 65 segundos, recebe no máximo 4 MiB e não segue redirecionamentos. A tentativa excepcional por certificado pode abrir uma segunda conexão sequencial, dentro do mesmo prazo, somente para uma instituição catalogada.

O proxy aceita GetCapabilities, GetMap, GetLegendGraphic e GetFeatureInfo WMS, as leituras WFS descritas acima e leitura de metadados XML, inclusive GetRecordById em hosts de metadados catalogados. Destinos WMS usam hosts presentes nos campos de serviço do catálogo; metadados também podem usar os hosts de metadados catalogados. GetFeatureInfo exige LAYERS, QUERY_LAYERS e INFO_FORMAT não vazios, sem duplicações; as camadas consultadas devem pertencer a LAYERS. Somente hosts WMS já autorizados podem receber a operação; hosts exclusivos de WFS ou metadados não são autorizados. WCS não passa por esta rota. Respostas HTML, XHTML e SVG são convertidas em texto simples; todas as respostas externas recebem `Content-Security-Policy: sandbox` e `X-Content-Type-Options: nosniff`. XML, imagens e seus códigos HTTP são preservados. Isso protege a origem da aplicação mesmo quando um host catalogado publica conteúdo ativo em outro caminho.

Vinte respostas simultâneas no limite representariam **80 MiB de conteúdo**, antes das cópias de buffers e demais custos do servidor; o limite global padrão permite oito, totalizando até 32 MiB de conteúdo. Esses números são estimativas baseadas no código, não medições de memória. O prazo e o tamanho individual não evitam a sobrecarga acumulada.

## Política inicial implementada

Os valores abaixo são limites iniciais implementados por instância, ainda sujeitos a ajuste após medições no Vercel e testes de carga. A identidade do cliente vem de `getClientAddress()` do adaptador SvelteKit; se indisponível, os pedidos compartilham a identidade conservadora `desconhecido`.

| Controle | Valor padrão | Variável de ambiente | Finalidade |
| --- | --- | --- | --- |
| Frequência por cliente | 60 pedidos por minuto, com pico de 10 | `PROXY_REQUISICOES_POR_MINUTO`, `PROXY_PICO` | Conter repetição abusiva sem impedir navegação normal. |
| Concorrência por cliente | 4 chamadas ativas | `PROXY_SIMULTANEAS_CLIENTE` | Evitar que um único cliente ocupe todo o proxy. |
| Concorrência global por instância | 8 chamadas ativas | `PROXY_SIMULTANEAS_GLOBAIS` | Conter memória e conexões; confirmar com a memória disponível na hospedagem. |
| Concorrência por host | 4 chamadas ativas | `PROXY_SIMULTANEAS_HOST` | Reduzir pressão sobre um mesmo servidor OGC. |
| Cache de catálogo | 5 minutos e uma única atualização em curso | — | Evitar consultar a INDE a cada imagem; cache não substitui validação DNS de cada conexão. |
| Recusa por limite | HTTP 429 com `Retry-After` | — | Permitir mensagem clara e nova tentativa sem fila ilimitada. |

O teto global deve considerar tamanho máximo de resposta, cópias de memória e orçamento da instância. Os valores sugeridos não garantem capacidade: com oito respostas de 4 MiB ainda existem 32 MiB de conteúdo antes das cópias. Para instâncias menores, reduzir concorrência ou tamanho, ou estudar transporte em fluxo com prazo durante todo o corpo.

Não confiar diretamente em `X-Forwarded-For` informado pelo usuário. A identidade do cliente deve vir do adaptador e do proxy de entrada configurados na hospedagem. Pessoas numa mesma rede podem compartilhar IP; tratar esse limite como proteção operacional, não como identidade de usuário.

Em uma instância Node.js, contadores locais podem servir ao primeiro incremento. Em múltiplas instâncias ou funções, usar o controle compartilhado da plataforma ou um armazenamento adequado; limites locais se multiplicariam pelo número de instâncias. Cache em memória é transitório e não exige banco de domínio do produto.

## Validação antes da publicação

1. Executar carga contra um serviço simulado, sem atingir instituições públicas, com latência, corpo lento, falha TLS e respostas próximas do limite.
2. Comparar navegação normal com 1, 4 e 8 camadas e com vários clientes. Medir pedidos por minuto, conexões ativas, memória e latência; verificar que zoom e deslocamento continuam utilizáveis.
3. Confirmar recusa imediata com 429, `Retry-After`, liberação de vagas após aborto, timeout ou falha e ausência de fila ilimitada.
4. Confirmar uma atualização de catálogo para chamadas concorrentes, expiração do cache e ausência de autorização nova quando o catálogo não puder ser validado.
5. Registrar apenas métricas agregadas de volume, status, duração e concorrência, sem URLs completas, credenciais ou respostas externas.

O cache do catálogo e os limites de concorrência e frequência estão implementados. Antes da publicação pública, validar com carga simulada e configurar proteção distribuída no Vercel; os limites locais não cobrem o conjunto de instâncias.

## WFS e WCS nas etapas futuras

A reflexão detalhada está em [Reflexões sobre dados volumosos](reflexoes-dados-volumosos.md), separada do plano WMS.

O responsável destacou o risco de respostas vetoriais e raster grandes. Além do servidor, considerar memória, decodificação e processamento no navegador. Limites de frequência do proxy não resolvem esses custos do cliente.

Para WFS, estudar recorte espacial, seleção de atributos, limite de feições e paginação quando suportada, além de cancelamento e limite de bytes. Para WCS, estudar recorte espacial, resolução e tamanho estimado da cobertura antes da transferência. Evitar baixar conjuntos completos apenas para exibir uma pequena área.

Definir orçamentos de tamanho e memória a partir de fixtures representativas e medições nos dispositivos atendidos. O WFS já está integrado e usa o mesmo teto de transporte do proxy, com paginação nos casos documentados. Os 4 MiB não garantem que uma página caiba nem substituem um orçamento de memória no navegador. WCS permanece futuro.
