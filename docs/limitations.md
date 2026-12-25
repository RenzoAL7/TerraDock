# Compatibilidad y límites

Esta entrega permite demostrar el flujo de un IDE local y sirve de base para desarrollar TerraDock. No completa el contrato de v1.0 del [roadmap](roadmap.md). Una presentación cuidada y pruebas automatizadas no sustituyen la verificación pendiente sobre proyectos, sistemas y escenarios de recuperación reales.

## Demo pública en el navegador

La entrada `/demo/` permite editar un único `main.tf` en memoria, seleccionar recursos, modificar literales compatibles, crear recursos de la paleta al final del archivo, navegar al código y descargar el resultado. Reutiliza el parser y el editor locales compilados a WebAssembly. No abre carpetas ni llama al servidor Go; los cambios se pierden al recargar. Tiene límites de 64 KiB, 1000 líneas y 60 declaraciones. Si el HCL es inválido, muestra diagnósticos y conserva la última vista válida identificada como tal, con el inspector deshabilitado.

La [guía de la demo pública](browser-demo.md) describe las acciones y la compilación. Las limitaciones de interpretación y ejecución de este documento también se aplican a esa entrada. Los límites de archivos, guardado y carpetas que siguen corresponden únicamente a la aplicación local.

## Alcance de la aplicación local

| Área           | Alcance                                                                                                                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Archivos       | Terraform HCL en archivos `.tf` del módulo raíz seleccionado                                                                                                                                                                    |
| Recursos       | Recursos, fuentes de datos, módulos, variables, locals (un nodo por clave), outputs y proveedores (con alias), con sus referencias; iconos y contenedores propios para AWS, Azure, Google Cloud y OCI, y representación genérica para el resto |
| Expresiones    | Se conserva la expresión original; no se ejecutan funciones de Terraform ni consultas de proveedores                                                                                                                            |
| Editor         | Edición de texto y guardado mediante el servicio local                                                                                                                                                                          |
| Inspector      | Edición limitada a valores literales compatibles; expresiones calculadas en lectura                                                                                                                                             |
| Crear recursos | Paleta de 9 tipos de cada nube (AWS, Azure, Google Cloud y OCI) con sus atributos obligatorios; el bloque se añade al final de un `.tf` existente (como borrador) o en un archivo `.tf` nuevo                                                                             |
| Carpetas       | Navegación y apertura dentro de la raíz permitida por `--root`                                                                                                                                                                  |
| Diagrama       | Vista derivada de la configuración; relaciones estáticas, no estado de ejecución                                                                                                                                                |
| Ejemplo        | Configuración didáctica para probar la interfaz; sin despliegue AWS verificado                                                                                                                                                  |

## Límites de archivos y rutas

- Se leen como máximo **100 archivos `.tf` o `.tf.json`** del directorio seleccionado, sin fusionar los módulos de subcarpetas.
- Cada archivo admite hasta **2 MiB** y el conjunto hasta **20 MiB**; un MiB equivale a 1.048.576 bytes. Abrir o guardar contenido que exceda estos límites devuelve un error.
- El selector devuelve hasta 1.000 subcarpetas por ubicación y omite `.git`, `.terraform`, `node_modules` y enlaces simbólicos.
- Las carpetas seleccionadas deben quedar dentro de la raíz canónica de `--root`. Se rechazan escapes de ruta y componentes simbólicos dentro de esa raíz; un archivo `.tf` enlazado simbólicamente impide abrir ese módulo.
- Solo se guardan archivos regulares `.tf` ya presentes en el módulo abierto. La única forma de crear un archivo es **Crear recurso → Archivo nuevo…**: un nombre `.tf` sin carpetas ni espacios, junto a los demás archivos del módulo, que nunca reemplaza un archivo existente (ni sigue un enlace simbólico). No se renombran ni eliminan archivos desde la interfaz.
- Si otro programa crea, renombra o borra un `.tf`, el proyecto se actualiza solo. Un borrador de un archivo que ya no existe (por ejemplo, tras renombrarlo) queda huérfano: no se puede guardar con el nombre anterior ni vuelve a crear ese archivo, y la aplicación ofrece descargarlo.
- Estas comprobaciones delimitan el acceso normal de la aplicación; no constituyen un sandbox del sistema operativo frente a otros procesos locales.

## Interpretación

