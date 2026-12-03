# Pliego

Herramientas gratis, bilingües (español / inglés) y mobile-first para convertir, comprimir y editar archivos. **Todo se procesa en tu navegador: tus archivos no salen de tu dispositivo.**

Free, bilingual, mobile-first toolkit to convert, compress and edit files. Everything runs in the browser.

> Estado: **Fase 1** — base del sitio y la primera herramienta, *Comprimir imagen*.

## Correr el proyecto

Requiere Node.js 20.9 o superior.

```bash
npm install
npm run dev        # http://localhost:3000
```

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo (Turbopack) |
| `npm run build` / `npm start` | Build de producción y servidor |
| `npm run lint` | ESLint (config de Next + TypeScript) |
| `npm run typecheck` | TypeScript estricto |
| `npm test` | Tests unitarios (Vitest) |
| `npm run e2e` | Tests end-to-end (Playwright) contra el build de producción. Corré `npx playwright install chromium` la primera vez, o apuntá `PLAYWRIGHT_CHROMIUM_PATH` a un Chromium instalado. |

Variable opcional: `NEXT_PUBLIC_SITE_URL` (URL pública, para canonical, hreflang y sitemap). Por defecto `https://pliego.vercel.app`.

## Arquitectura

```
src/
  app/[locale]/            # rutas /es/... y /en/...
    page.tsx               # home: buscador + grilla por categoría
    [tool]/page.tsx        # página genérica de herramienta (slug traducido)
  app/sitemap.ts robots.ts # generados desde el registro
  proxy.ts                 # next-intl: redirige "/" según el idioma del navegador
  i18n/                    # configuración de next-intl
  messages/es.json en.json # todos los textos
  tools/
    registry.ts            # lista central de herramientas
    types.ts
    image-compress/
      ui.tsx               # opciones y flujo de la herramienta
      worker.ts            # procesamiento en un Web Worker (Comlink)
      codecs.ts            # formatos, detección por magic bytes
  components/
    dropzone/ file-queue/ before-after/ tool-layout/ home/ site/ ui/
  lib/                     # zip, descarga y Web Share, límites, bytes, storage, errores
```

- **Todo en el cliente.** El procesamiento corre en Web Workers (con [Comlink](https://github.com/GoogleChromeLabs/comlink)) para que la UI nunca se congele. Cada codec WASM se importa recién cuando se usa, y el código de cada herramienta vive en su propio chunk.
- **Cola por lote.** `useFileQueue` procesa un archivo por vez (memoria acotada en celulares), con estado, progreso, cancelación y reintento. Cancelar termina el worker, que es la única forma confiable de frenar un codec WASM.
- **Errores humanos.** Los workers tiran códigos (`decodeFailed`, `outOfMemory`, …) que se traducen en `messages/*.json` → `errors`. Nunca se muestra un stack trace.
- **Diseño.** La paleta vive en un solo lugar: las variables CSS de `src/app/globals.css`, expuestas a Tailwind con `@theme`. Modo oscuro automático (`prefers-color-scheme`) más toggle manual con `next-themes`. Los componentes base siguen la API de shadcn/ui.
- **Accesibilidad.** Foco visible, `aria-live` para el progreso, objetivos táctiles de 44 px, nada depende de hover. El acento `#10B981` lleva texto oscuro encima, y para texto sobre fondo se usa un tono más oscuro (`--primary-text`), porque el verde menta puro no llega a contraste AA.

### Notas técnicas

- **AVIF y OxiPNG en un solo hilo.** Los entry points por defecto de jSquash también referencian sus builds multihilo, que crean workers anidados y cuelgan el build de producción de Turbopack. Como el multihilo necesita aislamiento cross-origin (COOP/COEP), que esta herramienta no activa, se importan directamente los builds de un hilo (`src/tools/image-compress/single-thread-codecs.ts`).
- **COOP/COEP.** No se configuran globalmente. Se agregarán en la fase 4, solo en las rutas de ffmpeg.

## Agregar una herramienta

1. Creá `src/tools/<id>/ui.tsx` con un componente por defecto (y su `worker.ts` si procesa archivos).
2. Agregá la entrada en `src/tools/registry.ts`: `id`, `slug` en es/en, categoría, ícono, `accept`, `fileKind` y `load: () => import("./<id>/ui")`.
3. Agregá sus textos en `tools.<id>` de `src/messages/es.json` y `en.json`: `name`, `short`, `keywords`, `metaTitle`, `metaDescription`, `intro`, 3 `steps` y `faq`.

La home, el buscador, la ruta, el sitemap y el `hreflang` salen solos. `src/messages/messages.test.ts` falla si falta algún texto en algún idioma.

## Licencias

Pliego se publica bajo licencia **MIT**. Dependencias de la fase 1:

| Librería | Uso | Licencia |
|---|---|---|
| next, react, react-dom | Framework | MIT |
| next-intl | i18n | MIT |
| next-themes | Modo oscuro | MIT |
| tailwindcss, tw-animate-css | Estilos | MIT |
| radix-ui, class-variance-authority, clsx, tailwind-merge | Componentes base (estilo shadcn/ui, MIT) | MIT / Apache-2.0 |
| lucide-react | Íconos | ISC |
| geist | Tipografías Geist Sans y Mono | SIL OFL 1.1 |
| comlink | Comunicación con Web Workers | Apache-2.0 |
| @jsquash/jpeg, png, webp, avif, oxipng | Codecs WASM (MozJPEG, libwebp, libavif, OxiPNG) | Apache-2.0 |
| fflate | ZIP | MIT |

Ninguna dependencia actual es AGPL. Si una fase futura suma alguna (por ejemplo Ghostscript o `@imgly/background-removal`), quedará anotada acá y el repositorio tiene que ser público.
