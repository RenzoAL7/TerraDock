# Página pública de TerraDock

La portada se dirige a quien empieza con Terraform y la nube. Tiene cuatro partes: el titular con una muestra del producto, **Qué puedes hacer** (`#funciones`), **Ocho arquitecturas para empezar** (`#arquitecturas`) y **Descarga TerraDock** (`#descargar`), con los binarios del último release de GitHub. **Abrir la demo** lleva a una entrada interactiva independiente en `/demo/`; su [guía](browser-demo.md) explica las acciones disponibles. TerraDock es una herramienta local y open source (MIT), sin cuentas ni servicio alojado: la web es solo escaparate y demo. La portada está en español (`/`) y en inglés (`/en/`); la demo, la app y la documentación, solo en español. Los enlaces a GitHub llevan al repositorio y a su documentación, sin conectar una cuenta.

### Criterio de los textos

Cada frase dice algo que las demás no dicen: qué hace el producto, qué necesita o qué limita. Una idea aparece una sola vez en la página; los avisos que no cambian lo que hará el lector se quitan. Cada función se enseña con la pieza de la app que la hace, no con un párrafo. Lo que aún no existe no se anuncia: el pie enlaza al [roadmap](roadmap.md) y a los [límites](limitations.md).

La primera entrega cubrió los archivos locales, el build y las pruebas. La publicación posterior autorizada usa una imagen estática independiente y K3s; consulta [despliegue público](public-deployment.md). La portada no incluye cuentas ni ejecución de Terraform.

## Entrada y salida independientes

Desde la raíz del checkout, con Go 1.26 o superior y Node.js 24 o superior:

```sh
npm --prefix web ci          # Primera instalación; Node.js 24 o superior
make public-dev             # Desarrollo: http://127.0.0.1:5174
make public-build           # Compilación estática
make public-preview         # Revisión del build: http://127.0.0.1:4174
```

El comando directo de compilación es `npm --prefix web run build:public`. Compila el analizador a WebAssembly y construye las tres entradas React. El **único directorio de salida público es `web/dist-public/`**, con `index.html`, `en/index.html`, `demo/index.html` y `assets/`, relativo a la raíz del checkout.

Se puede servir ese directorio con un servidor HTTP estático, sin instalar Go, Terraform o variables de entorno en el servidor. El analizador compilado se descarga únicamente al entrar en la demo. `make public-preview` sirve ese mismo build con Vite en loopback; es una previsualización local, no una publicación. Para detenerla usa `Ctrl+C`.

`web/public-site/index.html` carga `web/public-site/main.tsx`, que importa únicamente los componentes de `web/src/landing/`. `web/public-site/en/index.html` carga el mismo `main.tsx`: el idioma sale de su `<html lang>`. `web/public-site/demo/index.html` carga la demo de `web/src/demo/`. `web/vite.public.config.ts` define las tres entradas, su raíz y salida, sin heredar el proxy `/api` del editor. `publicDir: false` evita copiar recursos de otra aplicación. Se usan rutas de assets relativas; las páginas no necesitan rutas de SPA ni reescrituras de `/api` a `index.html`. El servidor de producción debe servir exclusivamente el directorio público y responder 404 a las rutas inexistentes.

`make build`, `make run`, `web/index.html`, `web/src/main.tsx`, `web/vite.config.ts` y `web/dist/` siguen correspondiendo a la aplicación local. No se debe publicar esa aplicación ni su servidor de archivos para servir la portada.

## Componentes y recursos

- `LandingPage.tsx`: cabecera, orden de las secciones y pie de página, con los enlaces del proyecto y las licencias.
- `Hero.tsx`: el titular, los botones y la cortina.
- `Curtain.tsx`: el mismo proyecto como archivo y como diagrama, uno encima del otro. `--cut` dice qué parte del ancho es código; al arrastrar, la cortina deja ver el diagrama y empuja el nombre de cada pieza para que siga a la vista. El código va en una sola columna, con números de línea, como un `main.tf`. Hay un proyecto por nube (AWS, Azure, Google Cloud y Oracle Cloud), con el mismo esquema: una red, su subred, una máquina y dos recursos fuera. El alto es el del archivo más largo, para que nada se mueva al cambiar de nube. Un `# …` marca lo que se omite; `landing.test.ts` comprueba que los tipos y argumentos existan y que el código esté alineado. Se maneja con el ratón, el dedo o las flechas del teclado.
- `Features.tsx`: las seis funciones, cada una con una reproducción en HTML de su parte de la app. Los textos de la app que aparecen ahí (la explicación de `aws_subnet` y las comprobaciones) se comparan con los de la app en `landing.test.ts`. `Hcl.tsx` da al código los colores del editor.
- `Download.tsx`: un enlace por sistema y arquitectura al último release de GitHub (`releases/latest/download/…`) y los pasos para abrirlo. Marca el sistema detectado por el navegador; no descarga nada por sí misma.
- `text/es.tsx` y `text/en.tsx`: todos los textos de la portada. `types.ts` obliga a que cada idioma los tenga todos; al cambiar uno, cambia el otro. Los componentes los leen con `useText()`.
- `Architectures.tsx`: sección `#arquitecturas` (`#architectures` en inglés), con ejemplos de una nube y de dos, para qué sirve cada uno y qué tener en cuenta.
- `diagrams.ts` y `ArchitectureDiagram.tsx`: la posición de cada pieza y su dibujo en SVG, con los iconos oficiales. Son versiones simplificadas de ejemplos de la demo con el mismo identificador (`/demo/#multicloud-web`). Para añadir una arquitectura hacen falta su `.tf` en `web/src/demo/architectures/`, su entrada en `web/src/demo/examples.ts`, su dibujo y sus textos en los dos idiomas; `landing.test.ts` avisa de lo que falte.
- `theme.css`: fuentes, colores de los temas claro y oscuro y piezas de la portada. Superficies neutras; el color lo ponen los iconos de las nubes. El acento es el azul de la app: marca enlaces, foco y selección.
- `styles.css`: composición de la portada y adaptación a escritorio, tablet y móvil. La demo usa los estilos de la app (`web/src/app/styles.css`) más `web/src/demo/styles.css`.
- `siteTheme.ts` y `ThemeToggle.tsx`: el sitio se abre en claro, sea cual sea la preferencia del sistema. El botón de la cabecera cambia a oscuro; solo entonces se guarda la elección en `localStorage`, y la demo la comparte.
- Manrope, Geist Mono e iconos: dependencias ya existentes, empaquetadas localmente. Las licencias de las fuentes se incluyen en el build y están enlazadas en el pie de página. No se añadieron dependencias ni recursos de CDN.