- No se expande el contenido de módulos locales o remotos; seleccionar una subcarpeta implica analizar ese módulo por separado.
- No se evalúa la precedencia de `.tfvars`, variables de entorno u opciones CLI.
- `count`, `for_each`, funciones y bloques dinámicos pueden conservarse como código; la demo no garantiza resolver su efecto. Un bloque con `count` o `for_each` lleva una marca en su nodo (`× 3`, `× var.n` o `for_each`) y se dibuja una sola vez.
- Las variables, los locals, los outputs y los proveedores son nodos de solo lectura: se muestran su valor por defecto o su expresión, pero no se evalúan ni se aplican `.tfvars`. Una referencia a una variable o un local no declarados aparece como aviso. Si una variable o un output declaran `sensitive = true`, o un local envuelve su valor en `sensitive(...)`, la tarjeta y el inspector muestran «(sensible)» en lugar del valor; el editor de código sigue mostrando el archivo tal cual. Un local que solo deriva de una variable sensible no se detecta, porque no se evalúan expresiones.
- La relación con un proveedor solo se dibuja cuando un recurso o un módulo lo nombra (`provider = aws.west`, `providers = { … }`); la asociación implícita por el prefijo del tipo no se dibuja.
- El inspector explica, en cada propiedad que no edita, el motivo: una referencia o variable, una función, una lista u objeto, `null`, un número que el navegador no representa con precisión, una propiedad fuera de la lista editable o un bloque que no es un recurso.
- La explicación en palabras sencillas del inspector cubre los tipos de la paleta y de los ejemplos, además de los bloques `variable`, `locals`, `output`, `provider`, `data` y `module`. Un tipo sin explicación no muestra nada. Describe el tipo de bloque y sus propiedades habituales, no la configuración concreta; de una fuente de datos explica qué es una consulta, no el tipo consultado.
- Los archivos `.tf.json` aparecen en la lista de archivos, en solo lectura y con un aviso, pero su contenido no se interpreta: sus recursos no llegan al diagrama. Tampoco se copian a la ejecución en el emulador, que sigue usando solo los `.tf`; la pestaña Emulador lo avisa y nombra los archivos omitidos.
- No hay validación semántica con esquemas de proveedores. Un archivo sintácticamente correcto todavía puede resultar inválido para Terraform o AWS.
- Los nombres, las etiquetas y las relaciones dibujadas no demuestran conectividad, seguridad o disponibilidad de una infraestructura real.

## Sugerencias del editor

