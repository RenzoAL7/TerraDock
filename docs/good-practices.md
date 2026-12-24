# Buenas prácticas

**Análisis** compara el código con 12 prácticas documentadas por AWS o Terraform y dice cuántas se cumplen. Está pensado para aprender: cada una explica por qué importa, cómo lograrla, dónde mirar en tu código y enlaza la fuente oficial.

![Análisis con las buenas prácticas del ejemplo](screenshots/analysis.png)

| Área | Práctica | Se cumple cuando |
| --- | --- | --- |
| Seguridad | SSH no está abierto a internet | Ninguna regla de entrada permite TCP/22 desde `0.0.0.0/0` o `::/0` |
| Seguridad | Sin contraseñas en el código | `password`, `master_password`, `secret_string` y las claves del proveedor no son textos, ni vienen de un local o de una variable con valor por defecto |
| Seguridad | Base de datos no pública | `publicly_accessible` falta o es `false` |
| Seguridad | Base de datos cifrada | `storage_encrypted = true` |
| Seguridad | Buckets cerrados al público | Ninguna ACL empieza por `public-` y, si hay `aws_s3_bucket_public_access_block`, sus cuatro opciones son `true` |
| Seguridad | HTTPS en el balanceador | Cada `aws_lb_listener` usa HTTPS o redirige a HTTPS |
| Fiabilidad | Una semana de copias | `backup_retention_period` es 7 o más |
| Fiabilidad | Protección contra borrados | `deletion_protection = true` |
| Fiabilidad | Versiones en los buckets | Cada bucket tiene un `aws_s3_bucket_versioning` con `Enabled` |
| Fiabilidad | Más de una zona | Hay subredes en dos zonas de disponibilidad o más |
| Orden | Versión del proveedor fijada | `required_providers` indica una versión para `aws` |
| Orden | Etiquetas | Los recursos de pago más comunes llevan `tags`, o el proveedor tiene `default_tags` |

Las de base de datos se refieren a `aws_db_instance`.

## Cómo se cuenta

- Solo cuentan las prácticas que aplican: sin buckets, no se habla de buckets.
- **No se pudo comprobar** agrupa lo que depende de una variable, un bloque dinámico, `count` u otro valor que no se evalúa. No suma ni resta.
- Con archivos `.tf.json`, que no se leen, la falta de un bloque tampoco se da por segura.
- Mientras el HCL tiene errores se mantiene el resultado de la última versión válida.

## Límites

Se mira el código de la carpeta, no lo desplegado, y no se entra en los módulos. Cumplirlas todas no es una auditoría de seguridad ni significa que el proyecto esté listo para producción. Algunas cuestan dinero o estorban al practicar, como la protección contra borrados.

## Añadir una práctica

1. La comprobación va en `internal/terraform/practices.go`, con casos que cumplen, que no, que no se saben y que no aplican en `practices_test.go`.
2. El texto y su fuente oficial van en `web/src/features/analysis/practices.ts`. Una prueba comprueba que ninguna práctica se quede sin explicación.
