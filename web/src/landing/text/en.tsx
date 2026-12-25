import type { LandingText } from "./types";

export const en: LandingText = {
  language: "en",
  paths: { demo: "../demo/" },
  other: { language: "es", label: "Español", href: "../" },
  sections: {
    home: "home",
    content: "content",
    features: "features",
    architectures: "architectures",
    download: "download",
  },
  skip: "Skip to content",
  theme: { light: "Use light theme", dark: "Use dark theme" },
  header: {
    brand: "TerraDock, home",
    navigation: "Main navigation",
    features: "Features",
    architectures: "Architectures",
    download: "Download",
    documentation: "Documentation",
  },
  hero: {
    title: "Your Terraform is already a diagram",
    description:
      "TerraDock draws it as you type. And when you change something in the diagram, it rewrites the code.",
    demo: "Open the demo",
    download: "Download",
    note: "Free and open source. The app, the demo and the docs are in Spanish for now.",
  },
  curtain: {
    region: "A project as code and as a diagram",
    clouds: "Cloud of the example",
    code: "Code",
    diagram: "Diagram",
    handle: "Go from code to diagram",
    position: (code) => `${code}% code, ${100 - code}% diagram`,
  },
  features: {
    title: "What you can do",
    edit: {
      title: "Change a property and the code is rewritten",
      text: "The other way round too: what you type, here or in another editor, reaches the diagram right away.",
      sample:
        "Example: choose another instance_type in the properties and that line of the code changes",
    },
    suggest: {
      title: "Suggestions as you type",
      text: "Resources, arguments and values. Instance sizes come with their CPU and memory.",
      sample: "Example: typing t3. lists the sizes of that family",
    },
    explain: {
      title: "Every block, in plain words",
      text: "What it is, what each property is for and which ones you can edit.",
      sample:
        "A part of the network (VPC) with its own addresses. Each subnet is in a single AWS zone; spreading resources across several protects them if one fails.",
    },
    emulator: {
      title: "Plan, apply and destroy without a cloud account",
      text: ({ floci, emulator }) => (
        <>
          Practice against AWS, Azure, Google Cloud and Oracle Cloud simulated
          on your computer with {floci}, or against AWS with {emulator}{" "}
          (experimental). You need Docker. Except with AWS, Terraform runs
          without internet access.
        </>
      ),
      sample:
        "Example: a plan with 15 resources to create and its completed apply",
    },
    practices: {
      title: "Twelve checks for your AWS code",
      text: "Security, reliability and order. Each warning says why it matters and how to fix it.",
      todo: "To improve",
      done: "Already right",
      todos: [
        { text: "Close SSH to the internet", area: "Security" },
        { text: "Spread the subnets over two zones", area: "Reliability" },
      ],
      dones: ["The database is encrypted", "No bucket is open to the public"],
    },
    create: {
      title: "Create resources in four clouds",
      text: "Pick a type and TerraDock writes the block with what it requires.",
    },
  },
  architectures: {
    title: "Eight architectures to start with",
    intro: "Pick one, see how its pieces connect and open its code.",
    lesson: {
      question: "Never written Terraform?",
      link: "Write your first network in five steps (in Spanish)",
    },
    single: "One cloud",
    multi: "Two clouds",
    region: "Architecture drawing",
    scrollHint: "Swipe the drawing to see all of it",
    use: "When to use it",
    mind: "Keep in mind",
    open: "Open in the demo",
    note: "The drawing shows the main pieces; the demo, the complete code.",
    groups: {
      vpc: "Private network (VPC)",
      vnet: "Private network (VNet)",
      vcn: "Private network (VCN)",
      public: "Public subnet",
      private: "Private subnet",
      publics: "Public subnets",
      privates: "Private subnets",
    },
    items: {
      "web-app": {
        name: "Web application",
        summary:
          "Visitors reach a load balancer, which spreads the requests across two servers. The database sits in a network that can’t be reached from the internet.",
        use: "Websites and shops that must keep working if a server fails.",
        mind: "You pay for the servers even when nobody visits.",
        nodes: {
          users: "Visitors",
          balancer: "Load balancer",
          serverA: "Server A",
          serverB: "Server B",
          database: "Database",
        },
      },
      "serverless-api": {
        name: "Serverless API",
        summary:
          "Each request runs a function that reads or saves data and then ends. AWS takes care of the servers.",
        use: "Small applications, or ones with irregular use.",
        mind: "You pay per use, but the first request after a quiet period can take longer.",
        nodes: {
          users: "Application",
          api: "Entry point",
          function: "Function",
          table: "Data table",
        },
      },
      "azure-web": {
        name: "Website on Azure",
        summary:
          "Visitors come in through a public address to the web server, which only accepts HTTPS. The database is in another subnet, out of reach from the internet.",
        use: "A small website that keeps its own data.",
        mind: "With a single server, if it fails, the website stops responding.",
        nodes: {
          users: "Visitors",
          address: "IP address",
          server: "Web server",
          database: "Database",
        },
      },
      "google-api": {
        name: "API on Google Cloud",
        summary:
          "The API is a container that Google starts when requests come in. Data goes to PostgreSQL, images to a bucket and the password to a safe place, out of the code.",
        use: "Taking to the cloud an application you already have in a container.",
        mind: "The API can go down to zero, but you always pay for the database.",
        nodes: {
          users: "Application",
          api: "API",
          database: "Database",
          images: "Images",
          secret: "Password",
        },
      },
      "oci-network": {
        name: "Oracle Cloud network",
        summary:
          "A server inside a private network, with a door to the internet and separate storage for files. These are the same pieces as in AWS, under other names.",
        use: "A first web server, or getting to know another cloud.",
        mind: "With a single server, if it fails, the website stops responding.",
        nodes: {
          users: "Visitors",
          gateway: "Network door",
          server: "Web server",
          files: "Files",
        },
      },
      "multicloud-backup": {
        name: "Backup in another cloud",
        summary:
          "Every file that reaches AWS is copied to Oracle Cloud automatically. If you lose access to one cloud, the files are still in the other.",
        use: "Backups of important files. It is the simplest way to start with two clouds.",
        mind: "Moving data out of a cloud usually costs money for every gigabyte.",
        nodes: {
          files: "Files",
          function: "Function",
          copies: "Copies",
        },
        links: { new: "new file", copy: "copy" },
      },
      "multicloud-web": {
        name: "The same website in two clouds",
        summary:
          "DNS sends visitors to AWS and checks that it responds. If it stops responding, it sends them to Oracle Cloud.",
        use: "Services that must keep working even if a whole provider fails.",
        mind: "You pay for and maintain everything twice, and the data must be up to date in both clouds.",
        nodes: {
          users: "Visitors",
          dns: "DNS",
          balancerA: "Load balancer",
          serverA: "Server",
          balancerB: "Load balancer",
          serverB: "Server",
        },
        links: { primary: "normally", secondary: "if AWS fails" },
      },
      "multicloud-database": {
        name: "Application and data in different clouds",
        summary:
          "The application is in AWS and its database in Oracle Cloud. A VPN joins the two networks: a private, encrypted connection.",
        use: "Companies that already keep their data in Oracle and want their application in AWS.",
        mind: "Every query travels between clouds, so it takes longer than inside a single one.",
        nodes: {
          app: "Application",
          gatewayA: "VPN in AWS",
          gatewayB: "VPN in Oracle",
          database: "Database",
        },
        links: { vpn: "encrypted VPN" },
      },
    },
  },
  download: {
    title: "Download TerraDock",
    intro:
      "It is a single file, with no installer. It opens in your browser and your code never leaves your computer.",
    current: "Your system",
    link: (system) => `Download for ${system}`,
    platforms: {
      mac: {
        details: ["M1, M2, M3, M4…", "Macs from before 2021"],
        hint: "Which one do you have? Apple menu → About This Mac: “Chip Apple M…” is Apple Silicon.",
      },
      windows: {
        details: ["Almost every computer", "Snapdragon, Surface Pro X"],
        hint: "If you are not sure, choose x64.",
      },
      linux: {
        details: ["amd64 / x86_64", "aarch64, Raspberry Pi 4/5"],
        hint: "Check it with uname -m: x86_64 is x64; aarch64 is ARM64.",
      },
    },
    afterTitle: "After downloading",
    after: [
      <>Unpack the file.</>,
      <>
        In a terminal, go to your projects folder and run <code>terradock</code>
        . It can only open what is inside that folder.
      </>,
      <>
        The browser opens: click “Abrir carpeta” (open folder) and choose a
        project.
      </>,
    ],
    firstRun: (
      <>
        <strong>If your system blocks it.</strong> On macOS, run{" "}
        <code>xattr -d com.apple.quarantine terradock</code>. On Windows, click
        “More info” and “Run anyway”.
      </>
    ),
    sample: "Example: how to open TerraDock from the terminal",
    all: "All versions and checksums",
  },
  footer: {
    visits: "We count visits with Cloudflare, without cookies.",
    project: "Project",
    limits: "Current limits",
    roadmap: "Coming next",
    licenses: "Licenses",
    awsIcons: "AWS icons",
    azureIcons: "Azure icons",
    googleIcons: "Google Cloud icons",
    ociIcons: "OCI icons",
    systemLogos: "System logos",
    fonts: "Fonts",
  },
};
