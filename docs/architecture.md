# Arquitectura de la demo

TerraDock mantiene el proyecto en el equipo del usuario. El navegador presenta el editor y el diagrama; Go controla el acceso a archivos e interpreta Terraform con las bibliotecas HCL de HashiCorp. El frontend compilado se sirve junto a la API.

```mermaid
flowchart LR
  User[Usuario] --> UI[React y TypeScript]
  UI --> Editor[Editor Monaco]
  UI --> Canvas[Canvas React Flow]
  UI --> API[API Go en loopback]
  API --> Parser[Parser HCL]
  API --> FS[Archivos de la raíz permitida]
  Parser --> Model[Modelo con rangos y referencias]
  Model --> UI
  API -. pestaña Emulador .-> Runner[Ejecutor Terraform]
  Runner --> Floci[Emulador Floci local]
  Runner -. experimental .-> AWSEmu[AWS Emulator en Docker]
```

## Responsabilidades

| Capa | Responsabilidad | Límite |
| --- | --- | --- |
| `cmd/terradock` | Opciones de arranque, servidor HTTP y apertura del navegador (`--open`) | No contiene lógica de interpretación |
| `internal/` | Modelo, interpretación, acceso al proyecto y API | Abrir, analizar y editar no ejecutan Terraform ni contactan AWS ni Floci |
| `internal/floci` | Estado del emulador y `terraform plan`, `apply` y `destroy` contra Floci o AWS Emulator, solo desde su pestaña | Floci: endpoint de loopback o `*.floci.io` (debe resolver a tu equipo). AWS Emulator: `https` en loopback, confiando solo en su CA. Copia privada por emulador; sin las variables `AWS_*` del usuario y, de las `TF_*`, solo `TF_CLI_CONFIG_FILE` y `TF_TOKEN_*`. `terraform init` descarga providers la primera vez en cada proyecto y `floci start` puede descargar su imagen Docker |
| `web/src/` | Navegación, borradores, editor, canvas e inspector | El diagrama se deriva del modelo interpretado |
| `web/embed.go` | Incrusta `web/dist` en el ejecutable con la etiqueta de build `embed` | Sin esa etiqueta (`web/noembed.go`), el frontend se lee de `--assets` |
| `examples/` | Entradas didácticas para probar el flujo | No son un despliegue verificado |
| `web/tests/` | Escenarios de usuario sobre servicios locales | No validan recursos en AWS |

## Modelo de Terraform

El análisis considera los `.tf` del directorio seleccionado como un módulo raíz. Cada recurso conserva su dirección, tipo, nombre y ubicación de origen. Las relaciones se extraen de referencias presentes en las expresiones; sus etiquetas y direcciones deben poder justificarse desde el código.

Además de los recursos, el modelo incluye fuentes de datos, módulos, variables, locals (una declaración por clave), outputs y proveedores. El campo `block` de cada declaración indica su clase, y su `id` usa la sintaxis con la que Terraform la referencia (`var.region`, `local.name`, `output.ip`, `provider.aws.west`), de modo que una referencia en el código resuelve directamente a su nodo. Cada propiedad que el inspector no edita lleva `readOnlyReason`, un motivo en español.

El parser interpreta sintaxis HCL. No sustituye el motor de evaluación de Terraform ni los esquemas de los proveedores. Los bloques con `count` o `for_each` son declaraciones; no se expanden a un número inventado de instancias. Los valores dependientes de variables, funciones o proveedores se mantienen como expresiones.

La edición desde el inspector se restringe a los literales reconocidos. Una operación debe apuntar al rango de la expresión original y verificar la revisión antes de escribir. El código no editado visualmente conserva su contenido. El [documento de limitaciones](limitations.md) delimita las garantías de esta demo y lo que falta para la edición fiable prevista en el roadmap.

## Dos contextos de trabajo

La interfaz permite explorar una demostración y abrir un proyecto local. El contexto activo debe ser visible. Las operaciones sobre un ejemplo temporal no deben hacerse pasar por una modificación de una carpeta del usuario.

En modo local, `--root` delimita el espacio accesible. Abrir una carpeta selecciona el módulo que se analizará dentro de esa raíz. No se agrega recursivamente cualquier `.tf` encontrado: cada módulo mantiene su contexto.

