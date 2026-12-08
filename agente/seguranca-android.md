# Segurança Android — etapa 1A

## Escopo
Aplicado à branch mobile-android, sem mudança de dados reais ou fórmulas financeiras.

- FileProvider restrito ao cache finance-updates; não compartilha a raiz do armazenamento externo ou cache inteiro.
- Proteção de recentes pelo Android 13+; FLAG_SECURE em segundo plano nas versões anteriores, sujeito ao comportamento do fabricante.
- Bloqueio opcional de capturas em Configurações > Segurança. Padrão mantém prints de suporte permitidos.
- Novas senhas e recuperação pelo APK exigem 12 caracteres. Login existente preservado. A política ainda precisa de enforcement no servidor.
- Verificação estática das configurações e auditoria de dependências separada da publicação.

## Próxima etapa: armazenamento criptografado
O localStorage síncrono contém rascunhos não sincronizados, cache, checkpoints e backups. Não limpar nem substituir esses dados durante a migração. Implementar adaptador nativo assíncrono com AES-GCM e chave Android Keystore, namespace por conta, escrita atômica e recuperação. Migrar cada registro somente após validação de leitura e comparação integral; manter recuperação até testar fechamento abrupto, falha de disco, atualização e modo offline. Não confundir a criptografia da sessão biométrica existente com a proteção dos lançamentos. Backups JSON exportados continuam sensíveis.

## Pendências
Bloqueio de sessão por inatividade com reautenticação, MFA, criptografia local, validação de senha no servidor, auditoria Android/Gradle, testes de UI autenticada e migração. Não mudar plano Supabase sem autorização; proteção contra senhas vazadas exige Pro ou superior.
