# Auditoria de estabilidade do Finanças Premium

Auditoria realizada na branch `audit/stability-batata`, a partir da revisão `52e04ef`. Os testes usaram dados sintéticos, serviços simulados e um build Android debug local. A interface, o formato dos lançamentos e o esquema do banco foram preservados.

## Correções

| Área | Correção |
| --- | --- |
| Microfone e conversação | A conversa manual assume o microfone enquanto o diálogo está aberto, mesmo quando a chamada automática está armada. O microfone volta após a resposta ou após falhas transitórias, com pausa após três falhas manuais consecutivas. Fechar o diálogo manual, bloquear a tela ou ocultar o aplicativo cancela a escuta manual. A chamada automática continua condicionada à autorização anterior e ao app visível e desbloqueado. |
| Android e Vosk | Os callbacks Android verificam a identidade do reconhecedor que os emitiu. Eventos atrasados deixam de interromper o Vosk durante a troca de motor. A transcrição parcial é preservada quando a final fica vazia. Após o evento de fim de fala, a espera pelo resultado final fica limitada a 3,5 segundos. O Vosk reaproveita um único carregamento em andamento, limpa temporizadores ao cancelar e trata falhas de captura como recuperáveis. |
| Fala da Batata | A saudação respeita a visibilidade do app e as preferências de voz. A síntese nativa divide respostas longas e a conversa espera a última parte terminar antes de rearmar o microfone. Alertas financeiros não interrompem a conversa manual. Operações de voz canceladas enquanto aguardam a ponte nativa deixam de iniciar depois. |
| Faturas e competência | Pedidos como “qual é o total da minha fatura?” retornam apenas o valor do perfil selecionado. Consultas de todos os perfis mantêm o detalhamento e o total geral. O detalhamento soma em centavos e agrupa os lançamentos em uma única passagem. Edições protegem meses com cópia arquivada divergente e recusam datas de compra inválidas. As parcelas já registradas continuam nas competências escolhidas. |
| Gravação e sincronização | O salvamento automático e o manual passam pelo mesmo fluxo de gravação condicional por revisão. Uma edição feita durante a sincronização entra na tentativa seguinte. Uma gravação local verificada continua válida se o carimbo auxiliar de tempo falhar. Se o estado principal já estiver no servidor, a retomada tenta completar as cópias mensais e o histórico usando a mesma revisão. As cópias são processadas em lotes de até quatro meses. |
| Versionamento | O fluxo de distribuição compara pacote, código e nome do APK com o Gradle e exige um código superior ao das tags Android existentes. A execução de distribuição é serializada. Nome do artefato e tag usam a mesma versão verificada. A branch de auditoria foi incluída nas verificações de CI, que compilam sem distribuir o APK. |

## Evidências de validação

- **Node.js:** 72 testes aprovados entre finanças, Batata, verificações Android e versionamento. As suítes cobrem centavos, faturas por perfil, parcelas registradas em meses distintos, transições de ano, recuperação de rascunhos e 300 sequências determinísticas de operações financeiras.
- **Chromium com Playwright:** comprovou saudação, resposta falada e específica do perfil, reativação do microfone após resposta e falha transitória, parada manual, edição durante uma gravação atrasada, recuperação do histórico após recarregar a página e preservação do novo lançamento ao virar dezembro para janeiro. A fala e o Supabase foram simulados.
- **TypeScript e Vite:** checagem de tipos e build web concluídos com configuração isolada.
- **Android:** Gradle compilou o APK debug e o APK de instrumentação. O teste unitário Android do projeto passou. A assinatura debug, o manifesto, o modelo em português e as quatro bibliotecas Vosk por ABI foram verificados no APK. Como o host do modelo é bloqueado nesta instância, os arquivos do modelo vieram do APK oficial v70, cuja assinatura foi conferida pelo SHA-256 previsto no fluxo de distribuição. O verificador de versão rejeitou o APK local v70 ao usar as tags existentes e aceitou os mesmos metadados com uma referência de teste v69.
- **CI:** os dois YAML alterados foram validados localmente. A execução remota dos workflows e o teste instrumentado no Android permanecem pendentes.

### Reproduzir a regressão web

A aplicação deve estar em uma porta local. O teste intercepta o destino sintético `https://example.invalid` e bloqueia as demais requisições externas do navegador.

```sh
node --experimental-strip-types --test tests/*.test.*
pnpm run check
VITE_SUPABASE_URL=https://example.invalid VITE_SUPABASE_KEY=sb_publishable_test_only pnpm run build
VITE_SUPABASE_URL=https://example.invalid VITE_SUPABASE_KEY=sb_publishable_test_only pnpm run dev --port 3001 --strictPort
```

Em outro terminal, com Playwright para Python instalado e Chromium disponível, execute:

```sh
FIN_CHROMIUM_PATH=/usr/bin/chromium python tests/browser-stability.py
```

## Validação pendente em celular real

1. **Reconhecimento e permissões.** Testar a primeira concessão de microfone, negativa, revogação, Android com e sem reconhecedor local em português e Vosk em modo avião. Confirmar a troca de motor em silêncio, erro e reconhecimento parcial.
2. **Conversação e áudio.** Realizar vários turnos, testar microfone e síntese com Bluetooth e sem rede, verificar o tempo até a próxima escuta e testar pausa, bloqueio, chamada telefônica e retorno ao app. Medir o consumo em uma sessão longa com chamada automática.
3. **Dados.** Em uma conta de homologação, registrar parcelas em competências distintas, alternar meses, encerrar o app após salvar offline e retomar a sincronização. Testar edições concorrentes em dois celulares e conferir estado principal, cópias mensais, histórico e resolução de conflitos.
4. **APK.** Em uma distribuição interna autorizada, instalar uma revisão de código superior com a chave oficial por cima da versão estável e conferir notificação, validação da assinatura e preservação dos dados. A versão desta auditoria permanece 1.59, código 70.

Nenhum APK foi publicado. Não houve merge na branch `mobile-android` nem alteração no banco de produção.
