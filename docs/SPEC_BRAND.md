# SPEC — Identidad visual: logo de Dédalo y mascota Ícaro

> Planeación de marca, 2026-07-07. El principio rector: **la identidad visual
> codifica el mecanismo, no lo decora.** Cada elemento visual corresponde a una
> pieza real del sistema.

## 1. Concepto central

Dédalo construyó dos cosas en el mito: **el laberinto** y **las alas**. Son
exactamente las dos mitades del framework:

- **El laberinto** = la estructura: specs, decisiones, gates, memoria — el orden
  que contiene la complejidad. → **El logo.**
- **Las alas** = los agentes que vuelan con equipamiento prestado — poderosos y
  propensos a acercarse demasiado al sol. → **La mascota (Ícaro).**

## 2. Logo de Dédalo

**Dirección elegida: "El laberinto-D".** Un laberinto unicursal cuadrado cuyo
trazo exterior forma una **D** — geométrico, un solo trazo continuo (como el flujo
de 7 etapas: un camino, sin atajos). Legible a 16px (favicon) y como marca de agua.

- Construcción: grid de 7×7, trazo de grosor uniforme, esquinas en ángulo recto
  (estilo greca/meandro griego — el patrón clásico ya es "laberinto abstracto").
- Variante secundaria: el mismo laberinto con un **hueco en forma de ala** en el
  negativo del centro — el laberinto contiene el vuelo. Usar solo en tamaños
  grandes (hero del repo, portada de posts).
- NO: columnas griegas, hojas de laurel, bustos — cliché de "consultora legal".

**Wordmark:** "Dédalo" en una sans geométrica de trazos uniformes (candidatas:
Space Grotesk, Sohne, IBM Plex Sans — ya alineadas al mundo dev). La tilde de la
"e" puede ser el único acento de color ámbar. Minúsculas o Title Case, nunca
all-caps (no gritamos — medimos).

## 3. Paleta

| Rol | Color | Uso |
|---|---|---|
| Tinta (primario) | Azul Egeo profundo `#16324F` | Logo, texto, fondo dark: invertir a marfil |
| Mármol (fondo) | Marfil cálido `#F5F1E8` | Fondos claros, negativo del laberinto |
| Cera (acento) | Ámbar `#E8A13D` | La tilde, detalles de Ícaro, estados `active` |
| Sol (alerta) | Rojo-naranja `#D4552A` | **Reservado**: solo estados `critical` / F alto |
| Pluma (neutro) | Gris azulado `#8FA3B3` | Texto secundario, plumas de Ícaro |

Regla dura: el rojo-sol **nunca** aparece en marketing ni decoración — solo cuando
la regulación está en modo crítico. Si el usuario ve rojo-sol, algo real pasa.
(Misma disciplina que los exit codes: los colores tienen semántica estable.)

## 4. Ícaro — la mascota

**Carácter:** un pajarito regordete y terco con **alas claramente artificiales** —
plumas grandes sujetas con cera ámbar visible (gotas de cera como remaches). No es
un ángel ni un querubín: es un niño-pájaro ingeniero con el ceño ligeramente
fruncido, cejas expresivas, sin boca sonriente por defecto (su estado neutro es
*concentrado*, coherente con su personalidad caveman: directo, sin relleno).

**La idea que lo hace único — la altitud es el índice F:**

| Estado del sistema | Pose de Ícaro | Color dominante |
|---|---|---|
| `flowing` (F 0–1) | Planeando tranquilo, alas extendidas | Azul Egeo + ámbar |
| `active` (F 2–3) | Aleteando fuerte, una pluma suelta, mirada de esfuerzo | Ámbar sube de presencia |
| `critical` (F ≥4) | Demasiado alto, sol enorme detrás, cera goteando, plumas cayendo | Rojo-sol (única aparición) |
| Ícaro respondiendo (`fw icaro`) | Posado, ala como si consultara notas | Neutro |
| `[borrador]` / baja confianza | Encogiéndose de hombros con las alas | Gris pluma |

