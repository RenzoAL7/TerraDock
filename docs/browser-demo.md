# Demo pública interactiva

Abre **https://terradock.renzoaguilar.dev/demo/** o pulsa **Abrir la demo** en la portada. No requiere instalar TerraDock ni crear una cuenta.

## Recorrido de prueba

La demo es la ventana de la app: mismas vistas, mismo diagrama y mismo inspector, con un archivo de ejemplo en memoria.

1. Se abre con el código a la izquierda y el diagrama a la derecha. Cambia `t3.micro` por `t3.small`: la tarjeta se actualiza mientras escribes.
2. Haz clic en un recurso: su bloque se marca en el código. Con el cursor dentro de otro bloque, se marca su recurso en el diagrama.
3. En **Arquitectura**, elige la instancia `payments-api` y cambia `instance_type` en el inspector. El cambio se escribe en el código. Arriba, una frase dice qué es una instancia; **Saber más** explica sus propiedades y sus conexiones.
4. **Crear recurso** añade un bloque al final de `main.tf`, con las referencias que elijas; parte del recurso seleccionado, o de la red que lo contiene. **Deshacer** (o ⌘/Ctrl + Z) lo quita.
5. Mueve recursos y líneas, y vuelve a colocarlos con **Ordenar**.
6. En **⋯ → Ejemplos** (o en el nombre del proyecto) están la lección «Tu primera red» y otros nueve: dos subredes, una red en Oracle Cloud, una web en Azure, una API en Google Cloud, la aplicación web con la que se abre la app, una API sin servidores y tres multicloud (AWS y Oracle Cloud). La dirección dice cuál está abierto: `/demo/#multicloud-web` se puede compartir.
7. Prueba un error de sintaxis: el diagrama conserva la última versión válida y **Análisis** dice qué corregir. Sin errores, muestra qué [buenas prácticas](good-practices.md) cumple el código y cómo lograr las demás.
8. **Descargar .tf** guarda el contenido como `terradock-demo.tf`. **Reiniciar ejemplo** lo restaura. Recargar la página descarta los cambios.

En móvil se ve una vista cada vez. Todos los controles admiten teclado; el primer enlace permite saltar al editor.

## Lección «Tu primera red»

`/demo/#primera-red` (también en **⋯ → Ejemplos** y en la portada) enseña a escribir desde cero una red en AWS: red, subred, puerta a internet, tabla de rutas y servidor. En cada uno de los cinco pasos se escribe un bloque, su pieza aparece en el diagrama y el panel dice qué está bien y qué falta. **Escribirlo por mí** añade la solución.

- `web/src/demo/lesson/firstNetwork.ts` tiene los textos, las comprobaciones y las soluciones. Las comprobaciones miran lo que lee el analizador, no el texto: valen cualquier nombre, cualquier orden y otros rangos. `ranges.ts` comprueba los rangos de direcciones.
- No ejecuta Terraform. El resultado pasa `terraform validate` y se crea completo en Floci. La `ami` es de ejemplo: en una cuenta real hay que poner una de su región.

## Diferencias con la app

- El editor es un campo de texto con colores (`DemoEditor.tsx`), no Monaco: pesa mucho menos y no exige permitir estilos en línea en la política del sitio. No tiene buscador propio; sirve el del navegador. Las sugerencias son las mismas que en la app (`features/editor/completion.ts`), en una lista propia (`useSuggestions.tsx`) que se descarga al entrar en el editor.
- No exporta el diagrama: la política pública no permite conexiones, y sin ellas no se pueden leer las fuentes que el archivo lleva dentro.
- **Emulador** explica qué hace la app y enlaza la descarga. La demo no ejecuta Terraform.
- No hay carpetas, guardado, conflictos ni búsqueda con ⌘K.

El resto son los componentes de la app (`ArchitectureCanvas`, `Inspector`, `Explorer`, `CreateResourceDialog`, `AnalysisPanel`) y su hoja de estilos: un cambio en ellos llega también a la demo.

## Alcance

- Un archivo `main.tf`, hasta 64 KiB, 1000 líneas y 60 declaraciones. Hay diez ejemplos editables, además de la lección; el de la aplicación web sale de `examples/web-app`, con sus archivos uno tras otro.
- Análisis sintáctico HCL y relaciones estáticas entre recursos. No evalúa variables, funciones, módulos, proveedores, planes ni estados.
- Edición de literales compatibles y creación de recursos de la paleta mediante el mismo editor de la aplicación local; conserva el resto del código y sus comentarios. Las expresiones calculadas se muestran en lectura y se pueden editar como texto.
- El contenido permanece en la memoria de la pestaña. No se usan cookies, cuentas, credenciales o APIs cloud; solo se guarda el tema claro u oscuro si lo cambias. Cloudflare cuenta las visitas, no lo que se escribe. No se ejecuta Terraform ni se crea infraestructura.
- Un fallo de descarga o un análisis que exceda 30 segundos permite reintentar sin descartar el texto. El navegador necesita acceso al sitio para cargar inicialmente sus assets.

## Construcción y servicio

Desde la raíz del checkout, con Go 1.26 o superior, Node.js 24 o superior y npm:

```sh
npm --prefix web ci
npm --prefix web run build:public
npm --prefix web run preview:public
```

Abre `http://127.0.0.1:4174/demo/`. El directorio exacto que se sirve es **`web/dist-public/`**. `npm --prefix web run dev:public` arranca desarrollo en `http://127.0.0.1:5174/demo/`.

`scripts/build-public-demo.mjs` compila `cmd/terradock-demo` para `GOOS=js GOARCH=wasm` y copia el soporte JavaScript de la misma versión de Go. Incluye las licencias del runtime y de los módulos que utiliza. Los archivos generados viven en `web/src/demo/generated/`, están ignorados por Git y se incorporan al build público con nombres con hash.

`internal/publicdemo` limita las operaciones a análisis, edición y creación de recursos en memoria mediante `internal/terraform`. Un Web Worker ejecuta ese módulo fuera del hilo de la interfaz. Los diagramas de los ejemplos ya vienen en la página, calculados con ese mismo analizador al construirla, y se ven antes de que termine de bajar. El contenedor final sirve archivos estáticos con Nginx; no ejecuta el backend Go ni necesita acceso a archivos del equipo del visitante.

## Verificación

```sh
go test ./internal/publicdemo ./internal/terraform
make check
make test
make build
make e2e
make public-e2e
```

La suite pública incluye 49 casos. Contra un servidor existente usa `PUBLIC_BASE_URL=https://terradock.renzoaguilar.dev npm --prefix web run test:public`: se ejecutan 47 casos y se omiten la entrada de desarrollo y el que simula la política de Nginx, que el sitio ya envía. Los escenarios comprueban edición bidireccional, creación de recursos, relaciones derivadas del código, errores, descarga, recuperación de carga, teclado y tamaños 320/390/768/1440 para la demo.

La guía de [publicación](public-deployment.md) documenta la imagen GHCR, las políticas del servidor y la actualización mediante Argo CD. La [evidencia del despliegue](deployment/interactive-demo.md) contiene las revisiones, los resultados y las capturas verificadas.
