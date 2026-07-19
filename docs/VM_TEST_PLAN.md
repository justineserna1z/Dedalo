# Plan VM — happy path Dedalo (primera vez)

> Ticket: TKT-148 / ADOPT-03. Checklist de comandos: `docs/HAPPY_PATH.md`.
> Objetivo: probar Dedalo como alguien que **nunca** lo instaló en tu PC.

## Qué es una VM (en una frase)

Una **máquina virtual** es un Windows “de mentira” dentro del tuyo: disco, usuario
y PATH limpios. Si rompés algo, apagas y borrás la VM; tu PC real no se ensucia.

## Opción recomendada si nunca lo hiciste

### Camino A — Hyper-V Quick Create (Windows Pro/Enterprise)

Requiere Windows **Pro** (no Home) o que Hyper-V esté disponible.

1. Menú Inicio → busca **“Activar o desactivar las características de Windows”**.
2. Marca **Hyper-V** → OK → reinicia si pide.
3. Abre **Hyper-V Manager**.
4. **Quick Create** → elige **Windows 11 dev environment** (o ISO de Windows 11
   Evaluation si no aparece el paquete).
5. Crea la VM con ≥ **4 GB RAM**, **2 CPUs**, ≥ **40 GB** disco.
6. Arranca → completa el setup de Windows (usuario local, sin OneDrive obligatorio).
7. Dentro de la VM:
   - Instala **Git** (git-scm.com)
   - Instala **Node.js 22 LTS o 24** (nodejs.org)
   - (Opcional) Ollama — o saltalo y aceptá degradación en `doctor`
8. Clona Dedalo (HTTPS del repo público) en `C:\src\Dedalo`.
9. Corre los 8 pasos de `docs/HAPPY_PATH.md`.
10. Anotá resultados en la tabla «Registro de corridas» de ese archivo.
11. Apagá la VM. Si querés repetir limpio: **checkpoint** antes del paso 8, o
    borra y recrea.

Tiempo típico primera vez: **1–2 h** (setup Windows + Node + prueba).

### Camino B — VirtualBox (sirve en Windows Home)

1. Descarga [VirtualBox](https://www.virtualbox.org/) + Extension Pack.
2. Descarga ISO **Windows 11** (Microsoft Evaluation Center — trial 90 días OK).
3. Nueva VM → Windows 11 → 4 GB RAM / 40 GB disco → montá la ISO.
4. Igual que A desde el paso 6.

Más clics que Hyper-V; más universal.

### Camino C — sin VM (atajo, menos limpio)

Crear un **usuario Windows nuevo** en tu PC (`Settings → Accounts → Other users`),
entrar a esa sesión, instalar Node ahí, clonar Dedalo. No es tan limpio como VM
(comparte hardware/drivers) pero valida “otro humano / otro perfil”.

Usalo si hoy no querés pelear con Hyper-V.

## División de trabajo agente ↔ vos

| Quién | Qué |
|---|---|
| **Vos** | Crear/arrancar VM o usuario nuevo; instalar Git+Node; clonar repo |
| **Agente (cuando digas)** | Guiarte paso a paso; interpretar fallos; parchear `install.ps1` si rompe; actualizar `HAPPY_PATH.md` |
| **Juntos** | Pegar salida de cada paso 1–8 (o pantallazo) y marcar ☐/☑ |

## Qué NO hace falta en la VM

- Memphigram / API keys
- GPU NVIDIA (doctor avisa y sigue)
- Ollama (recomendado; sin él lessons usan FTS5)
- OneDrive con tu Desktop real (mejor clonar fresco a `C:\src`)

## Criterio de éxito (TKT-148)

- 8/8 en `HAPPY_PATH.md` en entorno que no sea tu sesión habitual de desarrollo
- Fila nueva en «Registro de corridas» con fecha + notas
- Si algo falla: bug documentado o fix merged (no “casi funciona”)
