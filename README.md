# Pliego

Herramientas gratis, bilingües (español / inglés) y mobile-first para convertir, comprimir y editar archivos. **Todo se procesa en tu navegador: tus archivos no salen de tu dispositivo.**

Free, bilingual, mobile-first toolkit to convert, compress and edit files. Everything runs in the browser.

> Estado: **Fase 5** — completo: SEO, PWA instalable y sin conexión, accesibilidad, privacidad y acerca de.

Herramientas disponibles: comprimir, convertir (JPG, PNG, WebP, AVIF, ICO; entrada HEIC, GIF, BMP y SVG), redimensionar, recortar y marca de agua en imágenes; ver, borrar y editar metadatos; detector de origen IA (C2PA + XMP/IPTC); generador de QR. PDF: unir, dividir, ordenar páginas con miniaturas arrastrables, rotar, proteger y quitar contraseña, marca de agua, comprimir (3 niveles), PDF a imágenes, imágenes a PDF, PDF a texto y OCR (español e inglés). Datos: conversor CSV/TSV/JSON/XML/YAML/Excel con vista previa, crear y extraer ZIP. Audio y video (ffmpeg): convertir video (MP4, WebM, MOV, MKV) y audio (MP3, M4A, OGG, WAV, FLAC), comprimir video con presets o CRF, video a GIF, extraer audio, ver y borrar metadatos. Quitar fondo de imágenes con IA. Office (Word, Excel, PowerPoint, OpenDocument) a PDF, la única herramienta que usa un servidor. Más páginas de entrada por conversión (`/es/jpg-a-png`, `/en/heic-to-jpg`, `/es/pdf-a-jpg`, `/en/csv-to-json`, generador de favicon…).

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
| `node scripts/make-icons.mjs` | Regenera los íconos de la PWA y `favicon.ico` desde `src/app/icon.svg` |
| `npm run e2e` | Tests end-to-end (Playwright) contra el build de producción. Corré `npx playwright install chromium` la primera vez, o apuntá `PLAYWRIGHT_CHROMIUM_PATH` a un Chromium instalado. |

Variables de entorno (todas opcionales):

