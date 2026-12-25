# TerraDock

**Tu infraestructura, conectada con su código.**

🌐 **[terradock.renzoaguilar.dev](https://terradock.renzoaguilar.dev)**

TerraDock es un editor visual de Terraform que corre en tu equipo. Abres una carpeta con archivos `.tf` y ves sus recursos como un diagrama. Lo que cambias en el código aparece en el diagrama al instante, y lo que cambias en el diagrama se escribe en el código.

![TerraDock con el código Terraform a la izquierda y el diagrama de arquitectura a la derecha](docs/screenshots/workspace.png)

> Proyecto en desarrollo. Revisa el [alcance y los límites](docs/limitations.md) antes de usarlo con un proyecto real.

## Empezar

### Opción 1: probarlo en el navegador

Abre la [demo interactiva](https://terradock.renzoaguilar.dev/demo/). Sin instalar nada ni crear una cuenta. Si nunca has escrito Terraform, empieza por la lección [Tu primera red](https://terradock.renzoaguilar.dev/demo/#primera-red).

### Opción 2: descargarlo para usar tus archivos

**En macOS, con [Homebrew](https://brew.sh/es/)** es un solo comando:

```sh
brew install RenzoAL7/tap/terradock
```

Después, ejecuta `terradock` desde la carpeta de tus archivos `.tf`. Para actualizarlo, `brew upgrade RenzoAL7/tap/terradock`.

**En cualquier sistema**, descarga un único archivo, sin instalador ni dependencias:

| Sistema | Procesador                        | Descarga                                                                                                                      |
| ------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| macOS   | Apple Silicon (M1, M2, M3, M4…)   | [terradock_darwin_arm64.tar.gz](https://github.com/RenzoAL7/TerraDock/releases/latest/download/terradock_darwin_arm64.tar.gz) |
| macOS   | Intel                             | [terradock_darwin_amd64.tar.gz](https://github.com/RenzoAL7/TerraDock/releases/latest/download/terradock_darwin_amd64.tar.gz) |
| Windows | x64 (casi todos los equipos)      | [terradock_windows_amd64.zip](https://github.com/RenzoAL7/TerraDock/releases/latest/download/terradock_windows_amd64.zip)     |
| Windows | ARM (Snapdragon, Surface Pro X)   | [terradock_windows_arm64.zip](https://github.com/RenzoAL7/TerraDock/releases/latest/download/terradock_windows_arm64.zip)     |
| Linux   | x64 (`uname -m` dice `x86_64`)    | [terradock_linux_amd64.tar.gz](https://github.com/RenzoAL7/TerraDock/releases/latest/download/terradock_linux_amd64.tar.gz)   |
| Linux   | ARM64 (`uname -m` dice `aarch64`) | [terradock_linux_arm64.tar.gz](https://github.com/RenzoAL7/TerraDock/releases/latest/download/terradock_linux_arm64.tar.gz)   |

Versiones anteriores y sumas de verificación: [Releases](https://github.com/RenzoAL7/TerraDock/releases).

Descomprímelo y ejecútalo desde la carpeta de tus archivos `.tf`. Se abre en [http://127.0.0.1:7331](http://127.0.0.1:7331); para cerrarlo, `Ctrl+C`. En macOS o Linux:

```sh
cd ~/mis-proyectos-terraform
curl -L https://github.com/RenzoAL7/TerraDock/releases/latest/download/terradock_darwin_arm64.tar.gz | tar -xz
./terradock
```

Cambia `darwin_arm64` por tu sistema. La primera vez, macOS puede bloquearlo por no estar firmado (`xattr -d com.apple.quarantine terradock`, no hace falta si usaste `curl`), y Windows puede mostrar SmartScreen (**Más información** → **Ejecutar de todas formas**).

Opciones, desde la carpeta donde lo descomprimiste (con Homebrew escribe `terradock`; en Windows, `.\terradock.exe`):

```sh
./terradock ./infra              # Abrir ese proyecto al arrancar
./terradock --root ~/proyectos   # Carpeta que TerraDock puede abrir
./terradock --port 8080          # Otro puerto (por defecto, 7331)
./terradock --open=false         # No abrir el navegador
```

TerraDock solo puede abrir la carpeta elegida y escucha solo en `127.0.0.1`. Tus archivos no salen de tu equipo.

## Qué puedes hacer

- **Ver tu arquitectura.** Cada recurso es un nodo dentro de su VPC o subred, y sus referencias son las conexiones. Variables, locals, outputs y proveedores también aparecen.
- **Entender lo que ves.** Al elegir un recurso, el inspector dice en una o dos frases qué es y para qué sirve. **Saber más** explica sus propiedades, por qué está conectado con otros y enlaza la documentación oficial.
- **Editar en ambos sentidos, en tiempo real.** El código, el inspector y cualquier otro editor (VS Code, vim…) actualizan el diagrama al instante, también con cientos de recursos ([mediciones](docs/performance.md)).
- **Escribir con ayuda.** El editor sugiere mientras escribes, como VS Code: al poner `t3.` se despliegan sus tamaños con CPU y memoria, y también tipos de recurso, atributos y referencias a lo que ya declaraste. `Ctrl+Espacio` abre la lista.
- **AWS, Azure, Google Cloud y Oracle Cloud (OCI)** con los iconos oficiales de cada servicio.
- **Crear recursos desde el diagrama** con los tipos más comunes de las cuatro nubes y sus atributos obligatorios.
- **Un diagrama que no se descoloca.** Se ordena por capas al abrir; mientras editas, nada cambia de sitio. **Ordenar** lo reordena cuando quieras. Las líneas rodean los recursos, y puedes arrastrarlas a otro sitio.
- **Deshacer y rehacer** lo que haces en el diagrama: mover, ordenar, crear un recurso o cambiar una propiedad (`⌘Z` y `⇧⌘Z`, o `Ctrl+Z` y `Ctrl+Y`).
- **Encontrar todo desde el teclado.** `⌘K` (`Ctrl+K` en Windows y Linux) busca recursos, archivos y acciones; `1`–`5` cambian de vista, `N` crea un recurso y `?` abre la ayuda.
- **Código y diagrama lado a lado.** Haz clic en un recurso y su bloque se marca en el código. Puedes ajustar el reparto e intercambiar los lados.
- **Tema claro u oscuro** y acceso directo a tus proyectos recientes.
- **Exportar** el diagrama completo como SVG o PNG.
- **Guardar sin pensar.** El autoguardado solo escribe HCL válido, detecta cambios hechos por otros programas y conserva tus borradores al cerrar la pestaña.
- **Aprender buenas prácticas.** **Análisis** dice cuáles cumple tu código y cómo lograr las demás, con ejemplos y la [fuente oficial](docs/good-practices.md).
- **Ver errores** de sintaxis en el editor, mientras el diagrama mantiene la última versión válida.

El diagrama muestra la **configuración declarada**, no lo que existe en tu cuenta de AWS ni un plan.

## Desplegar en un emulador local (opcional)

La pestaña **Emulador** ejecuta `terraform plan`, `apply` y `destroy` contra AWS, Azure, Google Cloud y Oracle Cloud simulados en tu equipo, sin tocar una cuenta real. Un mismo proyecto puede usar varias nubes.

| Emulador                                                           | Nube               | Necesitas                                      |
| ------------------------------------------------------------------ | ------------------ | ---------------------------------------------- |
| [Floci](https://floci.io) (por defecto)                            | AWS                | Docker, la CLI de Floci y Terraform u OpenTofu |
| [Floci](https://floci.io)                                          | Azure, Google Cloud y Oracle Cloud | Docker                                         |
| [AWS Emulator](https://github.com/aws/aws-emulator) (experimental) | AWS                | Docker y Terraform u OpenTofu                  |

- El plan marca cada nodo: `+ crear`, `~ actualizar`, `± reemplazar` o `− eliminar`. «Aplicar» ejecuta exactamente el plan revisado.
- Con Azure, Google Cloud u Oracle Cloud, Terraform se ejecuta en un contenedor **sin salida a internet**: no puede llegar a tu cuenta.
- Terraform trabaja sobre una **copia privada** de tus archivos, sin tus credenciales reales. Tu carpeta no se modifica.
- Editar y ver el diagrama nunca ejecutan Terraform ni contactan el emulador.

Detalles de red, variables y límites de cada emulador en [compatibilidad y límites](docs/limitations.md#emuladores-locales).

## Para desarrolladores

Necesitas Go 1.26 o superior, Node.js 24 o superior, npm y Make.

```sh
git clone https://github.com/RenzoAL7/TerraDock.git && cd TerraDock
make install   # Dependencias Go y frontend
make build     # Frontend en web/dist y programa en bin/terradock
make run       # http://127.0.0.1:7331
make dev-api   # y en otra terminal: make dev-web (recarga en caliente)
make check     # Formato, análisis estático y tipos
make test      # Pruebas Go y frontend
make e2e       # Flujos de navegador (antes, una vez: make e2e-install)
```

Para publicar una versión, crea y sube una etiqueta `vX.Y.Z`: el workflow **Binarios** compila los 6 archivos y crea el release. Homebrew se actualiza a mano por ahora y winget está pendiente ([cómo hacerlo](docs/package-managers.md)). La [portada](https://terradock.renzoaguilar.dev) y la demo se construyen con `make public-build` y se despliegan desde `main` ([despliegue público](docs/public-deployment.md)).

Más: [arquitectura](docs/architecture.md) · [desarrollo y pruebas](docs/development.md) · [límites](docs/limitations.md) · [rendimiento](docs/performance.md) · [roadmap](docs/roadmap.md) · [cómo contribuir](CONTRIBUTING.md)

## Licencia

[MIT](LICENSE), salvo los iconos y logos de terceros, que son de sus dueños:

- **AWS:** los [AWS Architecture Icons](https://aws.amazon.com/architecture/icons/) oficiales, sin modificar ([origen y condiciones](web/src/assets/aws/aws-icons-license.txt)).
- **Azure:** los [iconos de arquitectura](https://learn.microsoft.com/es-es/azure/architecture/icons/) oficiales, sin modificar ([origen y condiciones](web/src/assets/azure/azure-icons-license.txt)).
- **Google Cloud:** los [iconos](https://cloud.google.com/icons) oficiales, sin modificar ([origen y condiciones](web/src/assets/google/google-cloud-icons-license.txt)).
- **OCI:** los iconos oficiales del [kit de diagramas de Oracle](https://docs.oracle.com/en-us/iaas/Content/General/Reference/graphicsfordiagrams.htm), convertidos a SVG sin cambiar formas ni colores; el tema oscuro los muestra con la luz invertida ([origen y condiciones](web/src/assets/oci/oci-icons-license.txt)).
- **Sistemas operativos:** los logos de la página de descarga ([origen y condiciones](web/src/assets/os/os-logos-license.txt)).

TerraDock es un proyecto independiente, sin afiliación con Amazon Web Services, Microsoft, Google, Oracle ni HashiCorp.