Al arrancar, `cmd/terradock` decide el primer proyecto: la carpeta indicada como argumento (o `--open-path`), que debe abrirse o el programa termina con un error; si no se indica, la raíz cuando contiene archivos `.tf`; y si no, el ejemplo en memoria. Sin `--root` explícito, la carpeta indicada también es la raíz permitida. Abrir un proyecto solo lee archivos; nunca ejecuta Terraform.

## Contrato de la API local

`GET /api/session` devuelve el token de sesión, `instanceId`, raíz permitida, modo y versión. Las mutaciones requieren `Content-Type: application/json` y el encabezado `X-TerraDock-Session`. El servidor comprueba el host de loopback y el origen; la excepción de desarrollo admite únicamente el origen exacto configurado y no habilita CORS.

| Petición | Datos relevantes |
| --- | --- |
| `GET /api/project` | Snapshot del proyecto activo |
| `GET /api/directories?path=...` | Directorios navegables dentro de la raíz |
| `POST /api/demo` | `template`: `basic-vpc` o `web-app`; abre una copia en memoria |
| `POST /api/open` | `path`: carpeta del módulo raíz |
| `PUT /api/files` | `projectId`, `path`, `content`, `expectedRevision` |
| `PATCH /api/properties` | `projectId`, `resourceId`, `property`, `value`, `expectedRevision` |
| `POST /api/analyze` | `projectId`, `files` (ruta → contenido del borrador); devuelve recursos, relaciones y diagnósticos sin escribir |
| `POST /api/edit-draft` | `projectId`, `path`, `content`, `resourceId`, `property`, `value`; devuelve el `content` editado sin escribir |
| `POST /api/resource-draft` | `projectId`, `path`, `content`, `expectedRevision`, `resource` (`type`, `name`, `attributes`: `{name, value}` literal o `{name, expression}`); devuelve `content` con el bloque añadido al final y su `line`, sin escribir. `409 revision_conflict` si el archivo cambió desde `expectedRevision`; `400 duplicate_resource` o `400 invalid_resource` |
| `POST /api/resource-file` | `projectId`, `path` (nombre `.tf` sin carpetas), `resource`; crea el archivo con `O_EXCL` y devuelve el snapshot. `409 file_exists` si ya existe |
| `GET /api/floci` | Estado: endpoint, si el emulador responde, Terraform detectado y su versión, trabajo actual, plan, recursos desplegados y variables |
| `POST /api/floci/run` | `action` (`start`, `plan`, `apply`, `destroy` o `refresh`), `projectId`, `variables`; responde `202` con el trabajo, `409 floci_error` si hay otro en curso y `400 floci_error` ante una acción o un proyecto no válidos |
| `POST /api/floci/cancel` | Cuerpo `{}`; cancela el trabajo en curso |
| `POST /api/floci/emulator` | `emulator` (`floci` o `aws`); responde el estado nuevo, `409 floci_error` si hay un trabajo en curso y `400` ante un emulador desconocido |
| `GET /api/events` | Stream SSE con eventos `project` y snapshots completos |

`cmd/terradock` siempre crea el ejecutor de Floci; las rutas de Floci solo responden `503 floci_unavailable` cuando el servidor se construye sin él, como en algunas pruebas. La revisión esperada corresponde al hash del archivo de origen, también para editar una propiedad. El servidor verifica `projectId` bajo el mismo bloqueo que el guardado; una operación destinada al proyecto anterior recibe `409 project_conflict`, incluso cuando los dos proyectos contienen archivos con el mismo nombre y contenido. Una revisión obsoleta recibe `409 revision_conflict`. Las respuestas de error incluyen `code` y `error`.

## Orden de actualizaciones y borradores

Cada snapshot incluye `instanceId` y `sequence`. `instanceId` es un identificador público aleatorio de la instancia del gestor, independiente del token de autenticación. `sequence` aumenta con cada actualización publicada, incluido cambiar de ejemplo o carpeta, los errores de lectura y su recuperación. Cambiar de proyecto no reinicia la secuencia; iniciar otro proceso genera una identidad nueva.

HTTP y SSE pueden llegar en un orden distinto al de las operaciones. El cliente confirma la identidad mediante `/api/session` y compara las secuencias dentro de esa instancia para evitar que una respuesta tardía sustituya una vista más reciente. La respuesta concreta de un guardado conserva la revisión que produjo esa operación; una actualización posterior de otro cliente no autoriza a rebasar automáticamente un borrador sobre ella.

