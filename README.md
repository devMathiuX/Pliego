# Pliego

Herramientas gratis, bilingües (español / inglés) y mobile-first para convertir, comprimir y editar archivos. **Todo se procesa en tu navegador: tus archivos no salen de tu dispositivo.**

Free, bilingual, mobile-first toolkit to convert, compress and edit files. Everything runs in the browser.

> Estado: **Fase 3** — PDF, datos y ZIP.

Herramientas disponibles: comprimir, convertir (JPG, PNG, WebP, AVIF, ICO; entrada HEIC, GIF, BMP y SVG), redimensionar, recortar y marca de agua en imágenes; ver, borrar y editar metadatos; detector de origen IA (C2PA + XMP/IPTC); generador de QR. PDF: unir, dividir, ordenar páginas con miniaturas arrastrables, rotar, proteger y quitar contraseña, marca de agua, comprimir (3 niveles), PDF a imágenes, imágenes a PDF, PDF a texto y OCR (español e inglés). Datos: conversor CSV/TSV/JSON/XML/YAML/Excel con vista previa, crear y extraer ZIP. Más páginas de entrada por conversión (`/es/jpg-a-png`, `/en/heic-to-jpg`, `/es/pdf-a-jpg`, `/en/csv-to-json`, generador de favicon…).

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
    <id>/ui.tsx            # opciones y flujo de cada herramienta
  components/
    image-tool/            # ImageBatchTool, controles compartidos, recortador
    batch-tool/            # BatchTool: opciones → dropzone → cola → descargas, para cualquier tipo de archivo
    task/                  # useTask (un trabajo cancelable con progreso), resultados, errores
    pdf/ sortable/         # grilla de páginas, archivo único, contraseña; listas reordenables (dnd-kit)
    dropzone/ file-queue/ before-after/ tool-layout/ home/ site/ ui/
  lib/
    image/                 # formatos, decode/encode, transformaciones, worker de imágenes
    metadata/              # lectura (exifr), borrado sin pérdida, edición, XMP, C2PA
    pdf/                   # pdf-lib (worker), PDF.js (miniaturas, texto), Ghostscript (worker), rangos
    ocr/                   # Tesseract
    data/                  # modelo de tabla, parsers y serializadores, worker
    archive/               # ZIP (fflate, worker)
    vendor.ts              # rutas de /vendor con la versión de cada paquete
    ...                    # zip, descarga y Web Share, límites, bytes, storage, errores
