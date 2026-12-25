import type { LandingText } from "./types";

export const en: LandingText = {
  language: "en",
  paths: { demo: "../demo/" },
  other: { language: "es", label: "Español", href: "../" },
  sections: {
    home: "home",
    content: "content",
    example: "example",
    how: "how-it-works",
    architectures: "architectures",
    download: "download",
    features: "features",
  },
  skip: "Skip to content",
  theme: { light: "Use light theme", dark: "Use dark theme" },
  header: {
    brand: "TerraDock, home",
    navigation: "Main navigation",
    download: "Download",
    how: "How it works",
    architectures: "Architectures",
    features: "Features",
    documentation: "Documentation",
    source: "Open source",
    license: "MIT License",
  },
  hero: {
    title: "Understand your Terraform code",
    description:
      "Write the code and see the architecture it describes right away. For people starting out with Terraform and the cloud.",
    demo: "Try the demo",
    download: "Download",
    note: "The demo runs in your browser, with no account or credentials. The demo, the app and the documentation are in Spanish for now.",
    scrollHint: "Swipe the sample to see the diagram",
    works: "Works with",
  },
  example: {
    badge: "Static example",
    region: "Editor sample: code on the left and architecture on the right",
    code: "Illustrative Terraform snippet: VPC, subnet and EC2 instance",
    architecture: "Architecture",
    architectureAlt:
      "Example architecture: the VPC main contains the subnet app, which contains the EC2 instance api of type t3.micro. These are declared resources, not a verified deployment.",
    caption: "It does not edit files or represent deployed infrastructure.",
    open: "Open the interactive demo",
  },
  how: {
    title: "How it works",
    intro:
      "Terraform is hard to read when you can’t see what it creates. TerraDock puts the code and its architecture side by side.",
    steps: [
      {
        title: "Open an example or your folder",
        text: "TerraDock comes with example projects to get you started. It also opens any folder with .tf files.",
      },
      {
        title: "See what the code describes",
        text: "Each resource appears in the diagram, inside its network and linked to the ones it uses. Click one to see its block of code.",
      },
      {
        title: "Change it and watch",
        text: "Edit the code or the properties. The diagram updates as you type, in both directions.",
      },
    ],
  },
  architectures: {
    title: "What some architectures look like",
    intro:
      "An architecture is the pieces of a system and how they connect. Pick one to see it drawn, then open its code in the demo.",
    single: "In a single cloud",
    multi: "Multicloud",
    multiNote:
      "One system spread across two or more clouds. Terraform describes all of it in the same code.",
    region: "Architecture drawing",
    scrollHint: "Swipe the drawing to see all of it",
    use: "When to use it",
    mind: "Keep in mind",
    open: "Open in the demo",
    note: "The drawings show the main pieces; the demo has all the code. TerraDock draws AWS and Oracle Cloud with their official icons, and resources from other clouds with a general one.",
    groups: {
      vpc: "Private network (VPC)",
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
  deploy: {
    title: "Practice plan, apply and destroy without AWS",
    intro:
      "Go through the whole Terraform cycle on a simulated AWS on your computer. No account, no card and no bill.",
    detail: ({ floci, emulator }) => (
      <>
        Choose {floci}, which is open source, or {emulator}, the official one
        from AWS (experimental). TerraDock works on a private copy of your files
        and discards your real credentials. You need Docker.
      </>
    ),
    log: "Example output: a plan with 15 resources to create and its completed apply",
    caption: "Example output from the Emulator tab.",
  },
  download: {
    title: "Download a single file",
    intro:
      "TerraDock runs on your computer and opens in your browser. There is nothing else to install.",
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
      <>
        <strong>Unpack the file.</strong> Inside is the program{" "}
        <code>terradock</code> (<code>terradock.exe</code> on Windows).
      </>,
      <>
        <strong>Open it from your projects folder.</strong> In a terminal, go to
        the folder with your <code>.tf</code> files and run{" "}
        <code>/path/to/terradock</code>. It can only open that folder and what
        is inside it.
      </>,
      <>
        <strong>Use the browser.</strong> It opens by itself at{" "}
        <code>http://127.0.0.1:7331</code>. Click “Abrir carpeta” (open folder),
        choose a project and edit in the code or in the diagram. To close it,
        press <code>Ctrl+C</code> in the terminal.
      </>,
    ],
    firstRun: (
      <>
        <strong>First time:</strong> macOS may say the developer cannot be
        verified; run <code>xattr -d com.apple.quarantine terradock</code>. On
        Windows, if SmartScreen appears, click “More info” → “Run anyway”.
      </>
    ),
    needsTitle: "What do you need?",
    needs: {
      demo: {
        what: "Try it without installing anything",
        need: "Just your browser.",
        link: "Open the demo",
      },
      edit: {
        what: "View and edit your Terraform",
        need: "Just the TerraDock file. It asks for no account or credentials.",
      },
      deploy: {
        what: "Deploy to a simulated AWS (optional)",
        need: "Also: Docker and Terraform or OpenTofu, plus the Floci CLI (or Docker alone, for the experimental AWS Emulator).",
        link: "Install Floci",
      },
    },
    all: "All versions and checksums",
  },
  features: {
    title: "What it does today and what is missing",
    currentTitle: "Available in the local app",
    current: [
      {
        title: "Code and diagram connected",
        text: "The resources, variables and outputs of your project, with the references that join them.",
      },
      {
        title: "Real-time sync",
        text: "What you write in the code, in the inspector or in another editor reaches the diagram right away.",
      },
      {
        title: "Create resources from the diagram",
        text: "Choose an AWS or Oracle Cloud type and TerraDock writes the block with its required attributes.",
      },
      {
        title: "Errors and saving",
        text: "Syntax warnings, automatic saving of valid HCL only, and drafts you can recover if you close the tab.",
      },
      {
        title: "Local deployment with Floci or AWS Emulator",
        text: "Plan, apply and destroy against a simulated AWS on your computer, without touching your real account.",
      },
      {
        title: "Everything on your computer",
        text: "No accounts or hosted service. Your files never leave your machine.",
      },
    ],
    limits: "See scope and limits",
    plannedTitle: "On the roadmap",
    planned: [
      {
        title: "Local modules",
        text: "Go into the modules of your project and see their resources.",
      },
      {
        title: "Import plans",
        text: "Open the plan of a real project and review its changes in the diagram.",
      },
      {
        title: "File management",
        text: "Create, rename and delete .tf files from the interface.",
      },
    ],
    plannedNote: "Features planned for the local app; not available yet.",
    roadmap: "See the roadmap",
  },
  closing: {
    title: "Start with an example",
    text: "Free and open source, under the MIT License.",
    demo: "Open the demo",
    source: "View on GitHub",
  },
  footer: {
    visits: "We count visits with Cloudflare, without cookies.",
    links: "Project links",
    awsIcons: "AWS icons",
    ociIcons: "OCI icons",
    systemLogos: "System logos",
    fonts: "Font licenses",
  },
};
