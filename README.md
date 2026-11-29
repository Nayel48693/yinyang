# Yin Yang

Site privado para duas pessoas, construído com HTML, CSS e JavaScript (módulos ES), sem frameworks. Inclui autenticação, navegação, temas e upload de fotografias na galeria.

## Requisitos

- Projecto Firebase com Authentication (E-mail/palavra-passe) e Cloud Firestore activados.
- Conta Cloudinary com um upload preset unsigned.
- Dois utilizadores criados manualmente em **Authentication**.
- Node.js opcional para usar Firebase CLI; um servidor local como VS Code Live Server é suficiente para abrir o site.

## Configuração Firebase

1. Crie um projecto em [Firebase Console](https://console.firebase.google.com/).
2. Em **Authentication → Sign-in method**, active **E-mail/palavra-passe** e crie as duas contas. Não existe registo público no site.
3. Crie a base de dados Firestore.
4. A configuração Web do projecto `yinyang-7c4f9` já está em `firebase-config.js`. Se usar outro projecto, substitua os valores nesse ficheiro; `firebase-config.example.js` serve de referência.
5. Copie os UIDs dos dois utilizadores na Authentication e substitua `SUBSTITUIR_UID_ELE` e `SUBSTITUIR_UID_ELA` em `firestore.rules`.
6. Publique as regras em **Firestore Database → Rules**. Sem os UIDs correctos, as operações são negadas.
7. Em **Project settings → Your apps**, adicione `localhost` aos domínios autorizados de Authentication, se ainda não estiver incluído.

A configuração Web (incluindo a API key) identifica o projecto e não é uma credencial de acesso; a segurança depende das regras Firebase e dos UIDs autorizados.

O documento `users/{uid}` pode ser criado na consola Firestore com os campos `nome` (texto), `cor` (texto) e `papel` (`eu` ou `ela`). A aplicação usa o nome desse documento na navegação.

## Configuração Cloudinary

1. Crie uma conta Cloudinary e encontre o **Cloud name** no Dashboard.
2. Em **Settings → Upload → Upload presets**, crie um preset e defina **Signing Mode: Unsigned**.
3. Copie o Cloud name e o nome do preset para `CLOUD_NAME` e `UPLOAD_PRESET` no início de `js/cloudinary.js`. `cloudinary.example.js` serve de referência.
4. Restrinja o preset a imagens e configure limites de tamanho/formato adequados. O preset e o Cloud name são públicos no browser; nunca coloque um API secret no cliente.

O upload unsigned é feito directamente do browser e não permite apagar o ficheiro remoto. Ao apagar uma fotografia, a aplicação remove apenas o documento Firestore. As imagens enviadas ficam acessíveis através do URL Cloudinary; regras Firestore não tornam esses URLs privados.

`js/cloudinary.js` centraliza compressão, upload com progresso e construção de URLs optimizados. Os futuros formulários de imagens para presentes e recordações devem reutilizar `uploadImagem()` e guardar o URL e `publicId` nos respectivos documentos Firestore; não devem implementar uploads separados.

## Executar em localhost

1. Abra esta pasta no VS Code.
2. Inicie o **Live Server** a partir de `index.html` (ou use qualquer servidor HTTP estático local).
3. Aceda ao endereço local e entre com uma das duas contas.

Não abra os HTML directamente com `file://`: os módulos ES e os serviços Firebase precisam de um servidor HTTP(S).

## Temas

O selector na navegação permite escolher os ambientes e temas sazonais. A opção **Automático** aplica o tema sazonal conforme a data (Natal, Halloween, Páscoa e Ano Novo; por omissão, campo e flores). A preferência é guardada no dispositivo e sincronizada no documento Firestore `configuracoes/tema`.

## Estrutura

- `css/`: estilos base, paletas temáticas e componentes reutilizáveis.
- `js/`: inicialização Firebase, autenticação, temas, navegação, compressão/upload Cloudinary e páginas.
- `assets/`: imagens e SVGs a acrescentar nas fases seguintes.
- `firestore.rules`: acesso limitado aos dois UIDs configurados.