| Variable | Para qué |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | URL pública, para canonical, hreflang, Open Graph y sitemap. Por defecto `https://pliego.vercel.app`. **Configurala con tu dominio real**, o los buscadores van a ver canonicals que apuntan a otro sitio. |
| `GOTENBERG_URL` | URL de una instancia de [Gotenberg](https://gotenberg.dev) para Office→PDF. Sin ella, esa herramienta responde «servidor no disponible». |
| `GOTENBERG_USERNAME`, `GOTENBERG_PASSWORD` | Basic auth de Gotenberg, si la tiene. |
| `OFFICE_RATE_LIMIT` | Conversiones por IP cada 10 minutos (por defecto 10). |

### Office→PDF (Gotenberg)

`/api/office-to-pdf` reenvía el archivo a Gotenberg (LibreOffice en un contenedor) con un nombre neutro (`document.docx`), devuelve el PDF en streaming y no escribe nada a disco ni loguea el contenido. Gotenberg borra sus temporales al terminar cada pedido. Para levantarlo gratis, por ejemplo en Render o Fly.io: imagen `gotenberg/gotenberg:8`, puerto 3000, y poné su URL en `GOTENBERG_URL`. Los planes gratis se duermen cuando no hay uso: el cliente reintenta con espera durante unos 75 segundos y muestra «el servidor se está despertando».

**Límite de Vercel:** las funciones de Vercel aceptan cuerpos de hasta **4,5 MB**, así que en Vercel los documentos más grandes fallan aunque el límite de Pliego sea 20 MB. Para aceptar hasta 20 MB, desplegá Pliego en un host sin ese límite (un contenedor Node con `npm start`) o apuntá el cliente directo a Gotenberg detrás de un proxy propio.

## Arquitectura

```
src/
  app/[locale]/            # rutas /es/... y /en/...
    page.tsx               # home: buscador + grilla por categoría
    [tool]/page.tsx        # página genérica de herramienta o de información (slug traducido)
    opengraph-image.tsx    # imágenes para redes (1200×630), generadas en el build
  app/sitemap.ts robots.ts # generados desde el registro
  app/manifest.ts          # PWA; íconos en public/icons/, service worker en public/sw.js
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
    media/                 # ffmpeg.wasm: comandos, motor (WORKERFS, progreso, cancelar), ffprobe
    background/            # quitar fondo (@imgly/background-removal, worker)
    office/ server/        # cliente y formatos de Office→PDF; rate limit del servidor
  app/api/office-to-pdf/   # proxy a Gotenberg (la única ruta que recibe archivos)
  tools/isolation.ts       # rutas con COOP/COEP (las de ffmpeg)
    pages.ts               # páginas de privacidad y acerca de (slugs traducidos; textos en messages → pages)
    og/                    # plantilla de las imágenes Open Graph
    vendor.ts              # rutas de /vendor con la versión de cada paquete
    ...                    # zip, descarga y Web Share, límites, bytes, storage, errores
```

- **Todo en el cliente.** El procesamiento corre en Web Workers (con [Comlink](https://github.com/GoogleChromeLabs/comlink)) para que la UI nunca se congele. Cada codec WASM se importa recién cuando se usa, y el código de cada herramienta vive en su propio chunk.
- **Cola por lote.** `useFileQueue` procesa un archivo por vez (memoria acotada en celulares), con estado, progreso, cancelación y reintento. Cancelar termina el worker, que es la única forma confiable de frenar un codec WASM.
- **Errores humanos.** Los workers tiran códigos (`decodeFailed`, `outOfMemory`, …) que se traducen en `messages/*.json` → `errors`. Nunca se muestra un stack trace.
- **Diseño.** La paleta vive en un solo lugar: las variables CSS de `src/app/globals.css`, expuestas a Tailwind con `@theme`. Modo oscuro automático (`prefers-color-scheme`) más toggle manual con `next-themes`. Los componentes base siguen la API de shadcn/ui.
- **SEO.** Cada herramienta tiene título, descripción, canonical, `hreflang` (es, en y `x-default`), Open Graph con imagen propia, Twitter card y datos estructurados `FAQPage`. El sitemap y `robots.txt` salen del registro.
- **PWA.** Instalable (manifest con íconos normales y maskable). `public/sw.js` guarda en caché los archivos del sitio a medida que se usan: `/_next/static` y `/vendor` primero desde caché (sus URLs cambian con cada versión), las páginas primero desde la red con respaldo offline. Nunca intercepta la subida de Office→PDF ni ve el contenido de los archivos. Para invalidar todo, subí `VERSION` en `sw.js`.
- **Accesibilidad.** Foco visible, `aria-live` para el progreso, objetivos táctiles de 44 px, nada depende de hover. `e2e/a11y.spec.ts` corre axe (WCAG 2.2 AA) en las páginas principales, en modo oscuro y con resultados en pantalla. El acento `#10B981` lleva texto oscuro encima, y para texto sobre fondo se usa un tono más oscuro (`--primary-text`), porque el verde menta puro no llega a contraste AA.

### Notas técnicas

- **AVIF y OxiPNG en un solo hilo.** Los entry points por defecto de jSquash también referencian sus builds multihilo, que crean workers anidados y cuelgan el build de producción de Turbopack. Como el multihilo necesita aislamiento cross-origin (COOP/COEP), que esta herramienta no activa, se importan directamente los builds de un hilo (`src/lib/image/single-thread-codecs.ts`).
- **Un solo worker de imágenes.** Todas las herramientas de imagen describen un `ImageJob` (pasos `resize`/`crop`/`watermark` + formato de salida) que corre `src/lib/image/image.worker.ts`. HEIC se decodifica con `heic-to`, que se carga solo cuando hace falta.
- **Borrar metadatos sin recomprimir.** En JPEG, PNG y WebP se quitan los segmentos/chunks de metadatos byte a byte (se conservan el perfil ICC y la orientación). Otros formatos se re-codifican y la UI lo avisa.
- **Content Credentials (C2PA).** `@contentauth/c2pa-web` valida firmas en el navegador. Su `.wasm` se copia a `public/vendor/` con `scripts/copy-vendor.mjs` (corre solo en `predev`/`prebuild`), y las listas de confianza de C2PA están en `public/c2pa/`.
- **Claves de i18n sin puntos.** next-intl interpreta `.` como anidamiento, así que claves como `c2pa.created` se guardan como `c2pa_created`.
- **Archivos de runtime en `/vendor`.** `scripts/copy-vendor.mjs` copia a `public/vendor/` (ignorado por git) lo que las librerías cargan en tiempo de ejecución: el worker, fuentes y CMaps de PDF.js, Ghostscript, el worker, núcleo y modelos `spa`/`eng` de Tesseract, y el WASM de C2PA. Así todo se sirve desde el mismo dominio, sin CDNs. Las carpetas llevan la versión del paquete; `src/lib/vendor.test.ts` falla si no coinciden con lo instalado.
- **PDF.** Las operaciones de estructura (unir, dividir, ordenar, rotar, contraseña, marca de agua, imágenes a PDF) usan `@cantoo/pdf-lib` (fork mantenido de pdf-lib con cifrado AES-256) dentro de un worker. Las miniaturas, PDF a imágenes, PDF a texto y el OCR de PDF usan PDF.js. Comprimir usa Ghostscript en su propio worker; se carga desde `/vendor` con un `import()` que el bundler ignora, para que sus 15 MB no entren al build.
- **Cancelar.** Igual que con las imágenes, cancelar termina el worker (pdf-lib, Ghostscript, Tesseract o el de datos); el próximo uso crea uno nuevo.
- **ffmpeg.wasm.** El núcleo multihilo (`@ffmpeg/core-mt`) necesita `SharedArrayBuffer`, o sea aislamiento cross-origin. Los headers COOP `same-origin` y COEP `require-corp` se ponen **solo** en las páginas de audio y video (`src/tools/isolation.ts`, leído por `next.config.ts`) y en los scripts de `/vendor/ffmpeg-*`, cuyos workers corren dentro de esas páginas. Los enlaces a esas páginas son `<a>` comunes (carga completa) para que el navegador aplique los headers. Si el navegador no permite el aislamiento, se usa el núcleo de un hilo y la UI avisa que va más lento. El wrapper `@ffmpeg/ffmpeg` también se sirve desde `/vendor` porque Turbopack no puede empaquetar su `new Worker(new URL(variable))`.
- **Comandos de ffmpeg.** Viven en `src/lib/media/commands.ts` (con tests): H.264 con `-preset veryfast`, presets de compresión por CRF y altura máxima, GIF con `palettegen`/`paletteuse`, audio copiado sin recodificar cuando se puede y borrado de metadatos con `-map_metadata -1 -c copy`. El progreso sale de las líneas `Duration:` y `time=` del log. Los archivos se montan con WORKERFS, sin copiarlos a la memoria de WebAssembly.
- **Quitar fondo.** `@imgly/background-removal` corre en un worker con el modelo `small` y los runtimes ONNX de un hilo, servidos desde `/vendor` (unos 45 MB la primera vez).
- **Peso de `/vendor`.** Unos 170 MB en total (no se versiona; lo genera `copy-vendor`). Lo más grande es `ffmpeg-core.wasm` (~31 MB, uno por núcleo) y los modelos de quitar fondo. Cada archivo se descarga solo en la herramienta que lo usa.

### Lighthouse (móvil)

Medido localmente sobre el build de producción (Lighthouse 13, perfil móvil):

| Página | Rendimiento | Accesibilidad | Buenas prácticas | SEO |
|---|---|---|---|---|
| `/es` | 99 | 100 | 100 | 92* |
| `/es/comprimir-imagen` | 97 | 100 | 100 | 92* |
| `/en/merge-pdf` | 98 | 100 | 100 | 92* |
| `/es/convertir-video` | 96 | 100 | 100 | 92* |
| `/es/privacidad` | 98 | 100 | 100 | 92* |

\* La única auditoría de SEO que falla en local es el canonical: apunta a `NEXT_PUBLIC_SITE_URL`, que es otro dominio que `localhost`. En el dominio configurado esa auditoría pasa.

## Agregar una herramienta

1. Creá `src/tools/<id>/ui.tsx` con un componente por defecto (y su `worker.ts` si procesa archivos).
2. Agregá la entrada en `src/tools/registry.ts`: `id`, `slug` en es/en, categoría, ícono, `accept`, `fileKind` y `load: () => import("./<id>/ui")`.
3. Agregá sus textos en `tools.<id>` de `src/messages/es.json` y `en.json`: `name`, `short`, `keywords`, `metaTitle`, `metaDescription`, `intro`, 3 `steps` y `faq`.

La home, el buscador, la ruta, el sitemap, el `hreflang` y la imagen Open Graph salen solos. Si usa ffmpeg, marcala `isolated: true` y agregá sus slugs a `src/tools/isolation.ts`. `src/messages/messages.test.ts` falla si falta algún texto en algún idioma.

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
| @axe-core/playwright (solo tests) | Tests de accesibilidad | MPL-2.0 |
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
| @ffmpeg/ffmpeg | Wrapper de ffmpeg.wasm | MIT |
| @ffmpeg/core, @ffmpeg/core-mt (FFmpeg) | Audio y video | **GPL-2.0-or-later** (con x264) |
| @imgly/background-removal, -data | Quitar fondo (modelo ONNX) | **AGPL-3.0** |
| Gotenberg (servicio aparte, no es dependencia) | Office→PDF con LibreOffice | MIT (LibreOffice: MPL-2.0) |

Datos y archivos de prueba: listas de confianza de C2PA (`public/c2pa/`, CC BY 4.0, publicadas por la C2PA); imagen de prueba `e2e/fixtures/c2pa-C.jpg` del repositorio c2pa-rs (MIT / Apache-2.0).

`heic-to` es LGPL-3.0: se usa como librería separada cargada en tiempo de ejecución, sin cambios, así que la licencia MIT de Pliego no se ve afectada.

### Dependencias AGPL

**Ghostscript** (`@okathira/ghostpdl-wasm`, AGPL-3.0) se usa para comprimir PDF, y **IMG.LY Background Removal** (`@imgly/background-removal`, AGPL-3.0) para quitar fondos. Ambos se sirven sin modificar y corren en el navegador de cada persona. Por la AGPL, **este repositorio tiene que seguir siendo público**, con el código fuente completo de Pliego disponible para quien use el sitio (el enlace «Código abierto en GitHub» del pie de página cumple esa función).

### FFmpeg (GPL)

Los núcleos de ffmpeg.wasm (`@ffmpeg/core`, `@ffmpeg/core-mt`) incluyen x264 y son **GPL-2.0-or-later**. Se sirven sin modificar desde `public/vendor/` como programa aparte que el navegador descarga y ejecuta; su código fuente está en [github.com/ffmpegwasm/ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm). Pliego sigue siendo MIT, y el repositorio público cumple también con ofrecer el código.