El servidor comparte un proyecto activo entre sus pestañas. Los borradores pertenecen a cada pestaña y conservan el proyecto y revisión desde los que comenzaron. Si una modificación deja HCL inválido, se muestran la nueva fuente y sus diagnósticos mientras el gráfico conserva la última configuración válida del proyecto. La observación de cambios externos usa eventos nativos del sistema de archivos (fsnotify) con un margen de 25 ms y una lectura periódica de respaldo cada 2 s (300 ms si no hay eventos nativos). No supone un plazo máximo de actualización garantizado.

Los borradores se analizan sin escribir en disco: `POST /api/analyze` recibe el contenido de los archivos con cambios y devuelve recursos, relaciones y diagnósticos, y `POST /api/edit-draft` aplica un literal del inspector sobre el texto del borrador. Ambos usan el mismo parser y editor que el guardado. El autoguardado del cliente persiste el borrador con `PUT /api/files` cuando la vista previa confirma que el HCL es válido, con la misma comprobación de revisión que un guardado manual. Los guardados de una pestaña se hacen de uno en uno; uno pedido mientras otro está en curso espera su turno.

Crear un recurso desde el diagrama sigue el mismo camino que el inspector. `terraform.InsertResource` genera el bloque con `hclwrite` a partir de identificadores validados (los literales se codifican con `hclwrite`; las expresiones deben ser una única expresión HCL) y lo concatena al final del texto: el contenido previo queda como prefijo exacto, y el resultado se vuelve a analizar para comprobar que añade exactamente ese bloque. `POST /api/resource-draft` lo aplica sobre el borrador (o el texto guardado) y comprueba que su revisión base sigue siendo la del archivo; el cliente lo guarda como borrador y el autoguardado lo persiste con `PUT /api/files`. Para un archivo nuevo no hay revisión previa, así que `POST /api/resource-file` escribe directamente: abre la raíz permitida (`--root`) como `os.Root` y resuelve dentro de ella la ruta relativa del archivo (una carpeta sustituida por un enlace simbólico después de la comprobación no puede sacar la escritura de la raíz) y crea el archivo con `O_EXCL`, así que nunca reemplaza un archivo ni sigue un enlace simbólico. El archivo toma los permisos del primer `.tf` de la carpeta (o `0644`), siempre con lectura y escritura para el propietario, y se rechazan los nombres de dispositivo de Windows. En el cliente, `liveFile` vuelve a leer el archivo en cada intento de una edición del inspector o de una creación, porque un autoguardado puede terminar durante la petición y cambiar la revisión base. Las plantillas de la paleta son datos en `web/src/features/create/templates.ts`, compartidos con la demo pública, que usa la operación `create` de `internal/publicdemo`.

Las explicaciones del inspector son datos en `web/src/lib/explanations.ts`, incluidos en el build: la app y la demo las muestran sin hacer peticiones, y no pasan por el análisis. Las conexiones salen de `dependsOn` y del texto de cada propiedad, de modo que cada una se atribuye a la propiedad que la crea. Para explicar un tipo nuevo, añade su entrada con una o dos frases, sus propiedades habituales y los enlaces oficiales con los que contrastaste cada afirmación. Si añades un tipo a la paleta o a los ejemplos, `explanations.test.ts` falla hasta que lo tenga.

Cada recurso del análisis lleva `line` y `endLine`: el bloque completo o, en un local, solo su atributo. Para resaltar la declaración y elegir el nodo según el cursor, el editor mide los bloques con llaves sobre el texto actual (sigue siendo correcto con HCL inválido) y usa `endLine` solo en los locals, que comparten bloque.

Cada pestaña copia sus borradores en IndexedDB bajo una clave propia (raíz, carpeta, archivo e identificador de pestaña), así que dos pestañas abiertas no se pisan. Las pestañas se avisan con `BroadcastChannel` de qué archivos tienen borradores, usando el mismo identificador; el canal se cierra en `pagehide` y se reabre si la página vuelve de la caché de navegación. Al abrir un proyecto, la pestaña espera unos 100 ms a que respondan las demás antes de ofrecer borradores; las entradas de una pestaña que haya respondido durante la vida de la página no se ofrecen, no se borran y no caducan, y «Borrar borradores guardados» tampoco toca las de pestañas abiertas.

