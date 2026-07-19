# Empezar con Dédalo (5–10 minutos)

Tutorial en español. Al terminar vas a tener `cetro` instalado, una lección
guardada, una tarea cerrada con telemetría, y Dédalo enganchado a un proyecto
de prueba.

- Checklist binario (VM / máquina limpia): [`HAPPY_PATH.md`](HAPPY_PATH.md)  
- Plan VirtualBox (Windows Home): [`VM_TEST_PLAN.md`](VM_TEST_PLAN.md)  
- No hace falta Memphigram ni API keys.

---

## Qué problema resuelve (30 s)

Los agentes (Cursor, Claude Code, etc.) trabajan rápido pero **olvidan**:
reglas que ya aprendiste, incidentes que no querés repetir, y el cierre de
cada tarea. Dédalo pone eso en un CLI local (`cetro`) + archivos en git
(templates, decisiones, skills).

---

## Antes de empezar

| Necesitás | Cómo comprobarlo |
|---|---|
| Windows 10/11 | — |
| Node.js ≥ 22.5 | `node -v` |
| Git | `git --version` |
| PowerShell | Terminal normal de Windows |
| Ollama (opcional) | Mejora embeddings; sin él `doctor` avisa y las lecciones igual se buscan (FTS5) |

Si Node es viejo: https://nodejs.org (LTS 22 o Current 24).

---

## Paso 1 — Clonar e instalar `cetro` (~2 min)

```powershell
git clone https://github.com/andrewcorpdesing-coder/Dedalo.git
cd Dedalo\scripts
.\install.ps1
```

Qué hace `install.ps1`:

- Apunta shims a **este** clon (no hardcodea otra máquina)
- Deja `cetro` en `%USERPROFILE%\bin`
- Agrega ese `bin` al PATH de usuario si falta

**Abrí una terminal nueva** (para que cargue el PATH) y probá:

```powershell
cetro doctor
cetro status
```

| Si ves… | Significa |
|---|---|
| doctor OK / checks en verde | Listo |
| aviso de Ollama / embed | Podés seguir; la búsqueda semántica espera Ollama |
| `cetro` no se reconoce | Cerrá todas las ventanas de terminal y abrí otra, o usá `node C:\ruta\a\Dedalo\fw\fw.mjs doctor` |

---

## Paso 2 — Primera lección (~1 min)

Una **lección** es conocimiento transferible (patrón, incidente, constraint).

```powershell
cetro lesson-add --kind pattern "verificar con evidencia ejecutable (tests/greps), no solo leyendo el diff"
cetro lessons-search "verificacion evidencia"
```

Deberías ver tu texto en los resultados. Si no hay Ollama, igual puede
aparecer por búsqueda de texto.

Tip: al empezar una tarea real, pedile al agente (o corré vos):

```powershell
cetro lessons-search "descripcion corta de lo que vas a hacer"
```

---

## Paso 3 — Ciclo de una tarea (~2 min)

Así Dédalo registra telemetría (modelo, duración, resultado).

```powershell
cetro task-start --task demo-getting-started
```

Trabajá lo que quieras (aunque sea un cambio mínimo). Al cerrar:

```powershell
cetro task-close --task demo-getting-started --tipo feature --clase estandar --modelo local --resultado aprobado --dur 10 --est 15
```

Flags mínimos a recordar:

| Flag | Ejemplo | Para qué |
|---|---|---|
| `--task` | `demo-getting-started` | ID de la tarea |
| `--tipo` | `feature` / `docs` / `fix` | Categoría |
| `--clase` | `mecanica` / `estandar` / `critica` | Riesgo (crítica no se delega) |
| `--modelo` | nombre del modelo que usaste | Telemetría |
| `--resultado` | `aprobado` / `rechazado` | Outcome |
| `--dur` / `--est` | minutos reales / estimados | Desvío |

`cetro status` debería mostrar la tarea agregada.

---

## Paso 4 — Enganchar un proyecto de prueba (~3 min)

No hace falta tocar un repo de producción. Creá una carpeta vacía:

```powershell
mkdir C:\src\dedalo-demo
cd C:\src\dedalo-demo
git init
```

Desde el clon de Dedalo:

```powershell
cd C:\ruta\a\Dedalo\scripts
.\init-project.ps1 -ProjectPath "C:\src\dedalo-demo"
.\sync-agents.ps1  -ProjectPath "C:\src\dedalo-demo"
```

Comprobá que existen:

- `C:\src\dedalo-demo\CLAUDE.md`
- `C:\src\dedalo-demo\AGENTS.md`
- (opcional) `.cursor\rules\framework.mdc`

Abrí ese proyecto en Cursor / Claude Code: el agente ya tiene las reglas del
flujo (lessons-search al empezar, task-close al terminar).

Nota: `.mcp.json` generado puede traer placeholders `__*_BIN__` — es
intencional. Rellená rutas locales o borrá servidores que no uses.

---

## Paso 5 — El hábito del día 2 (1 min de lectura)

Flujo de 7 etapas (skill `flow`):

**explorar → decidir → especificar → ejecutar → commit/push → verificar → documentar**

Reglas que más pagan:

1. Antes de codear algo no trivial: `cetro lessons-search "..."`.  
2. Sin spec en `docs/specs/` para lo no trivial.  
3. Decisiones CERRADAS en `docs/DECISIONS_LOG.md` no se reabren en sesión.  
4. Al cerrar: `cetro task-close ...` (el agente puede hacerlo solo).  
5. Si aprendiste algo: `cetro lesson-add --kind incident|pattern "..."`.

Más diseño: [`ARCHITECTURE.md`](../ARCHITECTURE.md).  
Estado interno del repo Dedalo: [`STATUS.md`](STATUS.md).

---

## Si algo falla

| Síntoma | Qué probar |
|---|---|
| `cetro` no encontrado | Terminal nueva; o `node <Dedalo>\fw\fw.mjs ...` |
| ExecutionPolicy bloquea `.ps1` | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| doctor fatal por Node | Subí a ≥ 22.5 |
| lessons-search vacío | ¿Corriste `lesson-add`? ¿misma máquina / mismo `FW_DATA_DIR`? |
| Querés DB aislada de prueba | `$env:FW_DATA_DIR = "$env:TEMP\dedalo-demo-db"` antes de los comandos |

---

## Checklist “ya lo usé”

- [ ] `cetro doctor` corre  
- [ ] Guardé y busqué una lección  
- [ ] Cerré una tarea con `task-close`  
- [ ] `init-project` + `sync-agents` en un repo demo  
- [ ] Sé que el día 2 es lessons-search → trabajar → task-close  

Cuando eso esté en verde, ya estás usando Dédalo. El resto (Ícaro, graph,
export de equipo, VM limpia) puede esperar.
