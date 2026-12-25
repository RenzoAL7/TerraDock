# Página pública de TerraDock

La portada se dirige a quien empieza con Terraform y la nube. Presenta el producto, un ejemplo estático con código a la izquierda y arquitectura a la derecha, el recorrido de la app local, la sección **Descargar** con los binarios de cada sistema (enlazan al último release de GitHub), sus funciones disponibles y las previstas en el [roadmap](roadmap.md). TerraDock es una herramienta local y open source (MIT), sin cuentas ni servicio alojado: la web es solo escaparate y demo. **Descargar** lleva a `#descargar` y **Probar demo** abre una entrada interactiva independiente en `/demo/`; su [guía](browser-demo.md) explica las acciones disponibles. La sección **Arquitecturas** dibuja seis ejemplos, tres de ellos multicloud, y abre cada uno en la demo. La portada está en español (`/`) y en inglés (`/en/`); la demo, la app y la documentación, solo en español. La cabecera enlaza a la otra versión y al código fuente. Los enlaces a GitHub llevan al repositorio y a su documentación, sin conectar una cuenta.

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

- `LandingPage.tsx`: navegación, explicación, cómo funciona, capacidades actuales y previstas en el roadmap, enlaces y pie de página.
- `Download.tsx`: sección `#descargar`, con un enlace por sistema y arquitectura al último release de GitHub (`releases/latest/download/…`), pasos después de descargar y requisitos. Marca el sistema detectado por el navegador; no descarga nada por sí misma.
- `text/es.tsx` y `text/en.tsx`: todos los textos de la portada. `types.ts` obliga a que cada idioma los tenga todos; al cambiar uno, cambia el otro. Los componentes los leen con `useText()`.
- `Architectures.tsx`: sección `#arquitecturas` (`#architectures` en inglés), con ejemplos en una sola nube y multicloud, para qué sirve cada uno y qué tener en cuenta.
- `diagrams.ts` y `ArchitectureDiagram.tsx`: la posición de cada pieza y su dibujo en SVG, con los iconos oficiales. Son versiones simplificadas de ejemplos de la demo con el mismo identificador (`/demo/#multicloud-web`). Para añadir una arquitectura hacen falta su `.tf` en `web/src/demo/architectures/`, su entrada en `web/src/demo/examples.ts`, su dibujo y sus textos en los dos idiomas; `architectures.test.ts` avisa de lo que falte.
- `EditorExample.tsx`: muestra didáctica de tres recursos declarados. No importa Monaco, React Flow ni el cliente de la API. El HCL es un fragmento ilustrativo, no una configuración preparada para ejecutar.
- `theme.css`: fuentes, colores de los temas claro y oscuro y piezas de la portada. Superficies neutras; el acento, un violeta apagado, solo marca enlaces, foco y selección.
- `styles.css`: composición de la portada y adaptación a escritorio, tablet y móvil. La demo usa los estilos de la app (`web/src/app/styles.css`) más `web/src/demo/styles.css`.
- `siteTheme.ts` y `ThemeToggle.tsx`: el sitio se abre en claro, sea cual sea la preferencia del sistema. El botón de la cabecera cambia a oscuro; solo entonces se guarda la elección en `localStorage`, y la demo la comparte.
- Manrope, IBM Plex Mono e iconos: dependencias ya existentes, empaquetadas localmente. Las licencias de las fuentes se incluyen en el build y están enlazadas en el pie de página. No se añadieron dependencias ni recursos de CDN.

Se tomó como referencia la portada y la vista dividida de `TerraDock-codex-local/mockups/`, recibidas en el Escritorio, junto con `objetivos.md` e `instrucciones-Codex-local.md`. Su HTML/JS de simulación no se incorpora al producto. Los objetivos posteriores quedan como contexto.

## Interacciones y accesibilidad

- **Probar demo** y **Abrir demo interactiva** llevan a `/demo/`, donde el código y las propiedades sí son editables.
- **Cómo funciona**, **Arquitecturas** y **Funciones** llevan a secciones reales. **English** y **Español** cambian de versión; la página no redirige según el idioma del navegador, pero declara las dos (`hreflang`) para los buscadores. La navegación sigue visible en móvil.
- El primer enlace de teclado permite saltar al contenido. Enlaces y regiones enfocables tienen indicador de foco.
- En pantallas estrechas, solo el interior del ejemplo y el de los dibujos puede desplazarse horizontalmente, conservando código a la izquierda y arquitectura a la derecha. Hay una indicación visible; la región admite Tab y flechas del teclado, además del gesto táctil.
- La muestra incluye una descripción textual de la arquitectura y un aviso permanente sobre su carácter ilustrativo.
- Se respeta la preferencia de movimiento reducido. La portada no simula cuentas; los controles de edición están en la demo y modifican su contenido en memoria.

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

Las tres páginas declaran título, descripción e imagen (`og:` y `twitter:`). La imagen es `web/public-site/public/og.png` (1200 × 630), con dirección fija y sin hash.

La suite pública comprueba ausencia de llamadas `/api`, recursos externos, errores de navegador, cookies o almacenamiento local al entrar; disponibilidad de fuentes y assets; 404 en rutas privadas; destinos de enlaces; un único botón en la cabecera (el del tema) y ausencia de promesas de cuentas o ejecución en la nube; navegación por teclado; ausencia de desbordamiento de página y disposición izquierda/derecha en 320, 390, 601, 768, 1024 y 1440 px. La demo añade edición de código/propiedades, actualización de relaciones, errores HCL, exportación, reinicio y recuperación tras un fallo de carga. Produce capturas en `web/test-results/public/` y un informe en `web/playwright-report/public/`, ambos ignorados por Git.

Resultados y capturas revisadas: [validación inicial de la portada](public-landing-validation.md) y [publicación de la demo interactiva](deployment/interactive-demo.md).
