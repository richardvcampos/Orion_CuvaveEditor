# ORION Cube Studio (`v0.2.0-alpha`)

> **STATUS: SOFTWARE EM FASE ALPHA (EXPERIMENTAL)**
>
> Este projeto está em **fase Alpha** (`v0.2.0-alpha`). Funcionalidades, mapeamentos do protocolo e fluxos da interface estão em desenvolvimento ativo e podem mudar sem aviso prévio.
>
> **Aviso de Segurança em Hardware:** Faça sempre um backup completo (Flash/Dados) antes de gravar presets ou IRs no seu pedal físico. O opcode `0x24` e comandos `0x21` manuais seguem bloqueados no console genérico; apenas escritas verificadas do banco `mem 5`, USB Loopback e o gravador controlado de 1 único slot de IR (`0x4F06`, `0x69000..0x70FFF` com backup `.bin` de 4 KB automático + conferência byte a byte) estão habilitados — **o uso desta versão Alpha em hardware físico é por sua conta e risco.**

[🇺🇸 Read in English](README.md) · [Status & Roadmap](docs/ROADMAP.md) · [Protocolo SysEx (Alpha)](docs/PROTOCOL.md) · [Arquitetura](docs/ARCHITECTURE.md) · [Changelog](CHANGELOG.md) · [Segurança](SECURITY.md)

---

## Visão Geral

O **ORION Cube Studio** é um **editor Web MIDI SysEx**, **estúdio DSP ao vivo em 48 kHz (Web Audio)** e **bancada de engenharia reversa** de código aberto para a pedaleira **Cuvave / M-Vave Cube Baby Guitar** (modelo `0x4F06`, SINCO USB-MIDI).

Funciona diretamente no navegador (Chrome, Edge, Brave, Opera) em HTTPS ou `localhost`, sem necessidade de instalar drivers proprietários ou aplicativos nativos.

---

## Matriz de Status Alpha (O que já foi testado em pedal físico)

| Funcionalidade | Status | Observações |
| --- | --- | --- |
| Conexão automática e desconexão manual (USB-MIDI + Áudio USB) | **Alpha — Testado** | Filtro estrito para Cuvave / Cube Baby (verificação de identidade `0x11`); bloqueia microfones internos, webcams, alias `default` do SO e outras portas MIDI. |
| Leitura automática dos 3 presets (`A / B / C`) via `mem 5` | **Alpha — Testado** | Carrega automaticamente os slots A, B e C da pedaleira ao conectar. |
| Edição ao vivo (modo `LIVE`) com envio em tempo real (`mem 5`) | **Alpha — Testado** | Alterações no painel são enviadas ao vivo para o pedal quando destravado em modo `LIVE`. |
| Gravação permanente nos slots `A / B / C` (`mem 5`) | **Alpha — Testado** | Conta com barra de confirmação, backup automático pré-gravação e leitura de conferência (48 bytes). |
| Controle do USB Loopback (`mem 0 @0x3000`) | **Alpha — Testado** | Liga e desliga o loopback USB de monitoramento diretamente pelo app. |
| Motor DSP 48 kHz ao vivo + IRs com Fase Mínima | **Alpha — Testado** | Monitoração em tempo real com modo **Ultra-baixa (3 ms)**, compressor `AudioWorklet` zero-latência (com fallback), seletor de saída (`setSinkId`) e medição real ida-e-volta (loopback). |
| Gravação controlada de 1 slot de IR (`IR 1..8`, `0x69000..0x70FFF`) | **Alpha — Validado (`0x4F06`)** | Botão **Gravar no Pedal (IR X)** direto na tela **IR CAB**: backup `.bin` de 4 KB automático antes de apagar, whitelist `0x21`/`0x22`, conferência byte a byte (4.096 B) e restauração em 1 clique. |
| Backup somente-leitura de Flash/Dados (`0x23`) + Sonda de Variante | **Alpha — Testado** | Exporta dumps com verificação SHA-256 / CRC-16 sem modificar a Flash. |
| Outras versões (Bass, Acoustic, Blackbox, etc.) | **Não testado / Somente-Leitura** | Travadas automaticamente em somente-leitura se `0x2100` reportar outro ID. Validado apenas na **Cube Baby Guitar (`0x4F06`)**. Envie um [Relato de Hardware](.github/ISSUE_TEMPLATE/hardware_report.md) caso teste outro modelo. |

---

## Principais Recursos

- **Studio Linear (DSP 48 kHz & Editor da Pedaleira)**
  - Cadeia linear de Amp, Cab/IR, Modulação, Delay (com Tap Tempo), Reverb e extensões ORION (Gate, Compressor, Boost, Drive).
  - Modo `LIVE` com **Sync Ao Vivo** automático para a pedaleira (`mem 5`) e modo `PRESET` (`A / B / C`) com gravação permanente (`Gravar A/B/C`) e verificação de leitura.
  - Trava estrita exclusiva para **Cuvave / Cube Baby**: se o cabo USB desconectar, o app interrompe o áudio e aguarda a reconexão da pedaleira sem saltar para microfones ou outras entradas do computador.
  - Botão **Conectar Pedal / Desconectar** na barra superior e no Console MIDI.
  - **Afinador Cromático**, **Modo Palco**, **Simulador de Footswitches** e **Carregador de IRs** (48 kHz + Fase Mínima).
