# Distribuição Android

A chave permanente pertence ao titular do aplicativo. Nunca adicione a chave privada ou senhas ao Git.

Configure os secrets ANDROID_KEYSTORE_B64, ANDROID_STORE_PASSWORD, ANDROID_KEY_PASSWORD e ANDROID_KEY_ALIAS no repositório. Execute manualmente o workflow Android APK Distribuição na branch mobile-android. Ele assina o APK, verifica a assinatura, executa o teste de teclado e publica o APK como release android-v<versionCode>. Incremente versionCode a cada distribuição. O instalador interno verifica a assinatura e o pacote antes de solicitar a atualização ao Android.

Registre com.whesllysowza.financaspremium e o certificado de assinatura no Android Developer Console. A verificação do Google e a aprovação do Play Protect são independentes da compilação. Não desative o Play Protect. Antes de migrar do APK de teste, exporte o backup e confira a sincronização; assinaturas diferentes impedem atualização direta.
