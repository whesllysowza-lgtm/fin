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

## Segunda rodada da auditoria

A revisão encontrou um risco no encerramento do Vosk se o cancelamento lançasse uma exceção. O cancelamento e a liberação do serviço agora têm tratamento independente. O teste instrumentado do contexto Android também foi corrigido para reconhecer o identificador real do app. O executor roda a instrumentação e o teste de teclado separadamente, para que uma falha na instrumentação não esconda o resultado do teclado.

Os 58 alertas iniciais do pnpm incluíam 1 crítico e 38 de severidade alta. As versões vulneráveis foram atualizadas nos dois lockfiles. As novas auditorias do pnpm e do npm encerraram com código zero e nenhum alerta retornado pelo registro consultado. Um `npm ci` limpo, os 72 testes Node.js, o teste unitário Android, o Chromium com Supabase simulado, a checagem TypeScript e os builds passaram novamente.

O APK de homologação é uma instalação separada, identificada como `com.whesllysowza.financaspremium.homolog`. O empacotamento release local foi conferido pelo manifesto, incluindo o nome “Finanças Premium Homologação” e a ausência do atributo de depuração. A separação protege o armazenamento do app oficial e permite testar com uma conta e um projeto Supabase de homologação. O instalador interno de atualizações oficiais fica desativado nesse pacote. O fluxo do GitHub assina o candidato com a chave oficial já usada pelo projeto e confere o certificado antes de disponibilizá-lo como artefato temporário.

Na [rodada final do GitHub Actions](https://github.com/whesllysowza-lgtm/fin/actions/runs/48199830595), os dois jobs passaram. O emulador Android API 35 registrou **OK (2 tests)**, incluindo o carregamento do modelo Vosk e a aceitação de áudio de teste, e o smoke test do teclado passou. Os cenários de microfone real, Bluetooth, modo avião e interrupções continuam reservados ao aparelho físico.

O runner confirmou a presença dos quatro segredos de assinatura oficial e pulou a geração do APK instalável porque faltam `FIN_HOMOLOG_SUPABASE_URL` e `FIN_HOMOLOG_SUPABASE_KEY`. Configure essas variáveis em **Settings → Secrets and variables → Actions → Variables**, com a URL e a chave `publishable` do projeto de homologação. Em seguida, execute novamente o workflow aprovado da branch de auditoria. O APK assinado deverá aparecer como artefato `Financas-Premium-Homologacao`. O build local foi usado apenas para verificar o empacotamento, com backend sintético e sem assinatura oficial.

## Homologação Supabase e APK assinado

O alvo autorizado é o projeto `mpjkmdxqpqqnulxeplfw`. O workflow verificou o host e a chave pública contra a API de autenticação, que retornou HTTP 200. A implantação do banco aceita apenas conexões administrativas desse projeto e exige TLS com verificação do servidor.

As nove migrações passaram em PostgreSQL 17 isolado, tanto pela suíte SQL quanto pelo Supabase CLI 2.84.2. Uma segunda execução do CLI confirmou que não havia migração pendente. A suíte verificou privilégios anônimos, gravação pelo titular, histórico, revisão mensal, isolamento entre duas contas fictícias e reversão dos dados. O teste web com voz e Supabase simulados, os 73 testes Node.js, TypeScript e o build web também passaram.

A execução de [validação Supabase](https://github.com/whesllysowza-lgtm/fin/actions/runs/48202432368) confirmou a falta dos segredos administrativos `FIN_HOMOLOG_DATABASE_URL` e `FIN_HOMOLOG_SUPABASE_ACCESS_TOKEN`. As migrações e as Edge Functions ainda precisam ser aplicadas ao projeto remoto. O token de gerenciamento é necessário para as Edge Functions. O workflow configura Gemini e envio de e-mail como desativados na homologação.

O GitHub Actions disponibilizou um [APK de homologação com o certificado oficial verificado](https://github.com/whesllysowza-lgtm/fin/actions/runs/48202022708/artifacts/16235639261), empacotado em ZIP. O pacote `com.whesllysowza.financaspremium.homolog` mantém o app oficial instalado e usa armazenamento próprio. Os testes de instalação e abertura podem começar. A sincronização financeira integrada depende do esquema remoto.

A [execução Android desta rodada](https://github.com/whesllysowza-lgtm/fin/actions/runs/48202022708) também passou no teste unitário Android, em dois testes instrumentados e no teste de teclado. O novo artefato expira em 16 de dezembro de 2026.

## Rodada dedicada à Batata

No commit `8111001`, a solicitação de microfone do Android passou a esperar a volta ao primeiro plano quando a concessão da permissão interrompe a atividade. A síntese passou a distinguir falha de início de reprodução de falha durante a fala. O reconhecedor local pode ser usado mesmo quando o serviço geral do Android está indisponível. A conversa manual usa o mesmo agendamento para voltar a escutar depois da resposta, inclusive após falhas de síntese.

“Bom dia”, “boa tarde” e “boa noite” são tratados como saudações explícitas. A verificação de encerramento continua disponível com pedidos como “posso fechar?” ou “está tudo salvo?”. Consultas nominais usam o perfil cadastrado na conta, incluindo perguntas subsequentes, sem mudar o perfil selecionado na tela. Os cálculos continuam usando as regras existentes.

Confirmações de novos lançamentos e edições conferem o conteúdo no armazenamento local antes de anunciar sucesso. A confirmação informa que a sincronização online ainda não foi confirmada. O ícone e o layout geral mantiveram o estilo existente.

Passaram 76 testes Node.js, TypeScript, build web, compilação Android e teste unitário Android. No Chromium, serviços de voz simulados verificaram vários turnos consecutivos, as três saudações, ausência de sobreposição entre captura e fala, falhas de reconhecimento e de síntese, consulta de outro perfil, parada explícita e erro de armazenamento sem confirmação falsa.

No GitHub Actions, o job de instrumentação passou em dois testes Android e no teste de teclado. O APK separado de homologação foi compilado e assinado, com conferência do certificado oficial. O arquivo ZIP está disponível até 16 de dezembro de 2026. [APK desta rodada](https://github.com/whesllysowza-lgtm/fin/actions/runs/48203494662/artifacts/16237503734)

A validação em aparelho físico continua necessária. Teste a primeira permissão do microfone, a recusa e a nova concessão, pelo menos cinco turnos consecutivos, o modo avião com Vosk e a retomada após alternar de aplicativo. A síntese e o reconhecimento do navegador foram simulados. O emulador verificou o ambiente Android e o modelo Vosk, sem validar o microfone de um celular real.

O job paralelo de compilação Android falhou na primeira tentativa. A reexecução do mesmo commit passou, assim como o job de instrumentação e assinatura. [Execução final](https://github.com/whesllysowza-lgtm/fin/actions/runs/48203494662)
