import type { LandingText } from "./types";

export const es: LandingText = {
  language: "es",
  paths: { demo: "./demo/" },
  other: { language: "en", label: "English", href: "./en/" },
  sections: {
    home: "inicio",
    content: "contenido",
    features: "funciones",
    architectures: "arquitecturas",
    download: "descargar",
  },
  skip: "Saltar al contenido",
  theme: { light: "Usar tema claro", dark: "Usar tema oscuro" },
  header: {
    brand: "TerraDock, inicio",
    navigation: "Navegación principal",
    features: "Funciones",
    architectures: "Arquitecturas",
    download: "Descargar",
    documentation: "Documentación",
  },
  hero: {
    title: "Tu Terraform ya es un diagrama",
    description:
      "TerraDock lo dibuja mientras escribes. Y si cambias algo en el diagrama, reescribe el código.",
    demo: "Abrir la demo",
    download: "Descargar",
    note: "Gratis y de código abierto.",
  },
  curtain: {
    region: "Un proyecto como código y como diagrama",
    clouds: "Nube del ejemplo",
    code: "Código",
    diagram: "Diagrama",
    handle: "Pasar del código al diagrama",
    position: (code) => `${code} % código, ${100 - code} % diagrama`,
  },
  features: {
    title: "Qué puedes hacer",
    edit: {
      title: "Cambia una propiedad y se reescribe el código",
      text: "También al revés: lo que tecleas, aquí o en otro editor, llega al momento al diagrama.",
      sample:
        "Ejemplo: elige otro instance_type en las propiedades y cambia esa línea del código",
    },
    suggest: {
      title: "Sugerencias al escribir",
      text: "Recursos, atributos y valores. Los tamaños de instancia, con su CPU y su memoria.",
      sample: "Ejemplo: al escribir t3. aparecen los tamaños de esa familia",
    },
    explain: {
      title: "Cada bloque, en palabras sencillas",
      text: "Qué es, para qué sirve cada propiedad y cuáles puedes editar.",
      sample:
        "Una parte de la red (VPC) con sus propias direcciones. Cada subred está en una sola zona de AWS; repartir los recursos entre varias los protege si una falla.",
    },
    emulator: {
      title: "Plan, apply y destroy sin cuenta en la nube",
      text: ({ floci, emulator }) => (
        <>
          Practica contra AWS, Azure, Google Cloud y Oracle Cloud simulados en
          tu equipo con {floci}, o contra AWS con {emulator} (experimental).
          Necesitas Docker. Salvo con AWS, Terraform se ejecuta sin salida a
          internet.
        </>
      ),
      sample:
        "Ejemplo: un plan con 15 recursos para crear y su apply completado",
    },
    practices: {
      title: "Doce comprobaciones para tu código de AWS",
      text: "Seguridad, fiabilidad y orden. Cada aviso trae el motivo y cómo arreglarlo.",
      todo: "Para mejorar",
      done: "Ya lo cumples",
      todos: [
        { text: "Cierra SSH a internet", area: "Seguridad" },
        { text: "Reparte las subredes en dos zonas", area: "Fiabilidad" },
      ],
      dones: [
        "La base de datos está cifrada",
        "Ningún bucket se abre al público",
      ],
    },
    create: {
      title: "Crea recursos de cuatro nubes",
      text: "Elige un tipo y TerraDock escribe el bloque con lo obligatorio.",
    },
  },
  architectures: {
    title: "Ocho arquitecturas para empezar",
    intro: "Elige una, mira cómo se conectan sus piezas y abre su código.",
    lesson: {
      question: "¿Nunca has escrito Terraform?",
      link: "Escribe tu primera red en cinco pasos",
    },
    single: "Una nube",
    multi: "Dos nubes",
    region: "Dibujo de la arquitectura",
    scrollHint: "Desliza el dibujo para verlo entero",
    use: "Cuándo se usa",
    mind: "Ten en cuenta",
    open: "Abrir en la demo",
    note: "El dibujo muestra las piezas principales; la demo, el código completo.",
    groups: {
      vpc: "Red privada (VPC)",
      vnet: "Red privada (VNet)",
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
      "azure-web": {
        name: "Web en Azure",
        summary:
          "Los visitantes entran por una dirección pública al servidor web, que solo acepta HTTPS. La base de datos está en otra subred, sin acceso desde internet.",
        use: "Una web pequeña que guarda datos propios.",
        mind: "Con un solo servidor, si falla, la web deja de responder.",
        nodes: {
          users: "Visitantes",
          address: "Dirección IP",
          server: "Servidor web",
          database: "Base de datos",
        },
      },
      "google-api": {
        name: "API en Google Cloud",
        summary:
          "La API es un contenedor que Google arranca cuando llegan peticiones. Los datos van a PostgreSQL, las imágenes a un bucket y la contraseña a un sitio seguro, fuera del código.",
        use: "Llevar a la nube una aplicación que ya tienes en un contenedor.",
        mind: "La API puede bajar a cero, pero la base de datos se paga siempre.",
        nodes: {
          users: "Aplicación",
          api: "API",
          database: "Base de datos",
          images: "Imágenes",
          secret: "Contraseña",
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
  download: {
    title: "Descarga TerraDock",
    intro:
      "Es un solo archivo, sin instalador. Se abre en tu navegador y tu código no sale de tu equipo.",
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
      <>Descomprime el archivo.</>,
      <>
        En una terminal, entra en la carpeta de tus proyectos y ejecuta{" "}
        <code>terradock</code>. Solo podrá abrir lo que haya en ella.
      </>,
      <>Se abre el navegador: pulsa «Abrir carpeta» y elige un proyecto.</>,
    ],
    firstRun: (
      <>
        <strong>Si tu sistema lo bloquea.</strong> En macOS, ejecuta{" "}
        <code>xattr -d com.apple.quarantine terradock</code>. En Windows, pulsa
        «Más información» y «Ejecutar de todas formas».
      </>
    ),
    sample: "Ejemplo: cómo se abre TerraDock desde la terminal",
    all: "Todas las versiones y sumas de verificación",
  },
  footer: {
    visits: "Contamos las visitas con Cloudflare, sin cookies.",
    project: "Proyecto",
    limits: "Límites actuales",
    roadmap: "Próximas funciones",
    licenses: "Licencias",
    awsIcons: "Iconos de AWS",
    azureIcons: "Iconos de Azure",
    googleIcons: "Iconos de Google Cloud",
    ociIcons: "Iconos de OCI",
    systemLogos: "Logos de sistemas",
    fonts: "Fuentes",
  },
};