Esto convierte a la mascota en **interfaz**: en el mapa HTML de onboarding, en el
futuro dashboard, y hasta en la salida del CLI, el estado de Ícaro ES el estado de
la sesión. Nadie lee un número F; todos entienden un pájaro al que se le derrite
la cera.

**Versión terminal (ASCII/emoji, para `fw`):** no intentar dibujarlo — usar el
glifo de estado: `··` flowing · `~~` active · `!!` critical, o simplemente el
prefijo `[Ícaro]` con el color ANSI correspondiente. La mascota ilustrada vive en
HTML/web/posts; la terminal solo hereda su semántica de color.

## 5. Prompts de generación (Higgsfield / Midjourney / Claude Design)

**Logo:**
```
Minimal geometric logo, a square unicursal labyrinth whose outer stroke forms
the letter "D", single continuous line, uniform stroke weight, Greek meander
influence, flat vector, deep aegean blue (#16324F) on warm ivory (#F5F1E8),
no gradients, no 3D, crisp at 16px, tech-brand quality like Linear or Vercel
logomarks. Negative space only, no decorative elements.
```

**Mascota (hoja de personaje):**
```
Character sheet, chubby stubborn little bird-boy engineer named Icaro, large
artificial wings made of oversized feathers attached with visible amber wax
droplets, furrowed determined eyebrows, no smile (focused expression), flat
vector illustration with subtle texture, palette: deep aegean blue #16324F,
warm ivory #F5F1E8, amber wax #E8A13D, feather gray #8FA3B3. Three poses:
(1) gliding calmly wings extended, (2) flapping hard one feather falling,
(3) too close to a huge sun, wax melting, alarmed — sun in #D4552A used ONLY
in pose 3. Consistent character across poses, sticker-style, white background.
```

## 6. Aplicaciones inmediatas

1. **Repo GitHub:** logo laberinto-D como social preview + avatar de la org.
2. **Post de LinkedIn:** la imagen es la variante grande (laberinto con ala en
   negativo) sobre marfil, wordmark debajo — no la mascota (el post vende
   arquitectura; Ícaro debuta cuando exista `fw icaro`).
3. **Mapa de onboarding (`fw graph-render`):** Ícaro en la esquina con el estado
   actual del proyecto — su primera aparición funcional, no cosmética.
4. **Los 3 estados como assets SVG** en `assets/icaro/` — inline-ables en el
   HTML autocontenido del mapa (decisión [ARCH-02] aplica: sin CDN, todo embebido).

## 7. Assets v1 (generados con Nano Banana, 2026-07-07)

| Asset | Archivo | Verificación |
|---|---|---|
| Logo laberinto-D + wordmark | `assets/logo/dedalo-logo.svg` (9.5 KB) | Paleta OK: azul `#15354F`, tilde ámbar `#E09D3B`, marfil |
| Hoja de personaje Ícaro, 3 poses | `assets/icaro/icaro-poses.svg` (156 KB, 2816×1536) | Auditoría de color OK: rojo-sol `#CD4B25` presente solo en ~12/340 trazos (pose 3 únicamente), resto = paleta spec |

**Deuda de diseño anotada (no bloquea uso):** ambos SVG son vectorizaciones
trazadas de imágenes generadas — funcionan como fuente v1, pero el logo ideal es
un redibujo geométrico a mano (grid 7×7, un solo `<path>`, ~1 KB) para favicon
perfecto a 16px. Ícaro: recortar las 3 poses en SVGs individuales
(`icaro-flowing.svg`, `icaro-active.svg`, `icaro-critical.svg`) cuando
`fw graph-render` los necesite. Ambas son tareas mecánicas delegables.

## Anti-metas

- Nada de estética "IA brillante" (gradientes morados, cerebros, circuitos).
- Ícaro nunca se dibuja triunfante volando hacia el sol — el mito es la advertencia,
  y la marca es honesta hasta en eso.
- No usar la mascota para suavizar errores ("¡ups! 🐦") — Ícaro informa, no disculpa.
