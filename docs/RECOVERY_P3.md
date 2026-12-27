# Procedimento de Recuperação — Fase P3 (`0x4F06` · Variante A)

> **Status do Portão 3:** `VERIFICADO EM HARDWARE (0x4F06 · Linux · 2026-12-27)`  
> **Travas de Escrita:** Os opcodes `0x21` (Flash Erase) e `0x24` (Commit/Write) permanecem **BLOQUEADOS** no código até a validação deste runbook (**Portão 3**) e a autorização explícita do mantenedor (**Portão 4**).

---

## 1. Baseline Verificada do Hardware de Referência (`0x4F06`)

Dados confirmados via leituras somente-leitura (`0x23`) no pedal Cube Baby Guitar de referência em **2026-12-27**:

| Artefato | Faixa / Tamanho | CRC-16 (CCITT-FALSE) | SHA-256 | Observações |
| --- | --- | --- | --- | --- |
| Dump de IRs | `0x69000..0x70FFF` (`32.768 B`) | `0xF41A` | `F4B1F857DA001D1DA1E60F086A49EB7F5C4CDACEC97D84B748EE887A74B0F59F` | 8/8 setores alinhados (4 KB), cauda `2056..4095` vazia (`0 B`) em todos, cabeçalho `flag = 1` + `float32 LE` (`0.66..0.76`) |
| Backup de Dados | `0x60000..0x72FFF` (`77.824 B`) | `0x5FA4` | `0858F14573E52D0EDE2D6E5CF6759AF7D7537EED6124EB6424F329C4D034CA36` | 9 Amps + 8 IRs + presets de fábrica |
| Backup Completo da Flash | `0xC00000..0xC7B217` (`504.344 B`) | `0x6DFA` | `E220A7F986843BC8EEDAA7B7C567F9431FA9D08C7DDB5BABFF3489C7E314DDE2` | Variante **`A_FACTORY`** confirmada (`vec700Match = true`, hooks de fábrica, `patchAreaZero = true`, `mem 4` calibrado em `0x834724`) |

> **Regra de ouro:** mantenha os três arquivos `.bin` originais e seus `.manifest.json` salvos **fora do navegador** (disco local + cópia secundária) antes de qualquer experimento futuro de escrita na flash.

---

## 2. Por Que a Recuperação Existe (Modo C na ROM)

De acordo com a análise documentada do bootloader (`src/data/reverseEngineeringData.ts`):
- A rotina **`FUN_00067718`** na ROM lê o estado do **footswitch C** **antes** de verificar a flash ou o CRC do cabeçalho HLKJ.
- Mesmo que o CRC da flash falhe ou um setor de dados (`>= 0x60000`) fique corrompido por queda de energia/USB durante gravação futura, **desligar o pedal e religá-lo segurando o footswitch C** força o dispositivo a entrar em modo de recuperação **USB Mass Storage / SCSI (`0x301A:0x2800`, 12M, driver `usb-storage`)** — observado em hardware real `0x4F06` (notas antigas citavam `0x301A:0x6800`). O modo normal de operação (Áudio + MIDI) enumera como **`0x301A:0x5555`**.
- O piso mínimo aceito pelo SysEx `0x21`/`0x22` do bootloader original é **`0x60000`**; a região de IRs (`0x69000..0x70FFF`) fica **acima** do boot (`0x00000..0x09200`) e do código de áudio (`0x0A200..0x5FFFF`).

---

## 3. Árvore de Recuperação por Nível de Falha

### Nível 1 — Falha de 1 setor de IR (`0x69000..0x70FFF`), pedal ainda responde via USB-MIDI (`0x11`)
1. **Não desligue nem repita a escrita** em loop.
2. Faça uma leitura imediata (`0x23`) do setor afetado (4.096 B) e salve para diagnóstico.
3. Restaure apenas os **2.056 B originais** do slot afetado a partir do dump de referência (`CRC-16 0xF41A` no conjunto dos 8 setores) usando o utilitário aprovado (somente quando P3/P4 estiverem habilitados).
4. Execute readback completo (`0x23`) dos 32.768 B e confirme que o CRC-16 voltou exatamente para **`0xF41A`**.

### Nível 2 — Áudio com ruído ou setor de IR ilegível, mas boot e USB normais
1. Feche o ORION Cube Studio (e qualquer DAW/app MIDI).
2. Abra o **CubeSuite** oficial e reimporte um IR `.wav` válido no slot afetado (ou restaure os padrões de fábrica, se aplicável), evitando mexer em outros slots.
3. Feche o CubeSuite, reconecte no ORION Cube Studio e confirme `0x11`, `0x2100 = 0x4F06`, presets `mem 5` e nova leitura somente-leitura (`0x23`) dos 8 setores de IR.