El paquete `internal/floci` ejecuta Terraform contra el emulador en una copia de trabajo, ubicada en la caché del usuario, que contiene los archivos guardados, los `tfvars` del proyecto y los archivos de override del provider `aws` y del backend `local`. El entorno del proceso no incluye las variables de nube del usuario (`AWS_*`, `ARM_*`, `GOOGLE_*`, `OCI_*`…) ni sus `TF_*`, salvo `TF_CLI_CONFIG_FILE` y `TF_TOKEN_*` (mirrors y registros privados), y fija `CHECKPOINT_DISABLE=1`. `floci start` y `terraform version` reciben el entorno saneado sin ninguna `TF_*`. «Aplicar» solo ejecuta el archivo de plan generado para la misma huella de archivos. Al cancelar, o al cerrar TerraDock con `Ctrl+C`, Terraform recibe una sola interrupción y hasta 30 segundos para terminar lo que tiene en curso y guardar su estado; en Windows se detiene de inmediato.

Si el proyecto usa Azure, Google Cloud u Oracle Cloud, o los tiene desplegados en el emulador, esa misma copia se monta en un contenedor de Terraform (`internal/floci/clouds.go`). El motivo es la seguridad: los providers `azurerm`, `google` y `oci` no permiten redirigir todas sus peticiones, y pueden encontrar las credenciales guardadas en el equipo. En el contenedor no hay carpeta personal, y plan, aplicar y destruir usan una red interna de Docker sin salida a internet, en la que los emuladores responden a los nombres que buscan los providers (`management.azure.com`, `compute.googleapis.com`…). `init` usa la red normal y `show`, ninguna. Los emuladores se inician sin privilegios, sin acceso a Docker y publicados en `127.0.0.1`; TerraDock solo los da por buenos si presentan el certificado que él conoce. Después de `init` se lee `.terraform.lock.hcl`: si un módulo trajo un provider de nube que no está redirigido, la operación se detiene.

Con AWS Emulator, la copia vive en `aws/` dentro de la caché, el provider recibe `custom_ca_bundle` y `AWS_CA_BUNDLE` con el certificado que el emulador escribe en la carpeta montada (`aws-emulator/<puerto>/ca.pem`), y la comprobación de salud (`/__admin/health`) solo confía en esa CA. El certificado cambia en cada arranque. Como el emulador guarda los recursos solo en memoria, su huella identifica el proceso: si cambia, el estado leído antes no se muestra y el siguiente plan descarta el `tfstate` anterior. «Iniciar» construye la imagen con el Dockerfile embebido (`aws-emulator.Dockerfile`) solo si falta y arranca el contenedor en `127.0.0.1`, con `--auth off` (TerraDock usa claves de prueba) y la telemetría desactivada.

El cliente solo pide `GET /api/floci` mientras la pestaña Floci está visible o hay una operación en curso, para que plan, aplicar y destruir sigan actualizando el diagrama aunque se salga de la pestaña. Ese estado comprueba si el endpoint responde y, una vez por proceso y fuera del bloqueo del ejecutor, lee `terraform version -json`; no se reintenta si falla. Como el estado no se refresca siempre, el diagrama no muestra marcas de un estado leído para otro proyecto y descarta las de un plan leído para una revisión guardada anterior.

## Colocación del diagrama

`buildGraph` (`web/src/features/architecture/graph.ts`) deriva la estructura (qué nodo va dentro de qué VPC o subred, y las referencias) y delega las posiciones en un layout de `features/architecture/layout/`:

