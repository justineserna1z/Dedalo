# Spec OSS-01 — LICENSE + boundary Memphigram

**Sprint:** Dedalo OSS v0.1 (cuando exista)
**Tarea:** OSS-01
**Estimado:** 1–2 h
**Depende de:** Decisión de licencia (MDT o DECISIONS_LOG CERRADA)
**Estado:** COMPLETADO (2026-07-19, TKT-141) — Apache-2.0
**Prioridad:** P0 (bloquea release)

---

## 1. OBJETIVO

Añadir licencia opensource al repo y declarar por escrito el boundary con
Memphigram (sin keys, sin código comercial, sin endorsement confuso).

## 2. CONTEXTO

| Documento | Sección | Qué buscar |
|---|---|---|
| `docs/SPEC_OSS_V01.md` | §5–§6 | Licencia sugerida y alternativas |
| `docs/DECISIONS_LOG.md` | ARCH-02, ARCH-06 | Cero deps; no .exe |
| `README.md` | — | Debe citar LICENSE tras el cambio |

## 3. ENTREGABLES

**Crear:**
```
LICENSE                 # texto Apache-2.0 o MIT según decisión CERRADA
NOTICE                  # solo si Apache-2.0 (copyright + atribuciones)
```

**Modificar:**
```
README.md               # §Licencia + §Relación con Memphigram (2–4 oraciones)
docs/DECISIONS_LOG.md   # [LEGAL-01] CERRADA con la elección
```

## 4. CONTRATOS

- Ningún archivo del release OSS referencia URLs de API keys, `.env` de
  Memphigram, ni instrucciones que exijan cuenta Memphigram para el happy path.
- Dogfooding vía MCP del usuario es opcional y documentado como *integración
  externa*, no como dependencia de instalación.

## 5. RESTRICCIONES (NO TOCAR)

- No copiar código del repo Memphigram.
- No cambiar el comportamiento de `fw/`.
- No publicar secretos en NOTICE/README.

## 6. VERIFICACIÓN MECÁNICA

```
Test-Path LICENSE                                    # true
Select-String -Path README.md -Pattern 'Memphigram' # ≥1 (boundary explícito)
Select-String -Path LICENSE -Pattern 'Apache|MIT'   # match según decisión
node --test fw/test/*.test.mjs                       # sigue 100/100
```

## 7. CRITERIO DE HECHO

Justin (humano) confirma el texto de LICENSE y el párrafo de boundary en README.
