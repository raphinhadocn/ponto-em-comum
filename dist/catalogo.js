const agendaSetur = 'https://seturpalhoca.com.br/eventos-galeria/';
const agendaPasseio = 'https://www.passeiopedrabranca.com.br/agenda/agenda-cultural-de-dezembro-1/';
const sescComunidade = 'https://www.sesc-sc.com.br/servicos/desenvolvimento-comunitario/sesc-comunidade-palhoca';
const clubeLeitura = 'https://www.sesc-sc.com.br/agenda/literatura/clube-de-leitura';
const projetoKarate = 'https://escolaapk.com.br/adote-um-karateca/';
const ifsc = 'https://www.ifsc.edu.br/en/campus-palhoca-bilingue';
const praiaAcessivel = 'https://www.cbm.sc.gov.br/index.php/blog-de-noticias/projeto-praia-acessivel-amplia-inclusao-nas-praias-catarinenses-com-cadeiras-anfibias';
const bibliotecaPublica = 'https://bpmp.multiacervo.com.br/servlet/hmih001';

const events = [
  {
    id: 'natal-magico-orquestras',
    name: 'Natal Mágico — orquestras na Praça 7',
    category: 'Cultura',
    description: 'A programação municipal anuncia a Orquestra Municipal da Rede de Ensino às 20h e a Orquestra Sinfônica da Rede Municipal de Ensino às 20h30.',
    source: 'https://seturpalhoca.com.br/2819-2/',
    organizer: 'Prefeitura de Palhoça',
    placeId: 'praca-sete-de-setembro',
    address: 'Praça 7 de Setembro, Centro',
    where: 'Praça 7 de Setembro · Centro',
    date: 'Sex., 4 dez. 2026 · programação das 19h às 21h30',
    startAt: '2026-12-04T19:00:00-03:00',
    endAt: '2026-12-04T21:30:00-03:00',
    mode: 'Presencial',
    audience: 'Programação para famílias',
    access: ['A programação inclui apresentações musicais. Libras, audiodescrição, assentos reservados e área de pausa não informados.'],
    tags: []
  },
  {
    id: 'oficina-lanternas-natal',
    name: 'Oficina de Lanternas de Natal',
    category: 'Cultura',
    description: 'Oficina de criação de lanternas conduzida por Pense com Arte, na agenda de dezembro do Passeio Pedra Branca.',
    source: agendaPasseio,
    organizer: 'Pense com Arte · Passeio Pedra Branca',
    placeId: 'passeio-pedra-branca',
    address: 'Rua da Universidade, s/n, Pedra Branca',
    where: 'Passeio Pedra Branca · Pedra Branca',
    date: 'Dom., 6 dez. 2026 · 15h às 17h',
    startAt: '2026-12-06T15:00:00-03:00',
    endAt: '2026-12-06T17:00:00-03:00',
    mode: 'Presencial',
    admission: 'Vagas limitadas',
    access: ['A agenda não informa idade mínima, adaptações de materiais ou recursos de comunicação.'],
    tags: []
  },
  {
    id: 'fabrica-doces-natal',
    name: 'A Fantástica Fábrica dos Doces de Natal',
    category: 'Cultura',
    description: 'Espetáculo de patinação artística sobre rodas na programação natalina divulgada pela Secretaria de Turismo.',
    source: agendaSetur,
    placeId: 'ginasio-nazareno-candido',
    address: 'Rua Trinta e Um de Março, Ponte do Imaruim',
    where: 'Ginásio Nazareno Cândido · Ponte do Imaruim',
    date: 'Dom., 13 dez. 2026 · 20h às 23h na agenda',
    startAt: '2026-12-13T20:00:00-03:00',
    endAt: '2026-12-13T23:00:00-03:00',
    mode: 'Presencial',
    audience: 'Programação para famílias',
    access: ['O espetáculo inclui música e elementos visuais. A fonte não informa Libras, audiodescrição, área de pausa ou assentos reservados.'],
    tags: []
  },
  {
    id: 'flipalhoca-pedra-branca',
    name: 'FLIPALHOÇA — Edição Pedra Branca',
    category: 'Cultura',
    description: 'Atividade literária de duas tardes na agenda cultural do Passeio Pedra Branca, com apoio de entidades culturais locais.',
    source: agendaPasseio,
    organizer: 'Programação do Passeio Pedra Branca',
    placeId: 'passeio-pedra-branca',
    address: 'Rua da Universidade, s/n, Pedra Branca',
    where: 'Passeio Pedra Branca · Pedra Branca',
    date: 'Sáb. e dom., 19 e 20 dez. 2026 · 13h às 20h em cada dia',
    startAt: '2026-12-19T13:00:00-03:00',
    endAt: '2026-12-20T20:00:00-03:00',
    mode: 'Presencial',
    access: ['A programação não informa Libras, audiodescrição ou recursos de leitura acessível para essa edição.'],
    tags: []
  }
];