- `layered.ts` es el único módulo que importa `@dagrejs/dagre`. Ordena por capas, de arriba abajo, de dentro afuera: primero cada subred, después cada VPC con sus subredes como un bloque y al final el nivel superior. No usa el modo compuesto de dagre. Una referencia entre contenedores distintos se eleva a los hijos del contenedor común más cercano, y la que une un nodo con su propio contenedor se omite. Cada fila se centra en el eje de su contenedor, con lo del mismo tamaño a ambos lados y en orden alfabético si eso no cruza más referencias; las partes de más de 30 nodos conservan los sitios de dagre. Las partes sin conexión se empaquetan en filas centradas. Proveedores, variables y locals quedan en columnas a la izquierda y los outputs a la derecha, ordenados según la altura de sus vecinos. La entrada se ordena por id, así que el resultado no depende del orden de los archivos.
- `route.ts` traza las referencias, en el lienzo y en la exportación. Cada línea busca el camino más corto por los huecos (A* sobre los carriles que dejan las tarjetas), con un coste por esquina, y nunca pasa por encima de una tarjeta. Los títulos de VPC y subred, y los contenedores ajenos, se pueden cruzar pero cuestan más. Empieza mirando solo sus dos extremos y añade cada obstáculo cuando choca con él. Las rutas se recalculan cuando cambia el sitio de algún nodo o una referencia, no al escribir, y solo las que ese cambio puede afectar (`createRouter`).
- `tracks.ts` separa después las líneas que irían juntas. Las que salen del mismo recurso comparten tramo; las de recursos distintos van en paralelo, cada una por su carril, en el orden que menos cruces deja. Al llegar a una tarjeta, cada una tiene su punta. Donde una línea horizontal cruza una vertical de otro origen, salta por encima con un arco (`bridges`).
- `clouds.ts` calcula el contorno de cada nube (AWS, Azure, Google Cloud, Oracle Cloud) a partir de los nodos de nivel superior. No es un nodo: no se selecciona ni se mueve, y sigue a lo que contiene. `layered.ts` coloca juntos los recursos de cada nube y `stable.ts` evita que un recurso nuevo caiga en el contorno de otra.
- `bends.ts` guarda la forma de las líneas movidas a mano como las coordenadas de sus tramos, así que siguen a sus nodos. Si una tarjeta queda encima, se dibuja la automática. `RoutedLine.tsx` dibuja la línea y atiende el arrastre; la exportación usa los mismos puntos.
- `grid.ts` es la rejilla fija anterior. Hoy solo coloca los hijos de un contenedor que aparece mientras se escribe.
- `stable.ts` (`stabilize`) se ejecuta en cada actualización: al escribir, desde el inspector, cuando cambia un archivo en disco o al cambiar de vista. Conserva la posición de cada nodo existente, también si se renombra. Devuelve a su sitio un nodo que reaparece y coloca cada nodo nuevo en el primer hueco libre de su contenedor, junto a su primer vecino. Ajusta cada contenedor al marco de sus hijos y empuja solo a los hermanos que llegue a solapar. Para buscar hueco consulta una rejilla de cubos de 256 px con las cajas ya colocadas en el contenedor, no cada hermano. Cuando la estructura no cambia o aparece un recurso, tarda menos de 1 ms con 300 y con 1000 recursos; 500 recursos nuevos de nivel superior entre 1000 se colocan en unos 50 ms (Node, [rendimiento](performance.md)).

El layout por capas solo corre al abrir un proyecto (cambia `projectKey`, el `id` del proyecto), al pulsar **Ordenar** y cuando una actualización trae otro diagrama (`replacesDiagram` en `stable.ts`): los nodos realmente nuevos, que no estaban en pantalla ni entre las posiciones recordadas de nodos quitados, son al menos 10 y superan a los que siguen. Las bajas nunca reordenan, así que cortar y pegar, o deshacer un borrado grande, devuelve cada nodo a su sitio. Decide por `id`: un renombrado masivo cuenta como nodos nuevos. `placeUpdate` es el camino que sigue el lienzo en cada actualización; al reordenar vacía las posiciones recordadas, que pertenecían al orden anterior. El `id` de un proyecto local deriva de su ruta, así que volver a abrir la carpeta que se está viendo conserva las posiciones. `resetKey` (proyecto y vista) solo reencuadra la vista. Las posiciones del último proyecto se guardan en memoria mientras el lienzo está desmontado (vistas Código y Análisis), no en disco.

Deshacer y rehacer (`web/src/app/history.ts`) guardan una sola lista con dos tipos de paso: de colocación (`arrangement.ts`, posiciones y líneas antes y después) y de texto (un archivo antes y después, al crear un recurso o editar una propiedad). Un paso de texto se deshace con la misma fusión de tres vías que los conflictos con el disco (`rebase.ts`), por lo que conserva lo escrito después en otras líneas. El editor mantiene su propio historial.

La exportación (`exportDiagram.ts`, `rasterize.ts`) serializa ese mismo modelo de nodos, no el DOM. Comparte con el lienzo iconos, colores y textos (`diagramIcons.ts`, `cardDetail`).

