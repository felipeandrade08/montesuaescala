# Monte sua Escala

Gerador de escalas de trabalho para o Brasil, direto no navegador. Monta escalas **5x2, 4x2, 12x36** (e 6x1, com aviso) ou um ciclo do seu jeito, com **turnos 24 horas**, **funções da equipe**, rodízio de folgas e de turnos, feriados, férias e as regras da **EC 141/2026** (42h e 2 folgas por semana a partir de 16/12/2026; 40h a partir de 16/12/2027).

Os dados ficam só no navegador de quem usa. Não há servidor nem cadastro.

## O que ele faz

**Modelos de escala**
- 5x2 e 6x1 com folgas fixas ou rotativas. Na rotação, a folga cai no domingo dentro do prazo escolhido (a cada 3 semanas no comércio ou a cada 7 semanas pela regra geral) e ninguém passa de 6 dias seguidos.
- 4x2 e 12x36 em ciclo contínuo (equipes A e B no 12x36).
- Ciclo livre: qualquer combinação de dias de trabalho e de folga (5x1, 6x2, 2x2…).

**Turnos**
- Expediente único ou vários turnos: 3 turnos de 8h (24h), 2 turnos, dia e noite de 12h, ou turnos com nome, horário e cor que você define.
- Mínimo de pessoas por turno e régua de 24h que avisa se algum horário fica sem ninguém.
- Rodízio de turnos semanal, quinzenal ou mensal. A troca só acontece depois de uma folga, para garantir as 11 horas de descanso entre jornadas.
- Distribuição automática das pessoas entre os turnos, proporcional ao mínimo de cada um.

**Inteligência**
- **Otimizar**: testa todas as combinações de folga e turno de cada pessoa e fica com a que dá melhor cobertura, menos alertas e folgas de domingo mais bem divididas. Roda num Web Worker para não travar a tela.
- **Dimensionamento**: calcula quantas pessoas cada turno precisa para manter o mínimo todos os dias, com opção de reserva para férias, e cria as vagas que faltam.
- **Revisão automática** com alertas de:
  - mais dias seguidos de trabalho do que o permitido (descanso semanal até o 7º dia);
  - menos de 11 horas entre jornadas (CLT art. 66);
  - domingos seguidos sem folga (Lei 10.101/2000, art. 6º, para o comércio, ou regra geral de 7 semanas);
  - semanas acima de 44 horas (12x36 fica de fora, por ter regime próprio);
  - dias ou turnos abaixo do mínimo.

**Mês inteiro**
- A escala é calculada do dia 1 ao último dia do mês (1 a 12 meses), ou por semanas, se preferir.
- Visão "Mês inteiro" com o total de cada pessoa no mês (dias, horas, folgas, sábados e domingos livres, feriados trabalhados) e a grade de todos os dias.

**Funções, movimento e custos**
- **Funções** (balcão, caixa, chapa, produção…) com mínimo por dia: o app divide as funções entre quem sabe fazer, gira as tarefas e avisa a função que fica sem ninguém. Quadro "quem cobre quem" para marcar o que cada pessoa faz.
- **Dias de mais movimento**: mais gente nos dias escolhidos (ex.: sábado e domingo).
- **Folha do dia**: toque no dia para ver quantos trabalham, o mínimo, quem faz o quê e quem está de folga.
- **Custos**: valor da hora pela jornada, dias com falta de gente, custo de cobrir com diaristas, custo de contratar e feriados trabalhados.
- **Montar em 2 minutos**: escolhe o negócio, cola os nomes e diz quantos precisa por dia.
- **Mudar o dia da folga** com aviso de "cria buraco" e sugestão de quem trocar junto para fechar.
- **EC 141/2026**: limite de horas pela data, alerta de semana com menos de 2 folgas, alerta de jornada diária acima de 8h e contagem regressiva no topo.
- Visual novo com avatares, barra de navegação no celular e instalação na tela inicial (PWA).

