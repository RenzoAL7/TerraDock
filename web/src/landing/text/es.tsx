import type { LandingText } from "./types";

export const es: LandingText = {
  language: "es",
  paths: { demo: "./demo/" },
  other: { language: "en", label: "English", href: "./en/" },
  sections: {
    home: "inicio",
    content: "contenido",
    example: "ejemplo",
    how: "como-funciona",
    architectures: "arquitecturas",
    download: "descargar",
    features: "funciones",
  },
  skip: "Saltar al contenido",
  theme: { light: "Usar tema claro", dark: "Usar tema oscuro" },
  header: {
    brand: "TerraDock, inicio",
    navigation: "Navegación principal",
    download: "Descargar",
    how: "Cómo funciona",
    architectures: "Arquitecturas",
    features: "Funciones",
    documentation: "Documentación",
    source: "Código abierto",
    license: "Licencia MIT",
  },
  hero: {
    title: "Entiende tu código Terraform",
    description:
      "Escribe el código y mira al momento la arquitectura que describe. Para quien empieza con Terraform y la nube.",
    demo: "Probar demo",
    download: "Descargar",
    note: "La demo funciona en tu navegador, sin cuenta ni credenciales.",
    scrollHint: "Desliza la muestra para ver el diagrama",
    works: "Funciona con",
  },
  example: {
    badge: "Ejemplo estático",
    region:
      "Muestra del editor: código a la izquierda y arquitectura a la derecha",
    code: "Fragmento ilustrativo de Terraform: VPC, subnet e instancia EC2",
    architecture: "Arquitectura",
    architectureAlt:
      "Arquitectura de ejemplo: la VPC main contiene la subnet app, que contiene la instancia EC2 api de tipo t3.micro. Son recursos declarados, no un despliegue verificado.",
    caption: "No edita archivos ni representa infraestructura desplegada.",
    open: "Abrir demo interactiva",
  },
  how: {
    title: "Cómo funciona",
    intro:
      "Leer Terraform cuesta cuando no ves lo que crea. TerraDock pone el código y su arquitectura uno al lado del otro.",
    steps: [
      {
        title: "Abre un ejemplo o tu carpeta",
        text: "TerraDock trae proyectos de ejemplo para empezar. También abre cualquier carpeta con archivos .tf.",
      },
      {
        title: "Mira qué describe el código",
        text: "Cada recurso aparece en el diagrama, dentro de su red y unido a los que usa. Haz clic en uno y verás su bloque de código.",
      },
      {
        title: "Cámbialo y observa",
        text: "Edita el código o las propiedades. El diagrama se actualiza mientras escribes, en ambos sentidos.",
      },
    ],
  },
  architectures: {
    title: "Cómo son algunas arquitecturas",
    intro:
      "Una arquitectura son las piezas de un sistema y cómo se conectan. Elige una para ver su dibujo y abre su código en la demo.",
    single: "En una sola nube",
    multi: "Multicloud",
    multiNote:
      "Un mismo sistema repartido entre dos o más nubes. Terraform lo describe todo en el mismo código.",
    region: "Dibujo de la arquitectura",
    scrollHint: "Desliza el dibujo para verlo entero",
    use: "Cuándo se usa",
    mind: "Ten en cuenta",
    open: "Abrir en la demo",
    note: "Los dibujos muestran las piezas principales; la demo, todo el código. TerraDock dibuja AWS y Oracle Cloud con sus iconos oficiales, y los recursos de otras nubes con un icono general.",
    groups: {
      vpc: "Red privada (VPC)",
      vcn: "Red privada (VCN)",
      public: "Subred pública",
      private: "Subred privada",
      publics: "Subredes públicas",
      privates: "Subredes privadas",
    },
    items: {
      "web-app": {
        name: "Aplicación web",
        summary:
          "Los visitantes llegan a un balanceador, que reparte las peticiones entre dos servidores. La base de datos está en una red a la que no se llega desde internet.",
        use: "Webs y tiendas que deben seguir funcionando si falla un servidor.",
        mind: "Los servidores se pagan aunque no haya visitas.",
        nodes: {
          users: "Visitantes",
          balancer: "Balanceador",
          serverA: "Servidor A",
          serverB: "Servidor B",
          database: "Base de datos",
        },
      },
      "serverless-api": {
        name: "API sin servidores",
        summary:
          "Cada petición ejecuta una función, que lee o guarda datos y termina. AWS se ocupa de los servidores.",
        use: "Aplicaciones pequeñas o con un uso irregular.",
        mind: "Pagas por uso, pero la primera petición tras un rato sin actividad puede tardar más.",
        nodes: {
          users: "Aplicación",
          api: "Entrada",
          function: "Función",
          table: "Tabla de datos",
        },
      },
      "oci-network": {
        name: "Red en Oracle Cloud",
        summary:
          "Un servidor dentro de una red privada, con una puerta a internet y un espacio aparte para los archivos. Son las mismas piezas que en AWS, con otros nombres.",
        use: "Un primer servidor web, o conocer otra nube.",
        mind: "Con un solo servidor, si falla, la web deja de responder.",
        nodes: {
          users: "Visitantes",
          gateway: "Puerta de red",
          server: "Servidor web",
          files: "Archivos",
        },
      },
      "multicloud-backup": {
        name: "Copia en otra nube",
        summary:
          "Cada archivo que llega a AWS se copia solo a Oracle Cloud. Si pierdes el acceso a una nube, los archivos siguen en la otra.",
        use: "Copias de seguridad de archivos importantes. Es la forma más sencilla de empezar con dos nubes.",
        mind: "Sacar datos de una nube suele costar dinero por cada gigabyte.",
        nodes: {
          files: "Archivos",
          function: "Función",
          copies: "Copias",
        },
        links: { new: "archivo nuevo", copy: "copia" },
      },
      "multicloud-web": {
        name: "La misma web en dos nubes",
        summary:
          "El DNS lleva a los visitantes a AWS y comprueba si responde. Si deja de hacerlo, los envía a Oracle Cloud.",
        use: "Servicios que deben seguir funcionando aunque falle un proveedor entero.",
        mind: "Pagas y mantienes todo dos veces, y los datos deben estar al día en las dos nubes.",
        nodes: {
          users: "Visitantes",
          dns: "DNS",
          balancerA: "Balanceador",
          serverA: "Servidor",
          balancerB: "Balanceador",
          serverB: "Servidor",
        },
        links: { primary: "normal", secondary: "si AWS falla" },
      },
      "multicloud-database": {
        name: "Aplicación y datos en nubes distintas",
        summary:
          "La aplicación está en AWS y su base de datos en Oracle Cloud. Las dos redes se unen con una VPN: una conexión privada y cifrada.",
        use: "Empresas que ya tienen sus datos en Oracle y quieren su aplicación en AWS.",
        mind: "Cada consulta viaja entre nubes, así que tarda más que dentro de una sola.",
        nodes: {
          app: "Aplicación",
          gatewayA: "VPN en AWS",
          gatewayB: "VPN en Oracle",
          database: "Base de datos",
        },
        links: { vpn: "VPN cifrada" },
      },
    },
  },
  deploy: {
    title: "Practica plan, apply y destroy sin AWS",
    intro:
      "Recorre el ciclo completo de Terraform en un AWS simulado en tu equipo. Sin cuenta, sin tarjeta y sin factura.",
    detail: ({ floci, emulator }) => (
      <>
        Elige {floci}, de código abierto, o {emulator}, el oficial de AWS
        (experimental). TerraDock trabaja sobre una copia privada de tus
        archivos y descarta tus credenciales reales. Necesitas Docker.
      </>
    ),
    log: "Salida de ejemplo: un plan con 15 recursos para crear y su apply completado",
    caption: "Salida de ejemplo de la pestaña Emulador.",
  },
  download: {
    title: "Descarga un solo archivo",
    intro:
      "TerraDock corre en tu equipo y se abre en tu navegador. No hay que instalar nada más.",
    current: "Tu sistema",
    link: (system) => `Descargar para ${system}`,
    platforms: {
      mac: {
        details: ["M1, M2, M3, M4…", "Mac anteriores a 2021"],
        hint: "¿Cuál tienes? Menú Apple → Acerca de esta Mac: «Chip Apple M…» es Apple Silicon.",
      },
      windows: {
        details: ["Casi todos los equipos", "Snapdragon, Surface Pro X"],
        hint: "Si no sabes cuál, elige x64.",
      },
      linux: {
        details: ["amd64 / x86_64", "aarch64, Raspberry Pi 4/5"],
        hint: "Compruébalo con uname -m: x86_64 es x64; aarch64 es ARM64.",
      },
    },
    afterTitle: "Después de descargar",
    after: [
      <>
        <strong>Descomprime el archivo.</strong> Dentro está el programa{" "}
        <code>terradock</code> (<code>terradock.exe</code> en Windows).
      </>,
      <>
        <strong>Ábrelo desde la carpeta de tus proyectos.</strong> En una
        terminal, entra en la carpeta con tus archivos <code>.tf</code> y
        ejecuta <code>/ruta/a/terradock</code>. Solo podrá abrir esa carpeta y
        lo que contiene.
      </>,
      <>
        <strong>Usa el navegador.</strong> Se abre solo en{" "}
        <code>http://127.0.0.1:7331</code>. Pulsa «Abrir carpeta», elige un
        proyecto y edita en el código o en el diagrama. Para cerrarlo, pulsa{" "}
        <code>Ctrl+C</code> en la terminal.
      </>,
    ],
    firstRun: (
      <>
        <strong>Primera vez:</strong> macOS puede decir que no se verifica al
        desarrollador; ejecuta{" "}
        <code>xattr -d com.apple.quarantine terradock</code>. En Windows, si
        aparece SmartScreen, pulsa «Más información» → «Ejecutar de todas
        formas».
      </>
    ),
    needsTitle: "¿Qué necesitas?",
    needs: {
      demo: {
        what: "Probarlo sin instalar nada",
        need: "Solo tu navegador.",
        link: "Abrir la demo",
      },
      edit: {
        what: "Ver y editar tu Terraform",
        need: "Solo el archivo de TerraDock. No pide cuenta ni credenciales.",
      },
      deploy: {
        what: "Desplegar en un AWS simulado (opcional)",
        need: "Además: Docker y Terraform u OpenTofu, más la CLI de Floci (o Docker solo, para el AWS Emulator experimental).",
        link: "Instalar Floci",
      },
    },
    all: "Todas las versiones y sumas de verificación",
  },
  features: {
    title: "Qué hace hoy y qué falta",
    currentTitle: "Disponible en la app local",
    current: [
      {
        title: "Código y diagrama conectados",
        text: "Recursos, variables y outputs de tu proyecto, con las referencias que los unen.",
      },
      {
        title: "Sincronización en tiempo real",
        text: "Lo que escribes en el código, en el inspector o en otro editor llega al diagrama al momento.",
      },
      {
        title: "Crear recursos desde el diagrama",
        text: "Elige un tipo de AWS u Oracle Cloud y TerraDock escribe el bloque con sus atributos obligatorios.",
      },
      {
        title: "Errores y guardado",
        text: "Avisos de sintaxis, guardado automático solo de HCL válido y borradores que se recuperan si cierras la pestaña.",
      },
      {
        title: "Despliegue local con Floci o AWS Emulator",
        text: "Plan, apply y destroy contra un AWS simulado en tu equipo, sin tocar tu cuenta real.",
      },
      {
        title: "Todo en tu equipo",
        text: "Sin cuentas ni servicio alojado. Tus archivos no salen de tu máquina.",
      },
    ],
    limits: "Consultar alcance y límites",
    plannedTitle: "En el roadmap",
    planned: [
      {
        title: "Módulos locales",
        text: "Entrar en los módulos de tu proyecto y ver sus recursos.",
      },
      {
        title: "Importar planes",
        text: "Abrir el plan de un proyecto real y revisar sus cambios en el diagrama.",
      },
      {
        title: "Gestión de archivos",
        text: "Crear, renombrar y eliminar archivos .tf desde la interfaz.",
      },
    ],
    plannedNote:
      "Funciones previstas para la app local; todavía no están disponibles.",
    roadmap: "Ver roadmap",
  },
  closing: {
    title: "Empieza con un ejemplo",
    text: "Gratis y de código abierto, con licencia MIT.",
    demo: "Abrir la demo",
    source: "Ver en GitHub",
  },
  footer: {
    visits: "Contamos las visitas con Cloudflare, sin cookies.",
    links: "Enlaces del proyecto",
    awsIcons: "Iconos de AWS",
    ociIcons: "Iconos de OCI",
    systemLogos: "Logos de sistemas",
    fonts: "Licencias de fuentes",
  },
};
