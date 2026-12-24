import type { Practice } from "../../lib/types";

export interface PracticeText {
  area: "Seguridad" | "Fiabilidad" | "Orden";
  /** What to do, for the list of things to improve. */
  todo: string;
  /** The same practice once met. */
  done: string;
  why: string;
  how: string;
  code?: string;
  source: { label: string; url: string };
}

const aws = "https://docs.aws.amazon.com/es_es";
const rds = `${aws}/AmazonRDS/latest/UserGuide`;

/**
 * Plain explanations of the practices checked in internal/terraform/practices.go,
 * by ID. Every statement comes from the linked page or the provider's docs.
 */
export const practiceTexts: Record<string, PracticeText> = {
  "ssh-closed": {
    area: "Seguridad",
    todo: "Cierra SSH a internet",
    done: "SSH no está abierto a internet",
    why: "SSH (el puerto 22) sirve para administrar servidores. Con 0.0.0.0/0, cualquier persona puede intentar entrar.",
    how: "Permite solo tu dirección IP, o quita la regla si no usas SSH.",
    code: 'cidr_blocks = ["203.0.113.10/32"] # tu IP',
    source: {
      label: "Reglas de los grupos de seguridad",
      url: `${aws}/vpc/latest/userguide/security-group-rules.html`,
    },
  },
  secrets: {
    area: "Seguridad",
    todo: "Saca las contraseñas del código",
    done: "No hay contraseñas escritas en el código",
    why: "Quien vea el archivo o su historial en Git verá también la contraseña.",
    how: "En una base de datos RDS, deja que AWS la cree y la guarde. En otros casos, pásala con una variable marcada como sensitive y sin valor por defecto.",
    code: "manage_master_user_password = true",
    source: {
      label: "Datos sensibles en Terraform (en inglés)",
      url: "https://developer.hashicorp.com/terraform/language/manage-sensitive-data",
    },
  },
  "db-private": {
    area: "Seguridad",
    todo: "Quita la base de datos de internet",
    done: "La base de datos no es pública",
    why: "Una base de datos pública puede recibir conexiones desde fuera de tu red. Lo normal es que solo hablen con ella tus servidores.",
    how: "Quita publicly_accessible o ponlo en false.",
    code: "publicly_accessible = false",
    source: {
      label: "Bases de datos RDS en una VPC",
      url: `${rds}/USER_VPC.WorkingWithRDSInstanceinaVPC.html`,
    },
  },
  "db-encrypted": {
    area: "Seguridad",
    todo: "Cifra la base de datos",
    done: "La base de datos está cifrada",
    why: "El cifrado protege los datos guardados y sus copias. Decídelo pronto: RDS solo permite activarlo al crear la base de datos.",
    how: "Añade esta línea antes de crearla. Si ya existe, Terraform tendría que reemplazarla: revisa el plan.",
    code: "storage_encrypted = true",
    source: {
      label: "Cifrado en Amazon RDS",
      url: `${rds}/Overview.Encryption.html`,
    },
  },
  "s3-private": {
    area: "Seguridad",
    todo: "Cierra los buckets al público",
    done: "Ningún bucket se abre al público",
    why: "AWS crea los buckets cerrados. Aquí el código quita parte de esa protección, y los archivos podrían quedar a la vista de cualquiera.",
    how: "Pon en true las cuatro opciones de aws_s3_bucket_public_access_block y evita las ACL que empiezan por public-.",
    code: "block_public_acls       = true\nblock_public_policy     = true\nignore_public_acls      = true\nrestrict_public_buckets = true",
    source: {
      label: "Bloquear el acceso público en S3",
      url: `${aws}/AmazonS3/latest/userguide/access-control-block-public-access.html`,
    },
  },
  "web-https": {
    area: "Seguridad",
    todo: "Usa HTTPS en el balanceador",
    done: "El balanceador usa HTTPS",
    why: "Con HTTP, lo que envían tus visitantes viaja sin cifrar.",
    how: "Atiende en HTTPS con un certificado y haz que el puerto 80 solo redirija.",
    code: 'default_action {\n  type = "redirect"\n  redirect {\n    port        = "443"\n    protocol    = "HTTPS"\n    status_code = "HTTP_301"\n  }\n}',
    source: {
      label: "Crear un oyente HTTPS",
      url: `${aws}/elasticloadbalancing/latest/application/create-https-listener.html`,
    },
  },
  "db-backup": {
    area: "Fiabilidad",
    todo: "Guarda una semana de copias de la base de datos",
    done: "La base de datos guarda copias de al menos una semana",
    why: "Con copias automáticas puedes volver a un momento anterior si algo se borra o se estropea. AWS Security Hub pide 7 días como mínimo.",
    how: "Indica cuántos días quieres conservarlas.",
    code: "backup_retention_period = 7",
    source: {
      label: "Periodo de retención de las copias",
      url: `${rds}/USER_WorkingWithAutomatedBackups.BackupRetention.html`,
    },
  },
  "db-protected": {
    area: "Fiabilidad",
    todo: "Protege la base de datos contra borrados",
    done: "La base de datos está protegida contra borrados",
    why: "Con la protección activa, AWS se niega a borrar la base de datos, aunque lo pida un destroy por error.",
    how: "Actívala cuando guardes datos de verdad. Mientras practicas con el emulador te conviene dejarla quitada, para poder destruir todo.",
    code: "deletion_protection = true",
    source: {
      label: "Eliminar una base de datos RDS",
      url: `${rds}/USER_DeleteInstance.html`,
    },
  },
  "s3-versioning": {
    area: "Fiabilidad",
    todo: "Activa las versiones en los buckets",
    done: "Los buckets guardan versiones",
    why: "Con versiones puedes recuperar un archivo borrado o sobrescrito. Cada versión ocupa espacio y se cobra, así que quizá no la quieras en todos.",
    how: "Añade este recurso y cambia los nombres por los de tu bucket.",
    code: 'resource "aws_s3_bucket_versioning" "ejemplo" {\n  bucket = aws_s3_bucket.ejemplo.id\n  versioning_configuration {\n    status = "Enabled"\n  }\n}',
    source: {
      label: "Control de versiones en S3",
      url: `${aws}/AmazonS3/latest/userguide/Versioning.html`,
    },
  },
  zones: {
    area: "Fiabilidad",
    todo: "Reparte las subredes en dos zonas",
    done: "Las subredes están en más de una zona",
    why: "Una zona de disponibilidad es un grupo de centros de datos separado de los demás. Si todo está en una y falla, falla todo.",
    how: "Crea otra subred igual en una zona distinta.",
    code: 'availability_zone = "us-east-1b"',
    source: {
      label: "Usar varias zonas de disponibilidad",
      url: `${aws}/wellarchitected/latest/reliability-pillar/rel_fault_isolation_multiaz_region_system.html`,
    },
  },
  versions: {
    area: "Orden",
    todo: "Fija la versión del proveedor de AWS",
    done: "La versión del proveedor está fijada",
    why: "Terraform usa un proveedor para hablar con AWS, y sus versiones nuevas pueden cambiar cómo se comporta tu código.",
    how: "Indica qué versiones aceptas. Con ~> 6.0 recibes mejoras, pero no saltas a la 7.",
    code: 'terraform {\n  required_providers {\n    aws = {\n      source  = "hashicorp/aws"\n      version = "~> 6.0"\n    }\n  }\n}',
    source: {
      label: "Versiones de proveedores (en inglés)",
      url: "https://developer.hashicorp.com/terraform/language/providers/requirements",
    },
  },
  tags: {
    area: "Orden",
    todo: "Etiqueta lo que cuesta dinero",
    done: "Lo que cuesta dinero lleva etiquetas",
    why: "Las etiquetas dicen de qué proyecto es cada recurso. Ayudan a entender la factura y a encontrar lo que olvidaste borrar.",
    how: "Añade tags al recurso, o default_tags al proveedor para ponerlas en todos.",
    code: 'tags = {\n  Project = "mi-proyecto"\n}',
    source: {
      label: "Buenas prácticas de etiquetado",
      url: `${aws}/tag-editor/latest/userguide/best-practices-and-strats.html`,
    },
  },
};

/** Splits the results the panel shows. An ID without a text is left out. */
export function groupPractices(practices: Practice[]) {
  const known = practices.filter((p) => practiceTexts[p.id]);
  const by = (status: Practice["status"]) =>
    known.filter((p) => p.status === status);
  const [ok, improve, unknown] = [by("ok"), by("improve"), by("unknown")];
  return { ok, improve, unknown, checked: ok.length + improve.length };
}