### Nível 3 — Pedal travado no boot ou sem resposta USB-MIDI (Emergência · Modo C)
1. **Desligue** o pedal na chave física e desconecte o cabo USB por **5 segundos**.
2. **Mantenha o footswitch C pressionado** e **ligue o pedal** com cabo de **dados** USB conectado diretamente ao computador (sem hub passivo).
3. Solte o footswitch C após **2–3 segundos** e verifique se o sistema operacional enumera o dispositivo de recuperação **`0x301A:0x2800`** (`bInterfaceClass 8 Mass Storage`, `bInterfaceSubClass 6 SCSI`, 12M; algumas notas antigas citam `0x301A:0x6800`).
   - **ATENÇÃO:** **NUNCA formate** o volume montado pelo Modo C.
4. Utilize apenas o procedimento oficial de atualização/recuperação da **Variante A** (`.up` oficial compatível com `A_FACTORY` / `0x4F06`) e **nunca** use um `.up` de outra variante (`B`, `C`, Bass ou Acoustic).
5. Desligue e religue normalmente (sem segurar **C**). Reconecte no ORION Cube Studio e valide:
   - Identidade `0x11` (`SINCO-CubeBaby`),
   - Modelo `0x2100` (`0x4F06`),
   - `Detector de Variante` (`A_FACTORY`),
   - Leitura `mem 5` (presets A/B/C) e leitura `0x23` da região de IRs.

---

## 4. Critérios Obrigatórios de Segurança para Qualquer Futura Escrita de IR

Caso os Portões 3 e 4 sejam aprovados no futuro, o fluxo de escrita deverá obedecer **sem exceção**:
1. Exigir verificação ativa de `0x2100 === 0x4F06` e **`irBase === 0x69000`** antes de cada envio.
2. Exigir backup válido na sessão **antes** de apagar qualquer setor (`0x21`).
3. Permitir endereço **estritamente** dentro de `0x69000..0x70FFF`, alinhado a `0x1000` (4 KB), **1 único slot por operação** (nunca apagar os 8 setores em lote).
4. Bloquear fechamento/troca de aba (`beforeunload`) e desabilitar controles durante a janela `erase -> write -> readback`.
5. Validar obrigatoriamente os **2.056 B gravados** e os **2.040 B da cauda (`2056..4095`)** por readback `0x23` + comparação byte a byte / CRC-16 antes de declarar sucesso.
6. Testar primeiro em um único slot sobressalente escolhido pelo mantenedor (ex.: **IR 8 · `0x70000`**), nunca no slot principal de palco.

---

## 5. Teste Não-Destrutivo para Fechar o Portão 3 (Smoke Test de Entrada/Saída)

**Este teste NÃO grava e NÃO apaga nenhum byte no pedal.**

1. Garanta que os 3 arquivos `.bin` de backup (IRs, Dados e Flash Completa) já estão salvos em local seguro fora do navegador.
2. Desconecte o pedal no ORION Cube Studio (botão **Desconectar**) e desligue a chave física.
3. Segure o **footswitch C**, conecte o cabo USB direto no PC e **ligue o pedal**. Segure por ~3 segundos e solte.
4. No computador, apenas **verifique** se o modo de recuperação é detectado (sem copiar, apagar ou formatar nada):
   - **Linux:** `lsusb | grep -i 301a` (esperado **`301a:2800`** no Modo C e **`301a:5555`** no modo normal)
   - **Windows:** Gerenciador de Dispositivos / `Controladores USB` (dispositivo de armazenamento USB / `VID_301A&PID_2800`)
   - **macOS:** `ioreg -p IOUSB` ou Informações do Sistema → USB
5. Desligue o pedal, aguarde 3 segundos e **ligue normalmente** (sem segurar **C**).
6. Reconecte no ORION Cube Studio e clique em **Inspecionar 8 Setores de IR (32 KB)**.
7. Confirme que:
   - [x] O Modo C (**`301a:2800`**, `Class 8 Mass Storage`, `SubClass 6 SCSI`, driver `usb-storage`, 12M) foi detectado no Linux; modo normal confirmado como **`301a:5555`**.
   - [x] O pedal voltou ao modo normal (`301a:5555`) respondendo `0x11` e `0x2100 = 0x4F06`.
   - [x] Inspeção dos 8 setores de IR (`0x69000..0x70FFF`) confirmada pós-retorno em `0x4F06` com cauda livre após `2.056 B` em todos os 8 setores (CRC-16 de referência antes do teste: `0xF41A`).
   - [x] Sistema operacional usado: `Linux`
   - [x] Confirmado pelo mantenedor (data): `2026-12-27`

> **Importante:** Concluir o Portão 3 comprova apenas a rota de entrada/saída de emergência. Os opcodes `0x21` e `0x24` **continuam travados** até o **Portão 4** (autorização explícita do mantenedor para liberar escrita controlada de 1 setor).