const clubs = [
  {
    id: 'clube-leitura-sesc',
    name: 'Clube de Leitura do Sesc Palhoça',
    category: 'Cultura',
    description: 'Encontros gratuitos para conversar sobre livros na biblioteca do Sesc. A agenda publicada para Palhoça termina em 27 de novembro de 2026. Consulte a unidade sobre o próximo ciclo.',
    source: clubeLeitura,
    organizer: 'Sesc Santa Catarina',
    placeId: 'biblioteca-sesc-palhoca',
    address: 'Rua João Pereira dos Santos, 303, Ponte do Imaruim',
    where: 'Biblioteca do Sesc Palhoça · Ponte do Imaruim',
    access: ['Recursos de acessibilidade dos encontros não informados na agenda.'],
    tags: []
  },
  {
    id: 'associacao-palhoca-karate',
    name: 'Associação Palhoça de Karatê',
    category: 'Esporte',
    description: 'Associação de karatê que mantém atividades gratuitas para crianças e jovens de Palhoça por meio do projeto Adote um Karateca.',
    source: projetoKarate,
    organizer: 'Associação Palhoça de Karatê',
    placeId: 'ginasio-nazareno-candido',
    address: 'Rua Trinta e Um de Março, Ponte do Imaruim',
    where: 'Núcleo Ponte do Imaruim · Ginásio Nazareno Cândido',
    access: ['A associação não detalha adaptações de treino ou acesso físico nos núcleos.'],
    tags: []
  },
  {
    id: 'academia-letras-palhoca',
    name: 'Academia de Letras de Palhoça',
    category: 'Cultura',
    description: 'Entidade cultural local que divulga iniciativas literárias e atividades culturais em sua agenda institucional.',
    source: 'https://www.academiadeletrasdepalhoca.com.br/index.php/eventos/agenda',
    where: 'Palhoça, SC',
    tags: []
  }
];