Se tomó como referencia la portada y la vista dividida de `TerraDock-codex-local/mockups/`, recibidas en el Escritorio, junto con `objetivos.md` e `instrucciones-Codex-local.md`. Su HTML/JS de simulación no se incorpora al producto. Los objetivos posteriores quedan como contexto.

## Interacciones y accesibilidad

- **Abrir la demo** lleva a `/demo/`, donde el código y las propiedades sí son editables.
- **Funciones**, **Arquitecturas** y **Descargar** llevan a secciones reales. **English** y **Español** cambian de versión; la página no redirige según el idioma del navegador, pero declara las dos (`hreflang`) para los buscadores. La navegación sigue visible en móvil.
- El primer enlace de teclado permite saltar al contenido. Enlaces y regiones enfocables tienen indicador de foco.
- La muestra pone el código a la izquierda y la arquitectura a la derecha; por debajo de 1040 px, una sobre otra. Solo el interior del código y el de los dibujos puede desplazarse horizontalmente; esas regiones admiten Tab y flechas del teclado, además del gesto táctil.
- Las piezas de la muestra son botones: funcionan con teclado, ratón y toque. Las reproducciones de la app llevan una descripción o repiten lo que ya dice su texto.
- Cada animación ocurre una vez y dura menos de dos segundos. Con movimiento reducido, todo aparece ya en su sitio. La portada no simula cuentas; los controles de edición están en la demo y modifican su contenido en memoria.

## Validación

```sh
make check
make test
make build
make e2e                    # Regresiones de la aplicación local
make public-e2e             # Compila y prueba la portada aislada
git diff --check
```

`make public-e2e` necesita Chromium (`make e2e-install` si no está instalado). Sirve el build estático en `127.0.0.1:4174` y comprueba también la entrada de desarrollo en `127.0.0.1:5174`; no arranca el servidor Go. Ambos puertos deben estar libres. Las regresiones de la app local usan el puerto 7332 y una configuración separada para no mezclar la API local con la portada.

### Estadísticas de visitas

Cloudflare añade su contador (Web Analytics) a las páginas. La política de seguridad de `docker/public-nginx.conf` permite solo ese script y que solo envíe datos a `/cdn-cgi/rum` de este dominio; el resto de conexiones sigue bloqueado, así que el código que se escribe en la demo no puede salir del navegador. No usa cookies ni `localStorage`, y el pie de la portada lo indica. Una prueba comprueba ambas cosas.

### Vista previa al compartir

Las tres páginas declaran título, descripción e imagen (`og:` y `twitter:`). La imagen es `web/public-site/public/og.png` (1200 × 630), con dirección fija y sin hash: es el titular de la portada con su cortina, sin cabecera ni botones.

La suite pública comprueba ausencia de llamadas `/api`, recursos externos, errores de navegador, cookies o almacenamiento local al entrar; disponibilidad de fuentes y assets; 404 en rutas privadas; destinos de enlaces; un único botón en la cabecera (el del tema) y ausencia de promesas de cuentas o ejecución en la nube; navegación por teclado; ausencia de desbordamiento de página, código en una columna y diagrama sin textos cortados en las tres nubes, en 320, 390, 601, 768, 1041, 1100 y 1440 px. La demo añade edición de código/propiedades, actualización de relaciones, errores HCL, exportación, reinicio y recuperación tras un fallo de carga. Produce capturas en `web/test-results/public/` y un informe en `web/playwright-report/public/`, ambos ignorados por Git.

Resultados y capturas revisadas: [validación inicial de la portada](public-landing-validation.md) y [publicación de la demo interactiva](deployment/interactive-demo.md).
