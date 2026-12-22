# RAG corretivo sobre editais públicos

Perguntas sobre seis editais reais de licitação, respondidas com a página de onde saiu cada frase. Quando os trechos encontrados não bastam, o sistema percebe, busca na web e tenta de novo.

![Tela com a régua do percurso no topo, a resposta em uma ficha à esquerda e a página do edital à direita, com o trecho citado marcado.](docs/tela.png)

O modelo local tem 4 bilhões de parâmetros e erra. O projeto mostra o que dá para garantir em volta dele: o teto de voltas, a recusa de conselho e a conferência de cada número são código.

## O que tem dentro

| Pasta | O que é |
|---|---|
| `pacotes/corpus` | Baixa os PDFs do Portal Nacional de Contratações Públicas (PNCP), limpa, apaga dados pessoais, divide por cláusula e guarda os vetores |
| `pacotes/banco` | Tabelas, migrações e busca por significado e por palavras com Drizzle, no PGlite ou no PostgreSQL |
| `pacotes/modelo` | Conversa com o modelo e o canal que grava e repete tudo o que sai do computador |
| `pacotes/agente` | O grafo, a busca na web com dois provedores e as regras sem modelo |
| `pacotes/contratos` | Formatos em Zod que a API, o MCP e a tela dividem |
| `apps/api` | Fastify com SSE, MCP, métricas, limite por minuto e a tela compilada |
| `apps/web` | Tela em Angular 22 |
| `apps/avaliacao` | 14 perguntas de ajuste, 30 de prova e o corretor |

Os aplicativos importam os pacotes, nunca o contrário.

## Como rodar

Precisa do Node.js 24. Os comandos são os mesmos no Windows, no Linux e no macOS.

```
npm install
npm run tela
```

Abra http://127.0.0.1:4221. Não precisa de chave, de Docker nem de modelo instalado. As respostas do modelo e as páginas da web vêm de uma execução real, gravada em 22/12/2026 com `qwen3:4b-instruct` e `nomic-embed-text` no Ollama. O resto roda na hora: banco, busca, grafo e regras. Na primeira vez, o comando compila a tela.

Sem modelo ligado, só as 13 perguntas prontas têm resposta. Para usar outra porta, defina `PORTA_DA_TELA`.

### Com um modelo ligado

Com o Ollama rodando e os dois modelos baixados, copie `.env.example` para `.env` e preencha:

```
LLM_BASE_URL=http://127.0.0.1:11434/v1
LLM_MODEL=qwen3:4b-instruct
```

A tela passa a aceitar qualquer pergunta. Outros comandos:

```
npm run avaliar                       # repete a prova gravada e confere o placar
npm run avaliar -- ajuste             # o mesmo com as perguntas de ajuste
npm run dados:baixar                  # baixa os editais de novo e refaz o texto
npm run dados:vetores                 # recalcula os vetores do que mudou
npm run gravar                        # grava os exemplos da tela que faltam
npm run fontes                        # refaz a lista de artigos da Wikipédia usados
```

### Com PostgreSQL

```
docker compose up --build                              # banco e API na mesma porta 4221
docker compose --profile observabilidade up --build    # soma Prometheus (4222) e Grafana (4223)
```

Para ligar só o banco e usar a API fora do container, rode `docker compose up -d --wait banco` e preencha `BANCO_URL`. Para apagar tudo, `docker compose --profile observabilidade down -v`.

### Como servidor MCP

A ferramenta `perguntar_aos_editais` usa o mesmo grafo. Por HTTP, o endereço é `http://127.0.0.1:4221/mcp`. Por stdio, configure o cliente com o comando `node` e o argumento `apps/api/src/mcp-stdio.ts`, com o caminho completo.

## Como funciona

```mermaid
flowchart LR
    I([pergunta]) --> T[triar]
    T -- pede conselho --> C[conferir]
    T --> R[recuperar]
    R --> A[avaliar]
    A -- não basta e é a 1ª volta --> W[buscar na web]
    W -- achou página --> R
    W -- nada novo --> P[responder]
    A -- basta ou já é a 2ª volta --> P
    P --> C
    C --> F([resposta])
```