const projects = [
  {
    id: 'praia-acessivel',
    name: 'Projeto Praia Acessível',
    category: 'Lazer',
    description: 'O Corpo de Bombeiros Militar de Santa Catarina oferece banho de mar assistido, com cadeira anfíbia e acompanhamento de guarda-vidas. A Praia do Sonho já recebeu a ação em Palhoça.',
    source: praiaAcessivel,
    organizer: 'Corpo de Bombeiros Militar de Santa Catarina',
    placeId: 'praia-do-sonho',
    address: 'Praia do Sonho, Palhoça',
    where: 'Praia do Sonho · confirme o ponto ativo',
    audience: 'Pessoas com deficiência ou mobilidade reduzida',
    admission: 'Gratuito. Consulte o posto, a disponibilidade e as condições do mar no CBMSC Cidadão.',
    access: ['Cadeira anfíbia com apoio de guarda-vidas quando o posto e o serviço estão ativos.'],
    tags: ['Cadeira anfíbia', 'Banho assistido']
  },
  {
    id: 'visita-ifsc-bilingue',
    name: 'Visita guiada ao IFSC Palhoça Bilíngue',
    category: 'Educação',
    description: 'Visita para conhecer a estrutura e a proposta de ensino em Libras e português. O IFSC informa sessões mensais às 10h ou 14h, de acordo com a disponibilidade.',
    source: 'https://www.ifsc.edu.br/en/web/campus-palhoca-bilingue/visita-guiada',
    organizer: 'IFSC Câmpus Palhoça Bilíngue',
    placeId: 'ifsc-palhoca-bilingue',
    address: 'Rua João Bernardino da Rosa, 395, Pedra Branca',
    where: 'IFSC Palhoça Bilíngue · Pedra Branca',
    audience: 'Comunidade em geral · grupos de 5 a 30 pessoas',
    admission: 'Solicite no formulário oficial. Visitantes individuais ou grupos menores podem pedir encaixe.',
    access: ['O câmpus oferece materiais em Libras e português. A página da visita não confirma interpretação em cada sessão ou detalhes do trajeto.'],
    tags: []
  },
  {
    id: 'campeoes-da-vida',
    name: 'Campeões da Vida',
    category: 'Esporte',
    description: 'Programa de esporte e educação no contraturno. As turmas de Palhoça divulgadas pelo Sesc para 2026 acontecem às terças e quintas, das 8h30 às 11h30 ou das 13h30 às 16h30.',
    source: sescComunidade,
    organizer: 'Instituto Guga Kuerten e Sesc Comunidade Palhoça',
    placeId: 'sesc-comunidade-palhoca',
    address: 'Rua Saúl Brandalise, s/n, Jardim Eldorado',
    where: 'Sesc Comunidade Palhoça · Jardim Eldorado',
    audience: '7 a 15 anos · estudantes das escolas CAIC, Pedro Ivo, Vicente Silveira e Benonívio',
    admission: 'Gratuito. As turmas divulgadas pelo Sesc têm lista de interesse.',
    access: ['A programação da unidade não especifica adaptações para as turmas em Palhoça.'],
    tags: []
  },
  {
    id: 'movimenta-mente-60',
    name: 'Movimenta Mente 60+',
    category: 'Convivência',
    description: 'Atividade em turma mista na programação 2026 do Sesc Comunidade Palhoça. A unidade informa encontros às sextas, às 15h30.',
    source: sescComunidade,
    organizer: 'Sesc Comunidade Palhoça',
    placeId: 'sesc-comunidade-palhoca',
    address: 'Rua Saúl Brandalise, s/n, Jardim Eldorado',
    where: 'Sesc Comunidade Palhoça · Jardim Eldorado',
    audience: 'Pessoas a partir de 60 anos',
    admission: 'Gratuito. Confira a disponibilidade com a unidade.',
    access: ['A programação não indica adaptações ou recursos específicos de acessibilidade.'],
    tags: []
  }
];