**Para o dia a dia da empresa**
- **Sua empresa**: nome, logo, cor da marca e responsável pela escala, usados no topo, nas impressões e nas mensagens.
- **Placar de justiça**: fim de semana, feriado e noite valem mais pontos (pesos ajustáveis). O botão "Equilibrar com trocas" faz trocas de folga que aproximam todo mundo da média sem quebrar regras.
- **Troca de folga**: toque num dia, escolha com quem trocar e em que dia. O app confere as regras, aplica a troca, copia a mensagem para o WhatsApp e gera o comprovante para assinar.
- **Impressão em uma folha A4**: escala para o mural, cartões individuais por pessoa, aviso de nova escala e comprovante de troca, com prévia antes de imprimir ou salvar em PDF.
- **Guia de implantação**: checklist de transição em 4 semanas, roteiro de conversa com a equipe e checklist de fim de ano, com os itens marcados salvos junto da escala.
- **Modelos por tipo de negócio**: loja, padaria, mercadinho, salão, lanchonete, fábrica 24h, hospital, farmácia 24h e restaurante.

**Calendário**
- Feriados nacionais calculados para qualquer ano, incluindo Sexta-feira Santa, Carnaval e Corpus Christi (estes dois como facultativos). Dá para incluir feriados estaduais e municipais.
- Feriado pode ser folga geral.
- Férias, atestados e outras ausências por pessoa.
- Ajuste manual de qualquer dia: tocar no dia e escolher turno ou folga.

**Visões**
- Semanas: grade semanal com a cobertura de cada turno por dia.
- Visão geral: o período inteiro (até 52 semanas) numa faixa só.
- 24 horas: pessoas por hora num dia, quem está em cada turno e quem está de folga.
- Por pessoa: calendário mensal, horas, folgas, domingos livres e próxima folga.
- Equilíbrio entre a equipe: domingos e fins de semana livres, noites e feriados trabalhados por pessoa.

**Exportar e compartilhar**
- Planilha CSV que abre direto no Excel, com acentos.
- Agenda `.ics` da equipe ou de uma pessoa, para Google Agenda, Outlook ou iPhone.
- Texto da semana pronto para colar no WhatsApp ou mandar por e-mail.
- Impressão e PDF.
- Link de compartilhamento com a escala inteira dentro do link, comprimida, sem servidor.
- Salvar e abrir a escala em arquivo `.json`.
- Desfazer e refazer (Ctrl+Z / Ctrl+Shift+Z), salvamento automático e tema escuro.

> Os alertas ajudam a montar a escala, mas não substituem a convenção coletiva da categoria nem a orientação de um contador ou advogado trabalhista.

## Rodando no computador

Precisa do Node.js 20.19 ou mais novo.

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm test         # roda os testes do motor de escala
npm run build    # gera a versão de produção em dist/
```

## Publicando na Vercel

1. Entre em [vercel.com/new](https://vercel.com/new) com sua conta do GitHub.
2. Importe o repositório `montesuaescala`.
3. A Vercel reconhece o Vite sozinha (o `vercel.json` já define `npm run build` e a pasta `dist`). Clique em **Deploy**.

A cada push na `main`, a Vercel publica de novo. Cada pull request ganha um link de prévia.

## Como o código está organizado

```
src/
  engine/            regras da escala, sem nada de tela (TypeScript puro)
    models.ts        modelos 5x2, 6x1, 4x2, 12x36 e livre, e as sequências de rodízio
    generate.ts      monta a escala dia a dia: padrão, turnos, feriados, férias e ajustes
    validate.ts      alertas da CLT, cobertura e estatísticas por pessoa
    optimize.ts      busca local que melhora folgas e turnos
    staffing.ts      dimensionamento de equipe
    points.ts        placar de justiça (pesos por fim de semana, feriado e noite)
    swap.ts          troca de folga e sugestão de trocas para equilibrar o placar
    holidays.ts      feriados nacionais (Páscoa pelo algoritmo de Meeus)
    shifts.ts        turnos, horas e intervalos
    export.ts        CSV, ICS, WhatsApp e JSON
    share.ts         link de compartilhamento comprimido
    presets.ts       modelos prontos e dados de exemplo
    engine.test.ts   testes (Vitest)
  components/        telas em React
  App.tsx, store.ts  estado, desfazer/refazer e salvamento
```

Feito com React, TypeScript e Vite.
