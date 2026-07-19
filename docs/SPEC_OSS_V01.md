# SPEC — Dédalo OSS v0.1 (orientación y alcance)

> Spec de producto. No es una tarea de implementación única: define audiencia,
> scope, out-of-scope y criterios de “publicable”. Las épicas implementables
> viven en `docs/specs/OSS-*.md`.
>
> **Estado:** CERRADA 2026-07-19 — alternativa A + Apache-2.0
> (`[PRODUCT-01]`, `[LEGAL-01]`, TKT-141).

---

## 1. Audiencia

Desarrolladores y equipos pequeños que ya usan agentes (Cursor, Claude Code,
Codex, opencode) y necesitan **gobernar** ese trabajo: specs vinculantes,
memoria institucional (lecciones), telemetría de tareas, y un CLI portable
(`cetro`) sin SaaS obligatorio.

No es audiencia primaria: usuarios no técnicos, empresas que buscan un
producto comercial de tickets (eso es Memphigram).

## 2. Visión OSS (alternativa recomendada)

**Framework completo opensource** (proceso + memoria local + regulación vía CLI),
separado del producto comercial Memphigram:

| Incluye | No incluye |
|---|---|
| `fw/` cero deps, Node ≥22.5 | Código, keys o APIs de Memphigram |
| Templates, skills, specs de diseño | Engram cloud / claude-mem como dependencia dura |
| Scripts Windows-first (`install`, `init-project`, `sync-agents`) | Promesa multi-OS en v0.1 |
| `docs/export` como memoria compartida vía git | Hosting de embeddings en la nube |
| Dogfooding opcional *hacia* Memphigram vía MCP del usuario | Bundlear el MCP Memphigram en el release OSS |

## 3. Scope v0.1 (Definition of Done OSS)

Happy path en **máquina Windows limpia** (otro usuario o VM):

1. `git clone` del repo público.
2. Node ≥22.5 instalado.
3. `.\scripts\install.ps1` → `cetro` en PATH de usuario.
4. `cetro doctor` exit 0 o 2 (degradación elegante sin Ollama).
5. `cetro lesson-add "…"` → `cetro lessons-search "…"` devuelve hit.
6. `cetro task-start` / `cetro task-close` con flags mínimos.
7. `.\scripts\init-project.ps1` + `sync-agents.ps1` sobre un repo de prueba.
8. README refleja solo capacidades reales; LICENSE presente; sin paths de una sola máquina en templates públicos.

## 4. Out of scope v0.1 (actualizado)

- ~~`fw mcp` / `providers refresh`~~ → **hechos** en TKT-144 (sprint OSS v0.1).
- Empaquetado npm / Homebrew / `.exe` firmado.
- macOS/Linux como plataforma soportada ([ARCH-01] se mantiene).
- Integración embebida con Memphigram (tickets, sprints) dentro del binario OSS.
- Reescribir el backlog CLI ya implementado (doctor, onboard, icaro, etc.).

## 5. Licencia sugerida

**Apache-2.0** (preferida) o **MIT** si se prioriza máxima simplicidad.

- Apache-2.0: patent grant + NOTICE claro; útil si el framework crece con
  contribuciones de terceros.
- MIT: más corto; equivalente práctico para un CLI pequeño.

**Boundary legal con Memphigram:** el README OSS debe declarar en §License /
§Related that Memphigram is a separate commercial product; Dedalo does not
redistribute Memphigram source, trademarks as endorsement, or API keys.

## 6. Alternativas reales (para MDT)

| ID | Alternativa | Pros | Contras |
|---|---|---|---|
| A | Framework completo OSS (recomendada) | Alineada a meta estratégica; dogfooding claro | Más superficie de soporte docs |
| B | Solo CLI `fw/` OSS; proceso/skills privados | Menos docs que mantener | Pierde el “por qué” que hace único a Dédalo |
| C | Reference dump sin happy-path ni LICENSE formal | Cero trabajo | No cumple “publicable”; riesgo de paths personales |

## 7. Verificación mecánica (meta)

```
node --test fw/test/*.test.mjs          # 100/100
Test-Path LICENSE                        # true
Select-String -Path templates\*.md -Pattern 'C:\\Users\\justi'   # 0 hits
# En VM limpia (checklist humano): install → doctor → lesson → task-close → sync-agents
```
