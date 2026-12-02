# Ponto em Comum

Ponto em Comum é um protótipo do Desafio 6 do Hackathon. Ele ajuda a descobrir atividades, conhecer grupos por interesse e consultar as condições de acesso antes de decidir participar.

## Como executar

Com Python instalado, rode este comando na raiz do projeto:

```sh
python -m http.server 8000 --directory dist
```

Abra [http://localhost:8000](http://localhost:8000) no navegador. O app usa HTML, CSS e JavaScript e carrega seus arquivos localmente.

## O que experimentar

- Filtrar atividades por interesse ou condição de acesso, abrir a ficha e registrar interesse.
- Consultar acesso físico, ambiente sensorial e estrutura de apoio, além de registrar observações sobre os locais.
- Explorar grupos, participar de conversas, salvar atividades e ajustar preferências de acessibilidade.

A demonstração usa atividades, locais e perfis fictícios de São Paulo, com um mapa esquemático. As interações ficam armazenadas no navegador em que foram feitas.

## Testes

Com Node.js instalado, execute na raiz do projeto:

```sh
node --test
```

Os testes usam um DOM simulado para verificar filtros, persistência local, validação de campos e associação das observações ao local selecionado.