```

- **Todo en el cliente.** El procesamiento corre en Web Workers (con [Comlink](https://github.com/GoogleChromeLabs/comlink)) para que la UI nunca se congele. Cada codec WASM se importa recién cuando se usa, y el código de cada herramienta vive en su propio chunk.
- **Cola por lote.** `useFileQueue` procesa un archivo por vez (memoria acotada en celulares), con estado, progreso, cancelación y reintento. Cancelar termina el worker, que es la única forma confiable de frenar un codec WASM.
- **Errores humanos.** Los workers tiran códigos (`decodeFailed`, `outOfMemory`, …) que se traducen en `messages/*.json` → `errors`. Nunca se muestra un stack trace.
- **Diseño.** La paleta vive en un solo lugar: las variables CSS de `src/app/globals.css`, expuestas a Tailwind con `@theme`. Modo oscuro automático (`prefers-color-scheme`) más toggle manual con `next-themes`. Los componentes base siguen la API de shadcn/ui.
- **Accesibilidad.** Foco visible, `aria-live` para el progreso, objetivos táctiles de 44 px, nada depende de hover. El acento `#10B981` lleva texto oscuro encima, y para texto sobre fondo se usa un tono más oscuro (`--primary-text`), porque el verde menta puro no llega a contraste AA.

### Notas técnicas

- **AVIF y OxiPNG en un solo hilo.** Los entry points por defecto de jSquash también referencian sus builds multihilo, que crean workers anidados y cuelgan el build de producción de Turbopack. Como el multihilo necesita aislamiento cross-origin (COOP/COEP), que esta herramienta no activa, se importan directamente los builds de un hilo (`src/lib/image/single-thread-codecs.ts`).
- **Un solo worker de imágenes.** Todas las herramientas de imagen describen un `ImageJob` (pasos `resize`/`crop`/`watermark` + formato de salida) que corre `src/lib/image/image.worker.ts`. HEIC se decodifica con `heic-to`, que se carga solo cuando hace falta.
- **Borrar metadatos sin recomprimir.** En JPEG, PNG y WebP se quitan los segmentos/chunks de metadatos byte a byte (se conservan el perfil ICC y la orientación). Otros formatos se re-codifican y la UI lo avisa.
- **Content Credentials (C2PA).** `@contentauth/c2pa-web` valida firmas en el navegador. Su `.wasm` se copia a `public/vendor/` con `scripts/copy-vendor.mjs` (corre solo en `predev`/`prebuild`), y las listas de confianza de C2PA están en `public/c2pa/`.
- **Claves de i18n sin puntos.** next-intl interpreta `.` como anidamiento, así que claves como `c2pa.created` se guardan como `c2pa_created`.
- **Archivos de runtime en `/vendor`.** `scripts/copy-vendor.mjs` copia a `public/vendor/` (ignorado por git) lo que las librerías cargan en tiempo de ejecución: el worker, fuentes y CMaps de PDF.js, Ghostscript, el worker, núcleo y modelos `spa`/`eng` de Tesseract, y el WASM de C2PA. Así todo se sirve desde el mismo dominio, sin CDNs. Las carpetas llevan la versión del paquete; `src/lib/vendor.test.ts` falla si no coinciden con lo instalado.
- **PDF.** Las operaciones de estructura (unir, dividir, ordenar, rotar, contraseña, marca de agua, imágenes a PDF) usan `@cantoo/pdf-lib` (fork mantenido de pdf-lib con cifrado AES-256) dentro de un worker. Las miniaturas, PDF a imágenes, PDF a texto y el OCR de PDF usan PDF.js. Comprimir usa Ghostscript en su propio worker; se carga desde `/vendor` con un `import()` que el bundler ignora, para que sus 15 MB no entren al build.
- **Cancelar.** Igual que con las imágenes, cancelar termina el worker (pdf-lib, Ghostscript, Tesseract o el de datos); el próximo uso crea uno nuevo.
- **COOP/COEP.** No se configuran globalmente. Se agregarán en la fase 4, solo en las rutas de ffmpeg.

## Agregar una herramienta

1. Creá `src/tools/<id>/ui.tsx` con un componente por defecto (y su `worker.ts` si procesa archivos).
2. Agregá la entrada en `src/tools/registry.ts`: `id`, `slug` en es/en, categoría, ícono, `accept`, `fileKind` y `load: () => import("./<id>/ui")`.
3. Agregá sus textos en `tools.<id>` de `src/messages/es.json` y `en.json`: `name`, `short`, `keywords`, `metaTitle`, `metaDescription`, `intro`, 3 `steps` y `faq`.

La home, el buscador, la ruta, el sitemap y el `hreflang` salen solos. `src/messages/messages.test.ts` falla si falta algún texto en algún idioma.

## Licencias

Pliego se publica bajo licencia **MIT**. Dependencias:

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
| @jsquash/resize | Redimensionar (Lanczos3) | Apache-2.0 |
| heic-to | Decodificar HEIC (libheif). Se carga dinámicamente, sin modificar | **LGPL-3.0** |
| exifr | Leer EXIF, IPTC, XMP | MIT |
| piexifjs | Escribir EXIF en JPEG | MIT |
| @contentauth/c2pa-web | Leer y validar Content Credentials (C2PA) | MIT |
| qrcode | Generar QR | MIT |
| @cantoo/pdf-lib | Unir, dividir, ordenar, rotar, cifrar y marcar PDF | MIT |
| pdfjs-dist (PDF.js) | Miniaturas, PDF a imágenes, PDF a texto | Apache-2.0 |
| @okathira/ghostpdl-wasm (Ghostscript) | Comprimir PDF | **AGPL-3.0** |
| tesseract.js, tesseract.js-core | OCR | Apache-2.0 |
| @tesseract.js-data/spa, eng | Modelos de OCR de español e inglés | Apache-2.0 |
| @dnd-kit/core, sortable, utilities | Reordenar archivos y páginas | MIT |
| papaparse | CSV y TSV | MIT |
| fast-xml-parser | XML | MIT |
| yaml | YAML | ISC |
| read-excel-file, write-excel-file | Leer y escribir Excel (.xlsx) | MIT |

Datos y archivos de prueba: listas de confianza de C2PA (`public/c2pa/`, CC BY 4.0, publicadas por la C2PA); imagen de prueba `e2e/fixtures/c2pa-C.jpg` del repositorio c2pa-rs (MIT / Apache-2.0).

`heic-to` es LGPL-3.0: se usa como librería separada cargada en tiempo de ejecución, sin cambios, así que la licencia MIT de Pliego no se ve afectada.

### Dependencias AGPL

**Ghostscript** (`@okathira/ghostpdl-wasm`, AGPL-3.0) se usa para comprimir PDF. Se sirve sin modificar desde `public/vendor/` y corre en el navegador de cada persona. Por la AGPL, **este repositorio tiene que seguir siendo público**, con el código fuente completo de Pliego disponible para quien use el sitio (el enlace «Código abierto en GitHub» del pie de página cumple esa función).
