# Tarea 4 — `fw onboard`

> Archivado 2026-07-07. Ejecutor: Cursor.

Trabajas en Dédalo. Lee antes de codear: HANDOFF.md (tareas 0-3 COMPLETADAS),
docs/DECISIONS_LOG.md, docs/SPEC_CLI_CONTRACT.md, y tu spec principal:
docs/SPEC_ONBOARDING.md ENTERA — el transcript del §2 es el contrato de
experiencia que debes reproducir.

TU TAREA: fw/lib/onboard.mjs + case en el dispatcher. La ceremonia orquesta
piezas QUE YA EXISTEN (doctor, gpu-detect, rebuild, init-project.ps1) — tu
trabajo es la secuencia, la detección de escenario y la experiencia, no
reimplementar nada.

SECUENCIA (spec §0-§2):
1. Preflight: invoca la lógica de doctor (import de lib/doctor.mjs, no
   subprocess). Fatal → exit 3 con la tabla de arreglos. Warnings → continuar.
2. Instalación: si no existe <root>/.framework/ NI <root>/docs/DECISIONS_LOG.md,
   ejecuta scripts/init-project.ps1 vía execFile("powershell", ["-NoProfile",
   "-ExecutionPolicy","Bypass","-File", ...]) con -ProjectPath <root absoluto>.
   El script vive en el repo del framework: resuélvelo relativo a fw.mjs
   (FW_ROOT/../scripts/init-project.ps1). Muestra su salida.
3. Calibración: gpu-detect (import directo). Siempre se re-ejecuta (es ~1s).
4. Memoria: si existe <root>/docs/export/lessons.jsonl Y la DB resuelta está
   vacía → rebuild automático + resumen ("N lecciones recuperadas (X
   constraints, Y incidents...)"). Si la DB ya tiene lecciones → "memoria ya
   presente (N lecciones)". Si no hay export → nada que restaurar.
5. Telemetría: si config.telemetry_sharing NO está seteado, pregunta
   interactivo (node:readline, default "off"). OBLIGATORIO: flag
   --telemetry off|local-only|aggregate que evita la pregunta (los agentes y
   CI no pueden responder prompts). Con --json, si falta el flag y no hay
   valor: usar "off" y anotarlo en el output, nunca colgar esperando input.
6. Mapa: fw graph-render AÚN NO EXISTE (es la tarea 5). Deja el paso como
   stub explícito: "Mapa del proyecto: disponible cuando exista fw
   graph-render (tarea 5)" — estructura el código para que enchufar la
   llamada después sea un cambio de una línea.
7. Cierre según escenario (spec §1, detección automática):
   - A (persona nueva, proyecto con historia: hay export con datos, no había
     config local antes de este onboard): CHECKLIST DE DÍA 1 completo del
     transcript §2, con los conteos REALES de la DB (N decisiones si
     docs/DECISIONS_LOG.md tiene entradas [AREA-NN], N constraints, etc.).
   - B (proyecto nuevo, cero historia): checklist "cómo arrancar" del §5
     (primer spec, primera decisión) — nunca un mapa/resumen vacío que
     parezca error.
   - C (misma persona, máquina nueva: git config user.email coincide con
     autores de commits del repo): flujo corto del §6, sin checklist ni
     pregunta de telemetría si ya está en config (heredada).
   - D no existe para onboard (spec §1).
8. Resumen final SIEMPRE (spec §8): "✓ N/M pasos completos" o "⚠ N/M — faltan: ...".

ADEMÁS: fw onboard --verify (spec §8) — solo verifica sin ceremonia:
config.json existe con GPU detectada, DB accesible (vacía es válida en B),
telemetry_sharing seteado. Exit 0 si todo, 2 si falta algo, con detalle.

--json en ambos modos: {scenario, steps:[{name,status,detail}], summary}.

PARÁMETROS NUEVOS → fw/defaults.json bajo "onboard" (p.ej. readline timeout).
Exit codes: 0 completo, 2 completado con degradaciones, 3 fatal (contrato §4).

TESTS (fw/test/onboard.test.mjs), todo en tmpdir vía FW_DATA_DIR:
- Detección de escenario: B (dir sin historia), A (export presente + sin
  config previa), C (simular con inyección — las funciones que llaman git/
  powershell/readline deben ser inyectables como en doctor.mjs).
- --telemetry evita el prompt interactivo.
- --verify sobre proyecto recién onboardeado → exit 0.
- Nunca ejecutar init-project.ps1 real en tests (inyectar stub) — el .ps1 se
  prueba una vez EN VIVO, no en la suite.

RESTRICCIONES: cero dependencias [ARCH-02]; los 35 tests existentes pasan sin
modificarlos; no toques scripts/*.ps1 ni specs (si la spec resulta ambigua en
algo concreto, anótalo en la spec bajo "Desviaciones encontradas" y pregunta);
español UTF-8 en toda salida humana.

VERIFICACIÓN OBLIGATORIA antes de commitear:
1. node --check + node --test fw/test/*.test.mjs → todo verde (35 + nuevos).
2. EN VIVO, escenario B completo: crea un proyecto de prueba FUERA del repo
   (p.ej. %TEMP%\onboard-demo), git init dentro, y corre:
   node fw/fw.mjs onboard --root <ese dir> --telemetry local-only
   → debe: instalar plantillas via init-project.ps1 (verifica que
   docs/DECISIONS_LOG.md y CLAUDE.md existen DESPUÉS con tildes intactas),
   detectar GPU, crear DB fuera del repo (LOCALAPPDATA con slug propio),
   mostrar checklist de arranque y resumen N/M.
3. Segunda corrida sobre el mismo dir → idempotente (nada se duplica,
   escenario ya no es "sin instalación").
4. node fw/fw.mjs onboard --root <dir> --verify → exit 0.
5. --json parseable en ambos modos.
6. La DB real del framework intacta: status --root fw → 8 lecciones.
7. Limpia el proyecto de prueba y su carpeta en LOCALAPPDATA al terminar.

COMMIT: "fw onboard: ceremonia completa (preflight, instalación, calibración,
memoria, telemetría, escenarios A/B/C, --verify)"
SIN push. Archiva este prompt en
docs/codex-prompts/2026-07-07-tarea-4-onboard.md.
Protocolo: ambigüedad → pregunta; umbral dudoso → HYBRIS.md; 3 intentos → stop.

## Resultado

- Implementado: `fw/lib/onboard.mjs`, case en `fw/fw.mjs`, `fw/defaults.json` → `onboard.readline_timeout_ms`, 14 tests nuevos (49 total).
- Fix colateral: `parseArgs` no consume el siguiente token si también es flag (`--verify --json` ahora funciona).
- Verificado en vivo: escenario B en `%TEMP%\onboard-demo`, idempotencia, `--verify` exit 0, JSON parseable, DB real intacta (8 lecciones).