- Aparecen al escribir y con `Ctrl+Espacio`. `Intro` o `Tab` aceptan y `Esc` cierra. No usan la red: los datos van dentro de TerraDock.
- Cubren 92 tipos de recurso y consulta de AWS, 91 de Azure, 96 de Google Cloud y 74 de OCI, con los argumentos de sus proveedores oficiales; valores de `instance_type`, `instance_class`, `runtime`, `size`, `machine_type`, `shape`, regiones y otras listas cerradas; y referencias a lo declarado en el proyecto.
- Son una ayuda, no una validación: puedes escribir cualquier otro valor. Que un tamaño aparezca no significa que exista en tu región, con tu motor de base de datos o en el emulador.
- Son una foto de la documentación de la fecha en que se generaron. Se actualizan con [`scripts/editor-catalog.mjs`](development.md#actualizar-las-sugerencias-del-editor).
- No completan lo que hay dentro de módulos, de políticas en JSON ni de tipos fuera de esa lista.

## Edición y recuperación

La demo comprueba revisiones para detectar cambios sobre una versión distinta del archivo. Esto ayuda a evitar sobrescrituras obsoletas; no equivale a completar todos los escenarios de edición colaborativa, recuperación tras fallos de alimentación o modificaciones simultáneas de otros programas.

La escritura atómica y la comprobación previa tienen límites frente a herramientas externas que no comparten el mismo mecanismo de coordinación. La recuperación de historial y el cierre de todos los escenarios de la etapa 3 siguen pendientes. El repositorio debe conservar evidencia de los escenarios concretos que sí se prueban.

Cuando un archivo cambia en disco mientras tiene un borrador, el editor muestra una comparación (disco a la izquierda, borrador a la derecha) con tres acciones:

- **Conservar el mío** aplica tus cambios sobre la versión nueva del disco (fusión de tres vías por líneas) y la guarda con la revisión nueva. Solo ocurre si tus cambios y los externos no tocan las mismas líneas ni líneas contiguas; si las tocan, no se escribe nada y se abre el resultado con marcas `<<<<<<<`, `=======` y `>>>>>>>` para resolverlo a mano. Si otro guardado está en curso, este espera su turno y el editor muestra «Guardado pendiente».
- **Usar el del disco** descarta el borrador.
- **Editar el resultado** permite corregir el texto final; al aplicarlo queda como borrador sobre la versión del disco con la que se preparó y sigue el flujo normal de guardado. Si el archivo vuelve a cambiar mientras lo editas, se avisa y, al aplicar, la comparación aparece de nuevo con la versión más reciente: el cambio externo no se deshace en silencio.

La fusión compara líneas de texto, no la estructura HCL: dos cambios en líneas distintas de un mismo bloque se combinan aunque juntos no tengan sentido para Terraform. Con diferencias muy extensas (más de 2.000 líneas distintas) no se intenta combinar y se pide resolver a mano.

El guardado prepara un archivo temporal, conserva los bits de permisos, sincroniza su contenido y vuelve a comprobar la revisión antes de reemplazar el original. La comprobación y el reemplazo no son una transacción compartida con otros editores: existe una ventana de carrera. Las pruebas de `internal/workspace` fijan el comportamiento real en esa ventana:

- Si otro programa escribe el archivo mientras se prepara el temporal (hasta la última comprobación), el guardado se rechaza como conflicto, el archivo externo se conserva y el borrador sigue en la pestaña.
- Si la escritura externa cae entre la última comprobación y el reemplazo (un intervalo muy corto), gana el guardado de TerraDock y el cambio externo se pierde. Después, disco y aplicación coinciden.

No se promete preservar todos los metadatos del sistema de archivos ni recuperación frente a pérdida de alimentación.

Los borradores sin guardar se copian al **perfil del navegador** (IndexedDB) unos 400 ms después de dejar de escribir, y al ocultar o cerrar la pestaña. Cada borrador se identifica por la raíz de `--root`, la carpeta del proyecto (o el ejemplo), el archivo y la pestaña que lo escribió, y guarda la revisión y el texto del archivo del que partió. Dos pestañas abiertas nunca pisan ni borran la copia de la otra. Al volver a abrir ese proyecto, TerraDock ofrece **Restaurar borrador** si el archivo no cambió, o **Comparar con el disco** si cambió desde entonces. Si varias pestañas cerradas dejaron un borrador del mismo archivo, se ofrecen de uno en uno, del más reciente al más antiguo. Se borran al guardar o descartar. Los que llevan más de 7 días se eliminan al volver a abrir TerraDock en ese mismo origen (`http://127.0.0.1:<puerto>`); si no vuelves a abrirlo, siguen en el perfil. En **Ayuda**, **Borrar borradores guardados en este navegador** elimina las copias que dejaron pestañas cerradas; no toca las de la pestaña actual ni las de otras pestañas abiertas que hayan dado señales por `BroadcastChannel`. Una pestaña abierta que no respondió (por ejemplo, sin `BroadcastChannel`) puede perder su copia hasta su siguiente cambio.

- El tema, la última vista del diagrama, el tamaño de la vista dividida y las últimas 6 carpetas abiertas (su ruta, no su contenido) se guardan también en ese perfil (`localStorage`).
- Quedan en el equipo, sin cifrar, en el perfil del navegador que usaste: otro navegador, otro perfil o una ventana privada no los ven. Borrar los datos del sitio los elimina.
- El almacenamiento es del origen, no de TerraDock: cualquier otra aplicación local servida en el mismo puerto puede leer y borrar estos borradores.
- Si el navegador no permite IndexedDB (algunos modos privados) o se queda sin espacio, la aplicación sigue funcionando sin esa copia; los borradores vuelven a vivir solo en la pestaña.
- Si escribes en un archivo que tiene un borrador por restaurar, el nuevo se guarda aparte y no reemplaza al anterior: este sigue ofrecido para **Descargar** o **Descartar** y solo se pierde si lo decides.
- La copia no sustituye a guardar: un cierre inesperado puede perder lo escrito en los últimos instantes.

Si otra pestaña cambia el proyecto, los borradores conservan su identidad original y no pueden guardarse silenciosamente sobre el nuevo proyecto. Las pestañas del mismo navegador se avisan (con `BroadcastChannel`, sin salir del navegador) cuando una tiene un borrador sin guardar de un archivo que la otra está mirando; ese borrador no se ofrece para restaurar mientras la otra pestaña siga abierta. Si una pestaña se cierra de forma inesperada, el aviso puede quedar hasta recargar.

### Crear un recurso desde el diagrama

- El bloque siempre se añade **al final** del archivo elegido; lo anterior se conserva byte a byte (también los saltos de línea CRLF). No se elige la posición ni se reordenan bloques.
- En un **archivo existente**, la inserción se aplica sobre su borrador si existe y, si no, sobre su versión guardada; el resultado es un borrador que llega al disco con el autoguardado o al guardar (⌘/Ctrl + S). Si un guardado de ese archivo termina mientras se prepara el bloque, se vuelve a preparar sobre la revisión recién guardada. El servidor rechaza la operación si el archivo cambió en disco desde la revisión del borrador, y la paleta no ofrece archivos cuyo borrador está en conflicto.
- Se rechaza un nombre que no sea un identificador HCL ASCII (letras, dígitos, `_` o `-`, empezando por letra o `_`, hasta 64 caracteres) y un `resource` con el mismo tipo y nombre en cualquier archivo `.tf` guardado del módulo. Un duplicado en el borrador sin guardar de **otro** archivo se detecta después, como diagnóstico, y pausa el autoguardado.
- El archivo de destino debe tener HCL válido. Un **archivo nuevo** se escribe en disco en cuanto se pulsa **Crear recurso**, sin pasar por borrador (en el ejemplo en memoria, solo en memoria); para quitarlo hay que borrarlo fuera de TerraDock, porque la interfaz no elimina archivos. Toma los permisos del primer `.tf` de la carpeta (o `0644` si no hay ninguno), siempre con lectura y escritura para el propietario para poder guardarlo después, y su nombre no puede ser un nombre de dispositivo de Windows (`con`, `prn`, `aux`, `nul`, `com0`–`com9`, `lpt0`–`lpt9`, con cualquier extensión) para que el módulo siga siendo portable.
- Las plantillas llevan los atributos obligatorios y algunos valores de partida (por ejemplo `t3.micro`), no recomendaciones de producción. Una subred nueva toma el primer `/24` libre de su red, si el rango de esta está escrito como texto; si viene de una variable, parte de `10.0.1.0/24`. En AWS y OCI nace privada y el diálogo permite hacerla pública, pero no crea el internet gateway ni la tabla de rutas que le dan salida. En Azure y Google Cloud no se pregunta: ahí depende de si cada máquina tiene IP pública. El `bucket_prefix` de S3 se deriva del nombre en minúsculas, se recorta a los 37 caracteres que admite AWS y lleva delante `bucket-` si empezaría por un prefijo que S3 reserva (`xn--`, `sthree-`, `amzn-s3-demo-`); el diálogo avisa de ambos cambios. La base de datos RDS se crea cifrada (`storage_encrypted = true`) y destruible, para poder crearla y borrarla en el emulador: `deletion_protection = false` y `skip_final_snapshot = true`. El diálogo lo recuerda: para AWS real, activa `deletion_protection` y quita `skip_final_snapshot`. Una referencia obligatoria sin destino (una subred sin VPC, una Lambda sin rol, una EC2 sin variable de AMI) se omite y el diálogo lo avisa: hay que completarla en el código antes de desplegar.
- **Deshacer** quita el bloque del archivo aunque hayas cambiado otras partes. Si cambiaste esa misma parte en el código, TerraDock lo avisa y no toca nada: corrígela en el código. Si el recurso se creó en un archivo nuevo, el archivo queda vacío, no se borra.
- No se conecta arrastrando de un nodo a otro: las referencias se eligen en el diálogo al crear, o se escriben en el código.

### Ordenar el diagrama

- El orden por capas solo se calcula al abrir un proyecto (o al cambiar de ejemplo), al pulsar **Ordenar** y cuando un cambio trae otro diagrama. Los dos últimos casos recolocan todo, incluidos los nodos movidos a mano. Mientras se edita, los nodos existentes no se mueven, salvo que un contenedor crezca y empuje a un hermano que pasaría a solapar.
- Un cambio trae otro diagrama cuando aparecen al menos 10 recursos realmente nuevos (ni en pantalla ni quitados antes en la misma pestaña) y superan a los que siguen. Pasa con un `git checkout` a otra rama o al pegar un archivo grande en un proyecto pequeño, pero también al renombrar de una vez la mayoría de los recursos: el renombrado se reconoce nodo a nodo solo por debajo de ese umbral. Quitar recursos nunca reordena. Tras reordenar, la pestaña olvida las posiciones de los recursos quitados, porque eran del orden anterior; volver a la rama de antes la ordena de nuevo.
- Las posiciones no se guardan en disco ni en el código. Se conservan al cambiar de vista y al volver a abrir el proyecto que se está viendo, mientras la pestaña siga abierta. Recargar la página, o abrir otro proyecto o ejemplo y volver, lo ordena de nuevo.
- Un nodo que desaparece y otro del mismo tipo que aparece en el mismo contenedor, en la misma actualización, se tratan como un renombrado: el nuevo ocupa el sitio del anterior. Si en esa misma edición se borra un recurso y se escribe otro distinto del mismo tipo, el nuevo también hereda ese sitio.
- Un recurso que reaparece (deshacer, cortar y pegar) vuelve a su sitio si sigue libre, y si no a uno cercano, también cuando se corta más de la mitad del diagrama. Los recursos de una VPC o subred que reaparece con ella se colocan en cuadrícula dentro de ella. Si se corta el diagrama entero, al pegarlo se ordena por capas. La pestaña recuerda hasta 2000 posiciones de recursos eliminados, mientras siga abierta.
- Los recursos nuevos se colocan junto a su primer vecino, por el orden de las referencias. Si no tienen ninguna, van al primer hueco libre leyendo de izquierda a derecha y de arriba abajo, que puede quedar lejos de la vista actual. Al crear un recurso desde el diagrama, este centra el nodo.
- Las referencias entre contenedores se ordenan entre los contenedores, no entre sus recursos. Dentro de una subred, una referencia a algo de otra VPC no cambia el orden interno. Los ciclos se rompen y alguna referencia puede quedar apuntando hacia arriba.
- Variables, locals y proveedores van en columnas a la izquierda, y los outputs a la derecha. Sus referencias suelen dibujarse en horizontal.
- Las líneas rodean las tarjetas. Las que salen del mismo recurso comparten tramo; las de recursos distintos van separadas y, si se cruzan, una salta sobre la otra. En un hueco muy lleno pueden quedar muy juntas: al seleccionar un recurso se resaltan las suyas. Si mueves una tarjeta encima de otra y no queda paso, la línea cruza en directo.
- El contorno de cada nube agrupa sus recursos. Dice la región solo si todos los bloques `provider` de esa nube dan la misma, escrita como texto. Variables, módulos y recursos de otros proveedores quedan fuera. Si arrastras un recurso lejos, el contorno crece con él y puede tapar otras piezas.
- AWS dibuja distinto las subredes públicas y las privadas. TerraDock usa el icono de pública si `map_public_ip_on_launch` es `true` o si su nombre lo dice («public», «pública»), y si no, el de privada. No sigue las tablas de rutas, que es lo que lo decide en AWS.
- AWS no publica un icono de security group: lleva el escudo genérico de TerraDock.
- En OCI, las subredes van dentro de su VCN y las instancias dentro de la subred de su `create_vnic_details`. Oracle no tiene un icono de subred: usa el de su tabla de rutas y lista de seguridad, como en su kit. No distingue subredes públicas de privadas. Oracle solo publica sus iconos para fondos claros: el tema oscuro muestra los mismos con la luz invertida. El tema claro y las exportaciones llevan los originales.
- En Azure, las subredes van dentro de su red virtual y las máquinas dentro de la subred de su primera interfaz de red. Las líneas que salen de un grupo de recursos solo se ven al seleccionarlo a él o al otro extremo: casi todo depende de él y taparían el resto.
- En Google Cloud, las subredes van dentro de su red VPC y las máquinas dentro de la subred de su `network_interface`. Desde 2025 Google solo da un icono propio a sus productos principales: el resto lleva el anterior, en azul, que sigue publicado. No hay uno de subred: usa el de red.
- Los demás proveedores (Cloudflare, Kubernetes…) se dibujan con iconos genéricos y sin contenedores.

### Mover las líneas, deshacer y rehacer

- Se arrastra un tramo de la línea hacia un lado. No puede quedar encima de un recurso: se detiene en su borde y salta al otro lado cuando el puntero lo pasa. Sí puede cruzar el título de una VPC o una subred. Doble clic la devuelve a la automática. Solo se mueve con el puntero, no con el teclado.
- Si después mueves un recurso encima de una línea colocada a mano, esa línea vuelve a la automática mientras el recurso siga ahí.
- Como las posiciones, las líneas colocadas a mano no se guardan en disco: se pierden al recargar la página, al abrir otro proyecto y al pulsar **Ordenar** (que se puede deshacer). Al cambiar el nombre de un recurso, sus líneas vuelven a la automática.
- ⌘/Ctrl + Z en el diagrama deshace lo hecho en él: mover, **Ordenar**, crear un recurso o cambiar una propiedad en el inspector. Lo escrito en el código tiene su propio deshacer, con el cursor en el editor. Se recuerdan los últimos 100 cambios, hasta recargar o abrir otro proyecto.
- Deshacer algo que cambió el código lo escribe en el archivo como cualquier otro cambio, con el autoguardado activo.

### Exportar el diagrama

- Se exporta lo mismo que se ve, en el estado en que está: posiciones, contenedores, referencias, el nodo seleccionado, los recursos atenuados por la búsqueda y las marcas del emulador (`+ crear`, `✓ desplegado`…) si la pestaña Emulador las calculó. Los borradores sin guardar se exportan tal como los muestra el diagrama, y la banda superior lo indica.
- Los valores `(sensible)` siguen ocultos: la tarjeta exportada usa el mismo texto que la del lienzo, y el valor real nunca entra en el archivo. Los nombres, los tipos, los CIDR y los demás literales visibles sí entran: revisa el archivo antes de compartirlo.
- El SVG se genera desde el modelo del diagrama, no desde la pantalla: incluye los nodos que no están dibujados porque quedan fuera de la vista (con más de 150 recursos solo se dibuja lo visible). Lleva dentro Manrope e Geist Mono (unos 75 KB) para verse igual en cualquier equipo. No incluye la miniatura, la leyenda ni los controles del lienzo.
- Los iconos de las cuatro nubes van dentro del archivo, con su dibujo original. Si publicas el diagrama, atribúyelos a Amazon Web Services, a Microsoft, a Google y a Oracle.
- El PNG se dibuja a 2× y se reduce si pasara de unos 16,7 millones de píxeles (o de 16 384 px por lado), para que el navegador pueda generarlo. Un diagrama muy grande sale con menos resolución; el SVG no tiene ese límite.
- El ancho de los textos se aproxima: un nombre muy largo se recorta en el borde de la tarjeta igual que en el lienzo, pero el corte puede caer en otra letra.

Las propiedades no compatibles se editan desde el código. Una propiedad que referencia una variable no debe reemplazarse silenciosamente por un literal desde el inspector.

## Fuera de esta entrega

- Ejecutar Terraform fuera del emulador. `init`, `plan`, `apply` y `destroy` solo existen contra Floci o AWS Emulator (experimental), desde la pestaña Emulador y sobre una copia privada (ver [emuladores locales](#emuladores-locales)). No hay ejecución contra cuentas reales ni un `validate` independiente.
- Importar un plan JSON arbitrario o comparar atributos con un estado Terraform. El plan generado contra el emulador sí se muestra sobre el diagrama.
- Crear infraestructura mediante conexiones o movimientos del canvas.
- Análisis completo de seguridad, costos, rutas o impacto de cambios. **Análisis** revisa una lista corta de [buenas prácticas](good-practices.md) mirando solo el código: cumplirlas todas no significa que el proyecto esté listo para producción.
- Integración Git, colaboración multiusuario y sincronización en la nube.
- Instaladores, firma de código y actualizaciones automáticas. Los binarios autocontenidos para ARM64 y AMD64 en macOS, Linux y Windows ya se construyen (`make package` y el workflow Binarios), pero no están firmados: macOS y Windows muestran un aviso la primera vez. Los archivos aparecen cuando se publica un release (etiqueta `v*`); si los enlaces todavía no descargan nada, aún no hay ninguno publicado y hay que compilar desde el código.
- Certificación de funcionamiento en Windows y Linux de escritorio y pruebas con múltiples usuarios. La sincronización con 300 recursos sí está medida: el p95 queda por debajo de 1 s en una MacBook ARM con Chromium (ver [rendimiento](performance.md)), pero no en otras máquinas ni sistemas.

## Emuladores locales

| Emulador                                                           | Endpoint por defecto     | Cómo se inicia                                         |
| ------------------------------------------------------------------ | ------------------------ | ------------------------------------------------------ |
| [Floci](https://floci.io) para AWS                                 | `http://localhost:4566`  | `floci start` o «Iniciar Floci» en la pestaña Emulador |
| [Floci](https://floci.io/az/) para Azure                           | `https://127.0.0.1:4577` | «Iniciar Floci»; necesita Docker                       |
| [Floci](https://floci.io/gcp/) para Google Cloud                   | `https://127.0.0.1:4588` | «Iniciar Floci»; necesita Docker                       |
| [Floci](https://floci.io/oci/) para Oracle Cloud                   | `https://127.0.0.1:4599` | «Iniciar Floci»; necesita Docker                       |
| [AWS Emulator](https://github.com/aws/aws-emulator) (experimental) | `https://127.0.0.1:9297` | «Iniciar AWS Emulator»; necesita Docker                |

- TerraDock usa los emuladores de las nubes que aparecen en el proyecto, y «Iniciar Floci» arranca los que falten. AWS Emulator solo simula AWS.
- Si el proyecto, o un módulo suyo, usa `azuread`, `azapi` o `googleworkspace`, TerraDock no ejecuta Terraform: esos proveedores usarían las credenciales reales guardadas en tu equipo.
- `terradock --emulator aws` arranca con AWS Emulator seleccionado. El selector del panel cambia de emulador y cada uno guarda su plan y su estado por separado.
- Otro puerto: `--floci-endpoint http://localhost:4567`, `--floci-azure-endpoint https://127.0.0.1:4578`, `--floci-gcp-endpoint https://127.0.0.1:4589`, `--floci-oci-endpoint https://127.0.0.1:4600` o `--aws-emulator-endpoint https://127.0.0.1:9300`. Floci para AWS acepta loopback o `*.floci.io` (que debe resolver a tu equipo); los demás, solo `https` en loopback.
- Las variables se leen de `terraform.tfvars` y `*.auto.tfvars`. Las que falten se escriben en el panel y solo viven en memoria.
- Tras aplicar, los nodos desplegados se marcan `✓ desplegado`. Si los archivos cambian después del plan, hay que generar otro.
- «Iniciar AWS Emulator» construye una vez la imagen local `terradock/aws-emulator:lts` (AWS no publica una) con su paquete LTS oficial, y arranca el contenedor `terradock-aws-emulator` en `127.0.0.1` con la telemetría desactivada. Para actualizarlo: `docker image rm terradock/aws-emulator:lts` y vuelve a iniciarlo.

### Azure, Google Cloud y Oracle Cloud

Verificado en diciembre de 2026 con `floci/floci-az:0.20.0`, `floci/floci-gcp:0.16.0`, `floci/floci-oci:0.9.1` y los providers `azurerm` 4.81 y 5.16, `google` 8.12 y `oci` 10.1.

- **Sin salida a internet.** Con una de estas nubes en el proyecto, Terraform (`hashicorp/terraform:1.17.3`) se ejecuta en un contenedor. `init` descarga los providers y los módulos; plan, aplicar y destruir van por una red interna de Docker (`terradock-floci`) que solo llega a los emuladores. TerraDock comprueba que esa red no tenga salida antes de usarla.
- **Todo simulado.** Los emuladores guardan los recursos como datos: no arrancan máquinas, bases de datos ni clústeres, y no tienen acceso a Docker. Sirven para practicar plan, aplicar y destruir, no para conectarte a lo que creas.
- **Se conserva al reiniciar**, en la caché de TerraDock. Tras reiniciar el de Azure, el plan puede pedir crear otra vez el grupo de recursos.
- **Azure es lento.** El provider espera unos 10 segundos por recurso y unos 2 minutos por un Key Vault, como con la nube real.
- **Google Cloud usa un proyecto simulado**, `floci-local`: si el proyecto o la región están en variables, el panel las rellena. Las redes, las reglas y las máquinas tardan unos 10 segundos cada una; el resto es casi inmediato.
- **Oracle Cloud solo conoce su propio compartimento**, su zona, su espacio de nombres y sus imágenes. Si están en variables, el panel las rellena; si el código lleva un OCID escrito, el emulador lo rechaza. La región siempre es `us-ashburn-1`.
- **No todo está cubierto.** Floci simula 37 servicios de Azure, 28 de Google Cloud y 27 de OCI. Un tipo sin simular, como `oci_file_storage_file_system`, `google_compute_router` o `google_artifact_registry_repository`, falla al aplicar.
- **Varias nubes a la vez.** TerraDock conecta tu contenedor de Floci para AWS a la red de los demás. Tiene que estar en el mismo Docker.
- Los módulos privados que necesiten SSH y tu `TF_CLI_CONFIG_FILE` no están disponibles dentro del contenedor; los `TF_TOKEN_*`, sí, y solo en `init`.

### Límites de AWS Emulator

Verificado con la versión 1.0.578 (noviembre de 2026). Valida como AWS real, así que es más estricto que Floci; por ejemplo, rechaza tildes en la descripción de un security group.

- Rechaza `aws_instance` sin `availability_zone`: el provider envía una zona vacía y el emulador no la trata como «sin valor» ([fallo conocido](https://github.com/aws/aws-emulator/tree/main/issues/things-that-do-not-work)). Declara `availability_zone` en cada instancia.
- Rechaza `aws_db_instance` sin `engine_version`.
- Guarda los recursos solo en memoria. Si se reinicia, desaparecen y TerraDock descarta el estado de Terraform anterior en el siguiente plan.
- Atiende una sola región (`us-east-1`) y una sola cuenta (`000000000000`), y no evalúa políticas IAM.
- Las AMI válidas son las suyas: lístalas con `aws ec2 describe-images --owners amazon` apuntando al emulador.

Qué partes usan la red está en [ejecución local](#ejecución-local).

## Ejecución local

Go sirve la aplicación en loopback y la raíz elegida delimita el acceso a proyectos. No está diseñada para exponer el puerto a Internet ni para operar como un servicio multiusuario. El frontend y Monaco forman parte de los assets locales compilados.

En desarrollo se utilizan dos procesos y un proxy de Vite. Las dependencias Go/npm y la instalación inicial de Chromium requieren Internet; analizar y editar la configuración no requiere una cuenta AWS. Abrir, analizar y editar no ejecutan Terraform ni contactan ningún emulador. Solo la pestaña Emulador, mientras está visible o hay una operación en curso, consulta el emulador elegido y lee una vez la versión de Terraform. El endpoint de Floci debe ser de loopback o `*.floci.io` (debe resolver a tu equipo); el de AWS Emulator, `https` en loopback. Plan, aplicar, destruir y «Leer estado» ejecutan `terraform init`, que necesita red para descargar providers la primera vez en cada proyecto, «Iniciar Floci» puede descargar la imagen Docker del emulador si falta, e «Iniciar AWS Emulator» construye una vez su imagen local descargando el paquete LTS oficial (~200 MB) de `downloads.aws.com`. Con Azure u Oracle Cloud, «Iniciar Floci» y el primer plan descargan además las imágenes de Docker de los emuladores y de Terraform. Terraform, Docker y la CLI de Floci se ejecutan sin las variables `AWS_*`, `ARM_*`, `AZURE_*`, `OCI_*`, `GOOGLE_*`, `GCLOUD_*` ni `CLOUDSDK_*` del usuario y con `CHECKPOINT_DISABLE=1`. De las variables `TF_*`, en plan, aplicar, destruir y «Leer estado» solo se respetan `TF_CLI_CONFIG_FILE` y `TF_TOKEN_*`, para usar mirrors de providers y registros privados. Se ignoran todas las demás, entre ellas `TF_VAR_*` (las variables se leen de los `tfvars` del proyecto o del panel), `TF_DATA_DIR`, `TF_WORKSPACE`, `TF_LOG` y `TF_PLUGIN_CACHE_DIR` (TerraDock usa su propia caché). `terraform version` y `floci start` no reciben ninguna.

## Estado del roadmap

La planificación original se copió a `docs/roadmap.md` conservando sus casillas. Las funciones incluidas en esta demo deben evaluarse contra los criterios de aceptación completos antes de marcar una etapa como terminada. No se presenta un porcentaje de avance basado en número de pantallas.