- **Console Web MIDI SysEx & Travas de Segurança**
  - Monitor TX/RX em tempo real com visualização hexadecimal e importação/exportação de bancos JSON.
  - Bloqueio em código contra opcodes destrutivos (`0x21`, `0x24`).
  - Trava Somente-Leitura e utilitário de backup da Flash/Dados.
- **Análise Técnica (11 Cenários) & Mapa de Memória**
  - Visualização interativa dos espaços `mem 0`, `mem 4` e `mem 5` e documentação técnica de engenharia reversa.

---

## Requisitos

- **Pedaleira:** Cuvave / M-Vave Cube Baby Guitar (`0x4F06`) conectada via **cabo USB de dados** (cabos apenas de carregamento não funcionam).
- **Navegador:** **Google Chrome**, **Microsoft Edge** ou outro navegador Chromium em desktop com suporte a **Web MIDI SysEx** e **Web Audio**.
  - *Nota:* Firefox e Safari possuem suporte limitado ou inexistente a Web MIDI SysEx.
- **Importante:** Feche o **CubeSuite** ou qualquer DAW que esteja ocupando a porta USB-MIDI da pedaleira antes de conectar.
- **Contexto Seguro:** Web MIDI SysEx e entrada de áudio exigem **HTTPS** ou `http://localhost`.

---

## Como Rodar Localmente

### Pré-requisitos

- **Node.js** `>= 20.x` (testado com Node 22)
- **npm** `>= 10.x`

### Instalação e Execução

```bash
# 1. Clone o repositório
git clone https://github.com/<seu-usuario>/orion-cube-studio.git
cd orion-cube-studio

# 2. Instale as dependências
npm install

# 3. Inicie o servidor local (http://localhost:3000)
npm run dev
```

### Validação e Build

```bash
# Verificação de tipos TypeScript
npm run lint

# Build de produção em dist/
npm run build

# Pré-visualização local do build
npm run preview
```

### Publicar o Site Estático do Produto (GitHub Pages, Cloudflare Pages, Netlify)

A landing page do produto é compilada como um **site 100% estático** (`npm run build:site` → `dist-site/`), **sem rodar o app do Studio** nessa hospedagem. Ela apenas apresenta o produto e roteia quem quiser:
- **Testar Online (Alpha):** direto para o link público do app (`VITE_LIVE_APP_URL`)
- **Baixar / Desenvolver / Contribuir:** direto para este repositório no GitHub (`VITE_GITHUB_URL`)

Opções gratuitas suportadas:
- **GitHub Pages (já incluído):** Ative **Settings → Pages → Source: GitHub Actions**; o workflow `.github/workflows/pages.yml` publica `dist-site/` automaticamente.
- **Cloudflare Pages / Netlify:** Configure Build command como `npm run build:site` e Output directory como `dist-site`.

Variáveis opcionais: `VITE_LIVE_APP_URL` e `VITE_GITHUB_URL`.

---

## Limitações Conhecidas desta Versão Alpha

1. **Apenas um modelo validado em bancada:** Testado na Cube Baby Guitar (`0x4F06`). Outras revisões são mantidas automaticamente em modo somente-leitura até validação.
2. **Navegadores suportados:** Exige navegador desktop baseado em Chromium com Web MIDI SysEx habilitado. A troca de saída (`setSinkId`) funciona em Chrome/Edge desktop.
3. **Latência de monitoração no navegador (Linux):** O motor DSP 48 kHz é ideal para conferência e ajuste de timbre/IR antes de gravar no pedal; o PipeWire/PulseAudio padrão (`1024` amostras) adiciona ~40–60 ms a menos que seja reduzido (`pw-metadata -n settings 0 clock.force-quantum 128`). Para tocar ao vivo com latência mínima, use os efeitos internos já salvos na pedaleira.
4. **Idioma da interface:** Interface bilíngue (**Português do Brasil `pt-BR` / Inglês `en`**) com alternador salvo localmente.

---

## Contribuição e Feedback

Por estar em fase **Alpha**, relatos de bugs, testes em diferentes lotes/modelos da Cube Baby e pull requests são muito bem-vindos!

- Leia o guia [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir um PR.
- Use o modelo de [Relato de Hardware](.github/ISSUE_TEMPLATE/hardware_report.md) para reportar compatibilidade.
- Consulte [SECURITY.md](SECURITY.md) para detalhes de segurança em hardware e MIDI.

---

## Aviso Legal e Créditos

- **Projeto Comunitário Não Oficial:** O ORION Cube Studio é um projeto independente de código aberto e **não** tem vínculo, endosso ou patrocínio da M-Vave, Cuvave ou SINCO.
- **Créditos:** Inspirado em pesquisas abertas da comunidade sobre o ecossistema Cube Baby, incluindo [walbertfreitas/cubebaby-editor](https://github.com/walbertfreitas/cubebaby-editor).

---

## Licença

Distribuído sob a [Licença MIT](LICENSE). Software fornecido **"NO ESTADO EM QUE SE ENCONTRA" ("AS IS")**, sem garantias de qualquer tipo — especialmente por se tratar de uma versão **Alpha**.