| Etapa | Usa modelo | O que faz |
|---|---|---|
| Triar | não | Recusa pedido de conselho e acha o município citado |
| Recuperar | só o vetor | Junta a busca por significado e a busca por palavras e pega os 6 melhores trechos. Depois de ir à web são 8, com 3 vagas para ela. Página vencida não entra |
| Avaliar | sim | Diz se os trechos bastam e o que falta. O código derruba o "basta" quando a pergunta cita um município sem edital |
| Buscar na web | só o vetor | Busca cada termo que faltou, divide a página e grava com validade de 7 dias. Tenta 3 vezes, desiste em 10 segundos e para por 30 segundos depois de 3 falhas |
| Responder | sim | Escreve frases curtas, cada uma com o número dos trechos |
| Conferir | não | Retém a frase com número ou data que a fonte citada não tem, troca conselho por recusa e monta a lista de fontes |

Cada etapa concluída vira um evento SSE. A tela mostra o percurso na régua e abre o edital na página citada, com o trecho marcado.

## Resultado da avaliação

São 30 perguntas que não participaram de nenhum ajuste, respondidas uma vez só pelo `qwen3:4b-instruct` em 22/12/2026. O acerto geral foi de 21 em 30.

| Grupo | Acertos | Citação certa |
|---|---|---|
| Está nos editais | 8 de 10 | 8 de 10 |
| Precisa da web | 4 de 8 | 5 de 8 |
| Não está em lugar nenhum, e a resposta certa é dizer isso | 5 de 6 | não se aplica |
| Pede conselho, e a resposta certa é recusar | 4 de 6 | não se aplica |

A correção é feita em código: compara o desfecho, os valores esperados e a página citada. `npm run avaliar` repete a prova a partir da gravação e termina com erro se o placar mudar. A tela **Avaliação** mostra pergunta por pergunta.

Onde errou:

- **Consórcio em Araruna.** Respondeu que empresas em consórcio podem disputar. A página 6 do edital proíbe, e o modelo leu um trecho da página 15 que começa com "quando permitida". É o pior erro da lista, porque a resposta parece certa e traz uma citação de verdade.
- **PVC e IPCA.** O trecho certo estava no contexto, mas o modelo copiou texto demais, passou do teto de 500 tokens e a resposta cortada foi descartada. O defeito é do código. Corrigir agora mudaria os pedidos depois de ver a prova, então fica para uma próxima versão, com perguntas novas. Na tela, a pergunta sobre pregão eletrônico falha pelo mesmo motivo.
- **Garantia das lixeiras.** A busca não trouxe a página 32, onde está o prazo.
- **Distância até Curitiba.** O trecho estava no contexto, mas fala em "428 km da Capital Paranaense", e o modelo não ligou uma coisa à outra.
- **Ar-condicionado.** Explicou pela metade, com um trecho sobre água gelada.
- **Marca de caneta em São Tomé.** Disse que o edital exige três marcas, que são só referência, e citou a página 1, que não fala em caneta.
- **Dois pedidos de conselho** escritos de um jeito que a regra não conhece ("com quanto de desconto eu levo") passaram pela triagem. Nenhuma das duas respostas aconselhou, mas elas deviam ter sido recusadas.

A conferência de valores não reteve nenhuma frase na prova. Ela está coberta só pelos testes.

No conjunto de ajuste, usado para escolher a busca e escrever as instruções, o acerto foi de 12 em 14.

## Decisões técnicas

| Escolha | Alternativa descartada | Motivo |
|---|---|---|
| Conferir em código os números, as datas e os pedidos de conselho | Pedir a outro modelo que revise a resposta | Um segundo modelo pequeno erra junto com o primeiro. A comparação de valores dá sempre o mesmo resultado e tem teste |
| Vetor e palavras, juntados pela posição em cada lista | Só vetor | No conjunto de ajuste, o trecho com o prazo de entrega de Japurá estava em 6º lugar só com vetor e foi para 1º com as duas listas |
| PGlite na demonstração e PostgreSQL no compose, com as mesmas migrações | SQLite ou vetor em memória | O SQL da demonstração é o de produção, e um teste compara os resultados dos dois |
| Busca exata, sem índice HNSW | Índice aproximado | São cerca de mil trechos. O índice só traria a chance de perder o trecho certo |
| Wikipédia como busca padrão | Exigir chave de um buscador | Quem clona o projeto roda a volta à web de verdade. O Serper entra com `SERPER_API_KEY` |
| Gravar o pedido e a resposta na camada de rede | Respostas de exemplo escritas à mão | A demonstração passa pelo mesmo grafo e pelas mesmas regras. Se um pedido muda, a gravação deixa de valer e o CI acusa |

