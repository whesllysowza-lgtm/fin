# Candidato de segurança Android 1.24

Esta branch não publica APK. Todos os testes usam dados fictícios. A versão de produção continua independente.

## Armazenamento
AES-256-GCM autenticado para rascunhos, cache, backups e checkpoints no localStorage, com nonce aleatório e nome do registro como dado autenticado. A chave de dados é mantida em memória durante o uso, protegida no disco por uma chave AES do Android Keystore. Isso protege contra extração dos arquivos sem a chave, não contra execução de código dentro do app, root ou comprometimento do aparelho. A migração valida os envelopes antes de escrever e substitui cada valor atomicamente, sem apagar o original antes. Se falhar, bloqueia abertura e permite tentativa sem redefinir dados. Backups exportados continuam JSON sem criptografia. Não instalar versão antiga sobre dados migrados; recuperação precisa de versão que compreenda os envelopes.

## Bloqueio
Opcional por conta, cinco minutos, requer biometria configurada. Mantém a tela financeira montada e oculta. O relógio do aparelho não é uma fonte de segurança forte. Em caso de biometria indisponível, reabrir com senha; registros já gravados são preservados.

## Dependências
Atualizações e overrides baseados no relatório da auditoria; versões maiores como tar precisam de teste de compilação. Não liberar enquanto auditoria de severidade alta, testes ou build falharem.

## Critérios adicionais antes de produção
Testar atualização por cima da 1.23 com dados fictícios e rascunho pendente, recuperação offline, reinício, bloqueio e biometria em aparelho físico. Validar espaço em disco e recuperação de backups. Fazer teste de integração RLS com duas contas de teste; não alterar dados reais. Revisar recuperação de senha e política no Supabase, sem mudar plano.
