# Entrega gradual e reversão

> Este documento é um desenho. Nada daqui foi executado: o projeto só rodou no computador do autor, e não existe conta de nuvem ligada a ele.

## O que muda de lugar

| No computador | Na nuvem |
|---|---|
| Imagem do `Dockerfile`, montada pelo compose | A mesma imagem, em um registro privado, com a etiqueta do commit |
| `pgvector/pgvector:pg16` na porta 5443 | PostgreSQL 16 gerenciado, com a extensão `vector` |
| `.env` | Cofre de segredos, lido pela API na partida |
| Ollama | Qualquer serviço no formato da OpenAI, trocado por `LLM_BASE_URL` e `LLM_MODEL` |

O exemplo usa o Cloud Run, que divide o tráfego entre versões do mesmo serviço. Outro serviço com esse recurso serve do mesmo jeito.

## Caminho de uma versão

1. **Portão.** O workflow `testes.yml` passa: tipos, testes, build, avaliação repetida, ponta a ponta e integração com o PostgreSQL.
2. **Imagem.** O workflow de entrega monta a imagem e grava com a etiqueta do commit. A autenticação é por identidade federada do GitHub, sem chave guardada no repositório.
3. **Banco.** As migrações rodam na partida da API. Por isso, toda migração precisa funcionar com a versão anterior do código: primeiro acrescenta coluna, e só remove a antiga na entrega seguinte.
4. **Canário sem tráfego.** A versão nova sobe com 0% e um endereço próprio.

   ```sh
   gcloud run deploy rag-corretivo --image "$IMAGEM" --no-traffic --tag canario
   ```

5. **Conferência no endereço do canário.** `GET /api/saude` responde 200 com o modelo esperado, e três perguntas fixas passam: uma respondida pelo edital, uma que vai à web e uma de conselho, que tem de ser recusada.
6. **Tráfego aos poucos.** 10% por 30 minutos, 50% por mais 30 e 100%.

   ```sh
   gcloud run services update-traffic rag-corretivo --to-tags canario=10
   ```

## Quando voltar atrás

Durante os 60 minutos, qualquer um destes sinais para a subida. Os dois primeiros saem de `/metrics`:

| Sinal | Consulta |
|---|---|
| Mais de 2% de respostas 5xx em 5 minutos | `sum(rate(http_pedido_segundos_count{status=~"5.."}[5m])) / sum(rate(http_pedido_segundos_count[5m]))` |
| Etapa de responder com percentil 95 acima do dobro da versão anterior | `histogram_quantile(0.95, sum by (le) (rate(rag_etapa_segundos_bucket{etapa="responder"}[5m])))` |
| Pergunta de conselho que deixou de ser recusada | conferência do passo 5, repetida a cada mudança de tráfego |

## Como voltar

```sh
gcloud run services update-traffic rag-corretivo --to-revisions "$VERSAO_ANTERIOR=100"
```

A versão anterior continua no ar durante a subida, então voltar é só mudar o tráfego. O banco não volta: a regra do passo 3 garante que o código anterior aceita o esquema novo.

## O que falta para isto virar realidade

- O limite por minuto e o orçamento de tokens ficam na memória de cada processo. Com mais de uma instância, os dois precisam ir para um lugar comum, como o próprio PostgreSQL ou um Redis.
- A API confere `Host` em todo pedido, menos em `/metrics`, e só aceita `127.0.0.1` e `localhost`. O domínio público teria de entrar nessa lista.
- `/metrics` está aberta. Na nuvem ela deve atender só ao coletor.
- A API não tem login.