Los iconos de AWS (`web/src/assets/aws`) son los SVG oficiales, sin modificar y con su nombre original. Los de servicio (`Arch_*`) son los del paquete de enero de 2023, el último con degradado, por decisión de diseño: los paquetes posteriores usan un color liso. Al exportar, cada icono recibe identificadores propios, porque AWS llama igual al degradado de todos y Google, a los colores. `web/src/lib/awsIcons.ts` dice cuál lleva cada tipo de Terraform. Los de OCI (`web/src/assets/oci`, `ociIcons.ts`) salen del PowerPoint oficial de Oracle, que solo los publica como formas: se convirtieron a SVG una a una, con sus trazos y colores. Oracle no publica una versión para fondos oscuros: en el tema oscuro, el CSS invierte la luz de los mismos archivos y conserva sus dos tonos (`.oci-icon`); el tema claro y las exportaciones llevan los colores originales. Los de Azure (`web/src/assets/azure`, `azureIcons.ts`) son los SVG del paquete oficial de Microsoft, sin modificar. Los de Google Cloud (`web/src/assets/google`, `googleIcons.ts`) también son los originales: los de los productos principales, de 2025, y para los demás los anteriores, que Google sigue publicando.

## Sugerencias del editor

`web/src/features/editor/completion.ts` decide qué se puede escribir en una posición, sin saber nada de la interfaz: recibe el texto, el cursor y los recursos del proyecto. `hclContext.ts` averigua dónde está el cursor (bloque, argumento, comillas, lista) con un lector tolerante, porque mientras se escribe el HCL casi nunca es válido. La app las muestra con el desplegable de Monaco (`suggest.ts`) y la demo con una lista propia (`web/src/demo/useSuggestions.tsx`). Las dos enseñan en gris, detrás del cursor, lo que falta de la sugerencia elegida; `Tab` lo escribe.

Los datos son `catalog.json`, generado por `scripts/editor-catalog.mjs` a partir de los esquemas de los proveedores y de las tablas de AWS, Azure, Google Cloud y Oracle, y `values.ts`, con las listas cerradas y las referencias habituales, escrito a mano. Las pruebas comprueban que cada nombre de `values.ts`, de las plantillas y de las explicaciones exista en el catálogo.

## Desarrollo y build

Durante el desarrollo, Vite sirve el frontend en `127.0.0.1:5173` y reenvía la API al proceso Go en `127.0.0.1:7331`. `make dev-api` permite el origen exacto de Vite mediante `--dev-origin`; esa excepción es opcional y no se necesita para el build. Durante la ejecución del build, Go sirve los archivos de `web/dist` y la API desde un mismo puerto. Monaco y sus workers se incluyen en la compilación del frontend.

Hay dos formas de ejecutable:

- `make build` genera `bin/terradock`, que lee el frontend de `web/dist` (o de la ruta indicada con `--assets`). Es la forma que usan el desarrollo y las pruebas de navegador.
- `make package` (`scripts/package.sh`) compila con `-tags embed` un binario autocontenido por plataforma (macOS, Linux y Windows; ARM64 y AMD64) con el frontend incrustado, y genera `checksums.txt`. Ese binario abre el navegador al arrancar (`--open`, activo por defecto cuando el frontend va incrustado). Si se pasa `--assets`, usa esa carpeta en lugar de la copia incrustada.

El workflow [Binarios](../.github/workflows/release.yml) ejecuta `make package` en un runner ARM con el último parche de Go 1.27 (la biblioteca estándar va dentro del binario), prueba el binario linux/arm64 y crea el release en GitHub al publicar una etiqueta `v*`. Los archivos aparecen cuando se publica un release (etiqueta `v*`); si los enlaces todavía no descargan nada, aún no hay ninguno publicado y hay que compilar desde el código. Los instaladores, la firma de código y las actualizaciones automáticas son trabajo posterior.

## Decisiones deliberadas

- La interfaz corre en el navegador para evitar un runtime de escritorio adicional.
- Go comparte la responsabilidad del servidor y el análisis HCL para mantener las operaciones de archivos fuera del navegador.
- El diseño visual y el código se sincronizan mediante un modelo común con origen verificable.
- Terraform solo se ejecuta desde la pestaña Floci: una vez para leer su versión cuando se abre la pestaña, y al pulsar plan, aplicar, destruir o «Leer estado», siempre contra el emulador local. Abrir una carpeta, analizar o editar nunca lo ejecuta.
- La importación de planes JSON arbitrarios y la ejecución contra cuentas reales quedan fuera de esta entrega.
- Se publica compatibilidad parcial antes de ampliar recursos o evaluación semántica.

Referencias técnicas: [HCL](https://github.com/hashicorp/hcl), [módulos Terraform](https://developer.hashicorp.com/terraform/language/files), [Monaco Editor](https://github.com/microsoft/monaco-editor), [React Flow](https://reactflow.dev/) y [dagre](https://github.com/dagrejs/dagre).
