# Mapa e checklist de Elden Ring

App pessoal, em um único `dist/index.html`. Sem dependências em tempo de execução.

## Montar

`dados/` já vem pronto: rode `node build.mjs`. Id repetido ou campo quebrado interrompe a montagem; quantidade diferente do texto da tarefa só avisa.

## Refazer os dados (opcional)

Precisa de Python com numpy, scipy, pillow e scikit-image, e dos clones de CreateDDy/EldenRing_MapInteractive e Gobluebro/Elden-Ring-Checklist (ambos MIT).

1. `ferramentas/ler_gobluebro.py` lê as listas como texto; `ferramentas/juntar_pontos.py` junta as coordenadas.
2. `ferramentas/pintar_mapa.py <pontos.json> <pasta>` pinta o mapa (relevo, matas, estradas e mar) a partir de `formas.py` (costas desenhadas à mão).
   Nomes em português: `python3 -I ferramentas/traduzir.py <clone soarqin/ERTools> dados` cria `dados/nomes-ptbr.json`; sem esse arquivo o app mostra os nomes em inglês.
3. `ferramentas/montar_base.py <clone CreateDDy> <gobluebro.json> <pasta> dados <gamechecklists.json>` monta a base. O último arquivo sai de `ferramentas/ler_gamechecklists.py`, que lê páginas salvas de game-checklists.com e guarda só nome, região, graça mais próxima e o aviso de perdível.

Não mude os `id` depois de começar a marcar: as marcações dependem deles.

## Abrir no celular (GitHub Pages)

`node build.mjs` também copia o app para `docs/`: `index.html` (o app inteiro) e `sw.js` (faz abrir sem internet).

No repositório: Settings > Pages > Deploy from a branch > `main` e `/docs`. No plano gratuito, o repositório precisa ser público.
Abra o endereço no celular e use "Adicionar à tela inicial".
As marcações ficam no navegador e no endereço em que foram feitas: mudar de um dos dois exige exportar e importar o backup.

## Testes

`sh testes/rodar.sh` monta uma versão com dados falsos (`testes/dados-teste/`) e verifica em celular e computador.
Com os dados reais: `sh testes/rodar.sh "$PWD/dist/index.html"`. Precisa do Playwright.

Nunca publique `testes/dist/`: os itens dela são inventados para teste.

`node testes/regressao.js` cobre os defeitos achados na revisão: duas abas, busca sem apóstrofo, cópia offline e erro do servidor.

Como página do Claude, o progresso fica na conta da pessoa (`src/js/nuvem.js`). `node testes/nuvem.js` testa isso com um banco falso.

`node testes/filtros.js` confere cada categoria do filtro contra `dados/itens.json`.

`node testes/marcador.js` confere que tocar no pino ou marcar na lista põe o marcador no mapa.
