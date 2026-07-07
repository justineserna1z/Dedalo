# SPEC TEMPLATE — AIVA STORE

> Copia este archivo para cada nueva tarea. Llena todos los campos antes de empezar a codear.
> **Regla:** Un junior NO debe abrir Claude Code sin un spec aprobado por Justin.

---

# Spec [ID] — [Nombre de la tarea]

**Sprint:** Sprint X
**Tarea:** TX.Y
**Asignado a:** Junior Backend | Junior Frontend | Justin
**Estimado:** Xh
**Depende de:** TX.Z (si aplica — qué debe estar listo antes)
**Estado:** PENDIENTE | EN PROGRESO | EN REVISIÓN | COMPLETADO

---

## 1. OBJETIVO

> Una sola oración. Qué construir y para qué sirve.

[Ejemplo: Crear el módulo de autenticación en NestJS que permite a los usuarios registrarse e iniciar sesión usando JWT almacenado en httpOnly cookie.]

---

## 2. CONTEXTO — Leer ANTES de abrir Claude Code

> Estos documentos contienen la información que necesitas para entender el "por qué" de esta tarea.
> Lee las secciones indicadas, no el documento completo.

| Documento | Sección | Qué buscar |
|-----------|---------|-----------|
| `Documentacion/AIVA_STORE_PROJECT_BIBLE.md` | §X.X | [qué leer y por qué] |
| `Documentacion/planning/DECISIONS_LOG.md` | [ARCH-XX] | [decisión relevante] |
| [otro archivo del repo] | — | [qué entender] |

**Archivos del código a leer primero:**
```
apps/api/src/[archivo-relevante].ts    → [qué entender de él]
apps/web/src/[archivo-relevante].ts    → [qué entender de él]
```

---

## 3. ENTREGABLES — Archivos a crear o modificar

> Lista exacta. Al terminar, cada archivo de esta lista debe existir y funcionar.

**Crear:**
```
apps/api/src/[modulo]/
  ├── [modulo].module.ts
  ├── [modulo].controller.ts
  ├── [modulo].service.ts
  └── dto/
      ├── create-[entidad].dto.ts
      └── update-[entidad].dto.ts
```

**Modificar:**
```
apps/api/src/app.module.ts    → importar el nuevo módulo
apps/web/src/stores/[store].ts → [qué cambiar]
```

---

## 4. CONTRATOS — Interfaces y endpoints exactos

> Copia este bloque textualmente cuando uses Claude Code. Es la fuente de verdad.

### Endpoints (si aplica)

```
[MÉTODO] /api/v1/[ruta]
  Auth: [Público | Cookie requerida | Admin]
  Request:  { campo: tipo, campo2: tipo }
  Response: { campo: tipo }
  Error:    { error: string, code: string, statusCode: number }
```

### Tipos / Interfaces (si aplica)

```typescript
interface [NombreTipo] {
  campo: tipo;
  campo2?: tipo;  // opcional
}
```

### Schema Prisma relevante (si aplica)

```prisma
model [Entidad] {
  id        String   @id @default(cuid())
  campo     String
  campo2    Int
  createdAt DateTime @default(now())
}
```

---

## 5. CÓMO USAR CLAUDE CODE

> Pasos exactos para ejecutar esta tarea con Claude Code. Síguelos en orden.

### Paso 1 — Preparar el contexto

Antes de abrir Claude Code, ten listos estos archivos en tu editor:
- [ ] Lee la sección de Contexto (§2 arriba) — entiende el "por qué"
- [ ] Revisa los Entregables (§3) — sabe exactamente qué vas a crear
- [ ] Copia los Contratos (§4) — los pegarás en Claude Code

### Paso 2 — Prompt inicial para Claude Code

Abre Claude Code en la raíz del repositorio (`C:\...\Aiva\Aiva`) y escribe:

```
Lee los siguientes archivos para entender el contexto del proyecto:
- Documentacion/AIVA_STORE_PROJECT_BIBLE.md (sección §X.X y §X.X)
- Documentacion/planning/DECISIONS_LOG.md (decisión [ID])
- [archivo de código relevante]

Luego implementa lo siguiente:
[PEGAR AQUÍ EL OBJETIVO Y LOS CONTRATOS EXACTOS DEL §3 Y §4]

Restricciones:
- [No tocar X]
- [Usar el patrón Y]
- [Seguir la convención Z del Bible §11]
```