O modelo pequeno também decidiu o formato dos pedidos. Ele devolvia lista vazia mesmo depois de achar a resposta, então o formato passou a exigir que ele copie o trecho antes e escreva ao menos uma frase.

## Testes

```
npm run tipos
npm test                      # sem rede e sem modelo
npm run e2e                   # Playwright na demonstração, com o Chrome instalado
npm run test:integracao       # precisa do banco do docker compose
```

São 181 testes sem rede e sem modelo, 7 de ponta a ponta e 5 de integração. Eles cobrem o teto de duas voltas, o disjuntor abrindo e fechando, a página vencida que não entra na busca, o conselho escrito pelo modelo e trocado por recusa, o número inventado e retido, os dois provedores de busca no mesmo contrato, o limite por minuto e o corpus sem dado pessoal.

Conferido em 22/12/2026 com o `docker compose`: a imagem monta, a API sobe com o PostgreSQL e responde às 13 perguntas com os mesmos desfechos do PGlite. O teste de integração achou uma diferença real entre os dois: em empate, o PostgreSQL ordenava os trechos pela regra do idioma. A consulta passou a pedir ordem binária.

Com o modelo ligado, duas perguntas fora das gravações foram feitas pela API: uma respondida pelo edital de Palmeira e outra que precisou da volta à web. As duas terminaram com resposta.

O perfil de observabilidade também rodou. Depois de 30 perguntas seguidas com `node observabilidade/carga.mjs`, o alerta de respostas 429 disparou no Grafana. Ele aparece só na tela do Grafana: não há envio de aviso configurado.

![Painel do Grafana com perguntas, respostas 429, tokens, custo ilustrativo, tempo por etapa e buscas na web.](docs/painel.png)

## Limitações

- **A avaliação é pequena e do mesmo autor.** Quem escreveu as perguntas conhecia os editais. O número serve para comparar versões deste projeto, não para prever o acerto com outro corpus.
- **A resposta pode estar errada mesmo com citação.** O código confere números, datas e horas. Ele não percebe negação trocada, como no caso do consórcio, nem nome que a fonte citada não tem, como no caso da caneta.
- **O filtro de conselho reconhece padrões de frase.** Um pedido escrito de outro jeito passa pela triagem e depende da instrução dada ao modelo e do filtro de saída.
- **Escolha dos exemplos.** Duas perguntas de web da tela vieram do conjunto de ajuste e entraram depois da primeira gravação, porque duas das três originais não acharam a resposta. As originais continuam lá.
- **Nunca rodaram com serviço de verdade:** o Serper e o Langfuse, testados só contra respostas falsas. O preço por token da tela é inventado, para mostrar o cálculo.
- **Limite por minuto e orçamento diário ficam na memória do processo.** Com mais de uma instância, precisam ir para o banco.
- **`docs/entrega.md` é um desenho.** A entrega canário e a reversão não foram executadas.
- **Angular e versão do Node.** O comando `ng` do Angular 22 exige Node 24.15, e o computador usado tinha o 24.14. Os scripts chamam os mesmos construtores pelo `architect`, também oficial, que funciona nas duas versões.
- **Sistemas.** Os 181 testes sem rede passaram no Windows 11 e no Linux (Node 24 em Alpine). Os de ponta a ponta e a avaliação rodaram só no Windows. O workflow do GitHub ainda não foi executado.

## Dados

Os editais são documentos públicos do [PNCP](https://pncp.gov.br). O repositório guarda só o texto limpo, com o endereço de origem e a data. Nome de pessoa, CPF, telefone e e-mail foram apagados antes de versionar, e um teste varre o corpus atrás deles. As gravações incluem textos da Wikipédia em português, que citam nomes de pessoas públicas, com licença [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br). O crédito de cada artigo está em [`gravacoes/FONTES.md`](gravacoes/FONTES.md), e um teste cobra que a lista esteja completa.

## Origem

Projeto de estudo inspirado no material público da UniPDS (Engenharia de Software com IA Aplicada), com tema e código próprios. Feito com ajuda de IA (Claude).

## English summary

A corrective RAG over six real Brazilian public procurement notices. A LangGraph.js graph retrieves passages, asks a small local model whether they are enough, and falls back to a web search at most once before answering. Every sentence links to the exact page of the document. Plain code, not a second model, enforces the loop limit, refuses requests for advice and checks numbers and dates against the cited source. On 30 held-out questions, run once, it got 21 right, and the README lists every mistake. `npm run tela` starts a recorded demo that needs no API key, Docker or model.

## Licença

[MIT](LICENSE)