const places = [
  {
    id: 'praia-do-sonho',
    name: 'Praia do Sonho — Posto Central',
    category: 'Lazer',
    address: 'Praia do Sonho, Palhoça',
    description: 'O CBMSC registra o Posto Central nesta praia e documenta uma ação local de banho assistido. O ponto no mapa indica a localização cadastrada do posto.',
    source: 'https://documentoscbmsc.cbm.sc.gov.br/uploads/b1c36f914925a13e10760c01af0d0f30.pdf#page=78',
    access: ['A praia já recebeu cadeira anfíbia. Confira a operação do posto e a disponibilidade da cadeira no CBMSC Cidadão.'],
    tags: ['Cadeira anfíbia'],
    lat: -27.836424,
    lon: -48.588069
  },
  {
    id: 'ifsc-palhoca-bilingue',
    name: 'IFSC Câmpus Palhoça Bilíngue',
    category: 'Educação',
    address: 'Rua João Bernardino da Rosa, 395, Pedra Branca',
    description: 'Instituição pública de ensino bilíngue em Libras e português.',
    source: ifsc,
    access: ['O câmpus identifica um Núcleo de Acessibilidade Educacional e disponibiliza materiais em Libras e português.', 'O mapa institucional identifica a biblioteca no 1º andar. Rota acessível, elevador e banheiros adaptados não foram detalhados nas páginas consultadas.'],
    tags: ['Materiais em Libras e português']
  },
  {
    id: 'praca-sete-de-setembro',
    name: 'Praça 7 de Setembro',
    category: 'Convivência',
    address: 'Praça 7 de Setembro, Centro',
    description: 'Praça do Centro Histórico com paisagismo, equipamentos de lazer e chafariz, segundo a Secretaria de Turismo de Palhoça.',
    source: 'https://seturpalhoca.com.br/centro-historico/',
    access: ['A Secretaria informa que o chafariz tem apresentações com som e luz. Rotas sem degraus e banheiros acessíveis não foram detalhados.'],
    tags: []
  },
  {
    id: 'biblioteca-publica-municipal',
    name: 'Biblioteca Pública Municipal Guilherme Wiethorn Filho',
    category: 'Cultura',
    address: 'Av. Barão do Rio Branco, 223–239, Centro',
    description: 'A biblioteca divulga atendimento de segunda a sexta, das 8h às 19h, no prédio da antiga Prefeitura.',
    source: bibliotecaPublica,
    access: ['O portal da biblioteca não informa rota sem degraus, banheiro acessível ou formatos alternativos do acervo.'],
    tags: [],
    lat: -27.6455208,
    lon: -48.667899
  },
  {
    id: 'passeio-pedra-branca',
    name: 'Passeio Pedra Branca',
    category: 'Cultura',
    address: 'Rua da Universidade, s/n, Pedra Branca',
    description: 'Espaço com programação cultural, praças, serviços e áreas de estacionamento identificadas em mapa oficial.',
    source: 'https://www.passeiopedrabranca.com.br/mapa-passeio-2025.pdf#page=1',
    access: ['A agenda e o mapa consultados não detalham banheiros acessíveis, áreas de pausa ou a rota sem degraus até cada atividade.'],
    tags: []
  },
  {
    id: 'ginasio-nazareno-candido',
    name: 'Ginásio Nazareno Cândido',
    category: 'Esporte',
    address: 'Rua Trinta e Um de Março, Ponte do Imaruim',
    description: 'Ginásio de esportes na Ponte do Imaruim, identificado pela Câmara Municipal e pelo organizador de aulas de karatê no local.',
    source: 'https://www.cmp.sc.gov.br/assinatura/assinado/2024/11/241106150353613126.pdf?vh=c8ea856#page=3',
    access: ['Entrada sem degraus, banheiros acessíveis e assentos reservados não informados nas fontes consultadas.'],
    tags: []
  },
  {
    id: 'sesc-comunidade-palhoca',
    name: 'Sesc Comunidade Palhoça',
    category: 'Convivência',
    address: 'Rua Saúl Brandalise, s/n, Jardim Eldorado',
    description: 'Unidade comunitária com quadra poliesportiva e atividades gratuitas ao longo do ano.',
    source: sescComunidade,
    access: ['A página institucional não detalha a rota acessível, as condições dos sanitários ou a acessibilidade das salas.'],
    tags: []
  },
  {
    id: 'biblioteca-sesc-palhoca',
    name: 'Biblioteca do Sesc Palhoça',
    category: 'Cultura',
    address: 'Rua João Pereira dos Santos, 303, Ponte do Imaruim',
    description: 'Biblioteca da unidade Sesc Palhoça e local divulgado para os encontros do Clube de Leitura.',
    source: clubeLeitura,
    access: ['Rota sem degraus e formatos acessíveis dos livros do clube não informados na programação consultada.'],
    tags: []
  }
];

export const catalogo = {
  area: 'Palhoça, SC',
  verifiedOn: '2 de dezembro de 2026',
  events,
  clubs,
  projects,
  places
};