### Paso 3 — Verificar entregables

Después de que Claude Code termine, verifica que cada archivo del §3 existe:
```bash
# Correr y verificar que no hay errores
pnpm dev:api      # debe levantar sin errores TypeScript
pnpm astro check  # (si es tarea de frontend)
```

### Paso 4 — Probar manualmente

```bash
# Ejemplo de prueba con curl (adaptar según la tarea)
curl -X POST http://localhost:3001/api/v1/[ruta] \
  -H "Content-Type: application/json" \
  -d '{ "campo": "valor" }'

# Respuesta esperada:
# { "campo": "valor esperado" }
```

### Paso 5 — Si algo no funciona

1. Copia el error completo
2. Pégalo en Claude Code: *"Tengo este error: [ERROR]. El código que generaste fue: [CÓDIGO]. ¿Qué está mal?"*
3. Si después de 3 intentos no se resuelve → mensaje a Justin en `#backend` o `#frontend` en Discord

---

## 6. CRITERIO DE ENTREGA — Checklist del PR

> Marca cada item antes de crear el Pull Request. Un PR sin todos los checks no será revisado.

**Funcionalidad:**
- [ ] Todos los archivos del §3 (Entregables) existen
- [ ] `pnpm dev` levanta sin errores
- [ ] El criterio del Sprint funciona manualmente (ver §7)
- [ ] No hay `console.log` en el código entregado

**Calidad de código:**
- [ ] Sin errores de TypeScript (`pnpm astro check` o `tsc --noEmit`)
- [ ] Nombres de variables y funciones en inglés (excepto comentarios)
- [ ] Sin código comentado o TODOs sin resolver

**Git:**
- [ ] Branch nombrada correctamente: `feature/TX.Y-descripcion-corta`
- [ ] Commits con Conventional Commits: `feat: descripción`, `fix: descripción`
- [ ] Un commit por entregable lógico (no un solo commit gigante)
- [ ] PR apunta a `develop`, no a `main`

**PR description debe incluir:**
- [ ] Qué se construyó (1-2 oraciones)
- [ ] Cómo probarlo (comandos o pasos exactos)
- [ ] Capturas de pantalla si es cambio visual

**Tests (cuando aplica):**
- [ ] Al menos 1 test unitario para el service principal
- [ ] Test verifica el happy path del endpoint

---

## 7. PRUEBA DEL CRITERIO GLOBAL DEL SPRINT

> Cómo saber que esta tarea contribuye al criterio global del sprint.

**Criterio del Sprint X:** [copiar el criterio global del Bible §10]

**Cómo verificar que esta tarea lo cumple:**
```
1. [Paso concreto]
2. [Paso concreto]
3. Resultado esperado: [qué debe verse/pasar]
```

---

## 8. NO TOCAR

> Archivos y áreas fuera del scope de esta tarea. Si necesitas modificar algo de esta lista, consulta con Justin primero.

- `apps/web/` — (si es tarea de backend)
- `apps/api/` — (si es tarea de frontend)
- `prisma/schema.prisma` — solo leer, no modificar (a menos que la tarea lo diga explícitamente)
- `apps/web/src/styles/global.css` — tokens de diseño no se tocan sin aprobación
- `.env` de producción — nunca

---

## 9. NOTAS TÉCNICAS

> Advertencias, gotchas o contexto adicional que Claude Code necesita saber.

- [Ejemplo: El campo `priceBase` es en COP como entero, nunca usar decimales]
- [Ejemplo: Las cookies deben tener `domain: '.tudominio.com'` — ver DECISIONS_LOG ARCH-02]
- [Ejemplo: Usar `apiFetch` de `src/lib/api.ts`, no `fetch` directamente]

---

*Spec creado por: Justin Serna — [fecha]*
*Revisado por: — (dejar en blanco hasta que Justin lo apruebe)*
