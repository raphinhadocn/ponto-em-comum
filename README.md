# PERTENCER

Comunidade para descobrir atividades, iniciativas e condições de acesso em Palhoça, Santa Catarina.

## Terminal

Com Node.js 24 instalado, execute na raiz do projeto:

    node server.mjs

Abra http://localhost:4173. O SQLite é criado em data/pertencer.sqlite. Para rodar a suíte, execute node --test.

## Render

Conecte o repositório ao Render e importe render.yaml como Blueprint. A configuração executa os testes antes de iniciar o serviço e usa /healthz para verificar a disponibilidade.

O Blueprint usa plano Starter e disco persistente de 1 GB, ambos cobrados pelo Render quando provisionados. O disco mantém o SQLite em /var/data/pertencer.sqlite entre reinícios e deploys. O serviço usa uma instância. O Render fornece PORT.

Para habilitar revisão humana, crie a conta adulta responsável e configure MODERATOR_USER_ID com o identificador user.id retornado por /api/me enquanto essa conta estiver conectada.

## Fluxos para a banca

1. Crie uma conta adulta, escolha um avatar e complete o perfil.
2. Abra um clube, entre, publique e explore o fórum.
3. Filtre eventos e registre interesse. Confira em Perfil → Ver salvos.
4. Abra um projeto ou oportunidade e consulte a fonte responsável.
5. No mapa, abra um local, consulte o endereço e registre avaliações por dimensão.
6. Use uma segunda conta para testar comentários, curtidas, bloqueios, denúncias e notificações.

As fichas informam fontes e data de consulta. Inscrições e candidaturas acontecem nos canais das organizações. A área de oportunidades apresenta canais de consulta. O mapa esquemático oferece rotas por endereço. As contas são restritas a maiores de 18 anos neste MVP. A Neura é uma ajuda ilustrada com orientações do aplicativo.

## Doações de equipamentos

A aba Doações permite anunciar equipamentos gratuitos com categoria, estado de conservação, bairro e foto opcional. Pessoas com conta podem enviar uma mensagem de interesse. Quem anunciou escolhe uma pessoa e reserva o equipamento. A pessoa escolhida vê o contato informado pelo anunciante enquanto a reserva está ativa. Depois da entrega, o anunciante marca o item como doado.

## Estrutura

- dist contém o aplicativo web e os catálogos com fontes.
- worker contém a API, a autenticação e a persistência SQLite.
- tests verifica cadastro, sessão, participação e avaliações.
