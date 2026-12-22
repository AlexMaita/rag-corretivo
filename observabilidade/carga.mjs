// Faz 30 perguntas seguidas para passar do limite por minuto e disparar o alerta. Uso: node observabilidade/carga.mjs
const url = process.env.API_URL ?? 'http://127.0.0.1:4221';
const contagem = {};
for (let vez = 0; vez < 30; vez++) {
  const resposta = await fetch(`${url}/api/perguntas`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pergunta: 'Vale a pena a minha empresa disputar o pregão de São Tomé?' }),
  });
  await resposta.text();
  contagem[resposta.status] = (contagem[resposta.status] ?? 0) + 1;
}
console.log('Respostas por status:', contagem);
